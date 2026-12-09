import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
const root = fileURLToPath(new URL('..', import.meta.url));
const config = JSON.parse(readFileSync(new URL('../zmp-cli.json', import.meta.url), 'utf8'));
const env = loadEnv('production', root, 'VITE_');
async function main() {
  if (!/^\d{15,22}$/.test(config.appId || ''))
    throw new Error('Configure a valid string appId in zmp-cli.json.');
  let url;
  try {
    url = new URL(env.VITE_API_BASE_URL);
  } catch {
    throw new Error('Set VITE_API_BASE_URL to the HTTPS backend URL in frontend/.env.production.');
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    !url.pathname.replace(/\/$/, '').endsWith('/api/v1')
  ) {
    throw new Error(
      'Device builds require an HTTPS API URL ending in /api/v1, without credentials or localhost.',
    );
  }
  if (process.argv.includes('--remote')) {
    const response = await fetch(`${url.href.replace(/\/$/, '')}/hospital`, {
      signal: AbortSignal.timeout(15000),
      credentials: 'omit',
      redirect: 'error',
    });
    const json = await response.json().catch(() => null);
    if (!response.ok || json?.success !== true || typeof json.data?.name !== 'string') {
      throw new Error(
        `Backend not ready: /hospital returned HTTP ${response.status} without the expected API contract. Deploy the backend before testing on a Zalo device.`,
      );
    }
    console.info(
      'HTTPS backend responds with the hospital API contract. Zalo domain permissions and CORS must also be configured.',
    );
  } else {
    console.info(
      `Mini App ${config.appId}: HTTPS API configuration is valid. Run npm run check:api to verify the deployed backend.`,
    );
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Zalo configuration check failed.');
  process.exitCode = 1;
});
