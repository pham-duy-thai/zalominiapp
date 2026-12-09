import 'dotenv/config';
import { ErpReader, loadErpConfig } from '../src/integrations/erp';
async function main() {
  const reader = new ErpReader(loadErpConfig());
  try {
    console.log(JSON.stringify({ metadata: await reader.schema() }, null, 2));
  } finally {
    await reader.close();
  }
}
main().catch(() => {
  console.error(
    'Cannot inspect ERP metadata. Check ERP configuration, connectivity and read-only permissions.',
  );
  process.exitCode = 1;
});
