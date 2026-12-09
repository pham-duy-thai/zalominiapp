import { Prisma, PrismaClient } from '@prisma/client';
export const db = new PrismaClient({ log: [] });
export type Tx = Prisma.TransactionClient;
export async function transaction<T>(
  fn: (tx: Tx) => Promise<T>,
  isolationLevel: Prisma.TransactionIsolationLevel = 'Serializable',
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(fn, {
        isolationLevel,
        maxWait: 10000,
        timeout: 15000,
      });
    } catch (error) {
      if (
        attempt < 4 &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (['P2034', 'P2002'].includes(error.code) ||
          (error.code === 'P2010' && ['40001', '40P01'].includes(String(error.meta?.code))))
      ) {
        await new Promise((resolve) => setTimeout(resolve, 20 * (attempt + 1)));
        continue;
      }
      throw error;
    }
  }
}
