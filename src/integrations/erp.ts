import { Prisma, PrismaClient } from '@minh-an/erp-client';
import { z } from 'zod';
import { ApiError } from '../utils/errors';

// SQL identifiers cannot be bound as values. Accept only simple identifiers,
// then quote them; never accept SQL text from an HTTP request.
export const identifier = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,127}$/);
export const erpConfig = z
  .object({
    enabled: z.boolean(),
    url: z.string().startsWith('sqlserver://').optional(),
    patientView: z
      .object({
        schema: identifier,
        name: identifier,
        externalId: identifier,
        code: identifier,
        fullName: identifier,
      })
      .optional(),
  })
  .superRefine((v, ctx) => {
    if (v.enabled && !v.url)
      ctx.addIssue({ code: 'custom', message: 'ERP_DATABASE_URL is required' });
  });
export type ErpConfig = z.infer<typeof erpConfig>;
export function loadErpConfig(): ErpConfig {
  const e = process.env;
  if (e.ERP_ENABLED !== undefined && !['true', 'false'].includes(e.ERP_ENABLED))
    throw new Error('Invalid ERP_ENABLED');
  const configuredView = [
    e.ERP_PATIENT_VIEW_SCHEMA,
    e.ERP_PATIENT_VIEW,
    e.ERP_PATIENT_ID_COLUMN,
    e.ERP_PATIENT_CODE_COLUMN,
    e.ERP_PATIENT_NAME_COLUMN,
  ].some(Boolean);
  const parsed = erpConfig.safeParse({
    enabled: e.ERP_ENABLED === 'true',
    url: e.ERP_DATABASE_URL || undefined,
    patientView: configuredView
      ? {
          schema: e.ERP_PATIENT_VIEW_SCHEMA,
          name: e.ERP_PATIENT_VIEW,
          externalId: e.ERP_PATIENT_ID_COLUMN,
          code: e.ERP_PATIENT_CODE_COLUMN,
          fullName: e.ERP_PATIENT_NAME_COLUMN,
        }
      : undefined,
  });
  // Never return/log Zod errors containing a connection string.
  if (!parsed.success)
    throw new Error('Invalid ERP configuration; check ERP environment variables');
  return parsed.data;
}
const quote = (name: string) => `[${identifier.parse(name)}]`;
type QueryClient = Pick<PrismaClient, '$queryRaw' | '$disconnect'>;
export class ErpReader {
  private client?: QueryClient;
  constructor(
    private readonly config: ErpConfig,
    private readonly factory: (url: string) => QueryClient = (url) =>
      new PrismaClient({ datasources: { db: { url } }, log: [] }),
  ) {
    erpConfig.parse(config);
  }
  private connection() {
    if (!this.config.enabled || !this.config.url)
      throw new ApiError(503, 'ERP_NOT_CONFIGURED', 'ERP connection is not configured');
    return (this.client ??= this.factory(this.config.url));
  }
  status() {
    return {
      enabled: this.config.enabled,
      patientViewConfigured: !!this.config.patientView,
      mode: 'READ_ONLY' as const,
    };
  }
  async schema() {
    return this.connection().$queryRaw<
      {
        schemaName: string;
        objectName: string;
        objectType: string;
        columnName: string;
        dataType: string;
        nullable: string;
      }[]
    >`
      SELECT TABLE_SCHEMA AS schemaName, TABLE_NAME AS objectName,
             COLUMN_NAME AS columnName, DATA_TYPE AS dataType, IS_NULLABLE AS nullable,
             CASE WHEN EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.VIEWS v WHERE v.TABLE_SCHEMA=c.TABLE_SCHEMA AND v.TABLE_NAME=c.TABLE_NAME) THEN 'VIEW' ELSE 'TABLE' END AS objectType
      FROM INFORMATION_SCHEMA.COLUMNS c
      ORDER BY TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION`;
  }
  async patients(search: string, skip: number, take: number) {
    z.object({
      search: z.string().max(120),
      skip: z.number().int().min(0),
      take: z.number().int().min(1).max(100),
    }).parse({ search, skip, take });
    const client = this.connection();
    const v = this.config.patientView;
    if (!v)
      throw new ApiError(503, 'ERP_MAPPING_REQUIRED', 'Configure an approved patient view first');
    const source = Prisma.raw(`${quote(v.schema)}.${quote(v.name)}`);
    // Restrict this reader to an existing view, not an arbitrary production table.
    const view = await client.$queryRaw<
      { name: string }[]
    >`SELECT TABLE_NAME AS name FROM INFORMATION_SCHEMA.VIEWS WHERE TABLE_SCHEMA=${v.schema} AND TABLE_NAME=${v.name}`;
    if (view.length !== 1)
      throw new ApiError(503, 'ERP_MAPPING_REQUIRED', 'Configured patient view was not found');
    const col = (s: string) => Prisma.raw(quote(s));
    // Escape LIKE metacharacters; search text remains a bound value.
    const pattern = '%' + search.replace(/[~%_\[]/g, (c) => '~' + c) + '%';
    const where = search
      ? Prisma.sql`WHERE CONVERT(nvarchar(4000), ${col(v.fullName)}) LIKE ${pattern} ESCAPE '~' OR CONVERT(nvarchar(4000), ${col(v.code)}) LIKE ${pattern} ESCAPE '~'`
      : Prisma.empty;
    const rows = await client.$queryRaw<
      { externalId: string; code: string; fullName: string }[]
    >(Prisma.sql`
      SELECT CONVERT(nvarchar(191), ${col(v.externalId)}) AS externalId,
             CONVERT(nvarchar(191), ${col(v.code)}) AS code,
             CONVERT(nvarchar(120), ${col(v.fullName)}) AS fullName
      FROM ${source} ${where}
      ORDER BY ${col(v.externalId)} OFFSET ${skip} ROWS FETCH NEXT ${take} ROWS ONLY`);
    const count = await client.$queryRaw<{ total: number }[]>(
      Prisma.sql`SELECT COUNT(*) AS total FROM ${source} ${where}`,
    );
    return { rows, total: count[0]?.total ?? 0 };
  }
  async close() {
    await this.client?.$disconnect();
  }
}
let reader: ErpReader | undefined;
export function getErpReader() {
  return (reader ??= new ErpReader(loadErpConfig()));
}
export async function closeErpReader() {
  await reader?.close();
}
