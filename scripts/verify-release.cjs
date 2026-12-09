const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const request = require('supertest');
async function main() {
  const release = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../.local/releases/latest.json'), 'utf8'),
  );
  for (const name of ['backend', 'miniApp']) {
    const hash = crypto.createHash('sha256').update(fs.readFileSync(release[name])).digest('hex');
    if (hash !== release.sha256[name]) throw new Error('Archive checksum mismatch');
  }
  const manifest = JSON.parse(
    fs.readFileSync(path.join(release.backendDirectory, 'release-manifest.json'), 'utf8'),
  );
  const secretValues = ['.env', '.local/deploy/backend.env']
    .filter((filename) => fs.existsSync(path.resolve(__dirname, '..', filename)))
    .flatMap((filename) =>
      Object.entries(
        require('dotenv').parse(fs.readFileSync(path.resolve(__dirname, '..', filename))),
      )
        .filter(([key, value]) => /PASSWORD|SECRET|DATABASE_URL/.test(key) && value.length >= 16)
        .map(([, value]) => Buffer.from(value)),
    );
  for (const item of manifest.files) {
    const filename = path.resolve(release.backendDirectory, item.path);
    if (!filename.startsWith(path.resolve(release.backendDirectory) + path.sep))
      throw new Error('Invalid manifest path');
    const buffer = fs.readFileSync(filename);
    if (secretValues.some((secret) => buffer.includes(secret)))
      throw new Error('Runtime secret in release');
    if (crypto.createHash('sha256').update(buffer).digest('hex') !== item.sha256)
      throw new Error('Release hash mismatch');
    if (
      /(^|\/)(\.local|node_modules)(\/|$)|(^|\/)\.env$|admin-access\.txt|feedback-trial\.txt|\.backup$/.test(
        item.path,
      )
    )
      throw new Error('Private file in release');
  }
  const { createApp } = require(path.join(release.backendDirectory, 'dist/app.js'));
  const { db } = require(path.join(release.backendDirectory, 'dist/config/database.js'));
  const app = createApp();
  try {
    const page = await request(app).get('/admin/');
    if (page.status !== 200 || !page.text.includes('Quản trị Mini App'))
      throw new Error('Admin page not served');
    const scripts = [...page.text.matchAll(/(?:src|href)="\.\/([^\"]+\.(?:js|css))"/g)].map(
      (match) => match[1],
    );
    if (scripts.length < 2) throw new Error('Missing admin assets');
    for (const asset of scripts) {
      const response = await request(app).get('/admin/' + asset);
      if (response.status !== 200 || response.type === 'text/html')
        throw new Error('Admin asset missing');
    }
    for (const endpoint of ['/api/v1/admin/overview', '/api/v1/admin/feedback', '/api/v1/users']) {
      if ((await request(app).get(endpoint)).status !== 401)
        throw new Error('Protected endpoint accessible without login');
    }
    if ((await request(app).get('/admin/.env')).status !== 404)
      throw new Error('Unexpected static file exposure');
    const miniApp = path.join(release.miniAppDirectory, 'dist');
    if (
      !fs.existsSync(path.join(miniApp, 'app-config.json')) ||
      !fs.existsSync(path.join(miniApp, 'index.html'))
    )
      throw new Error('Zalo build incomplete');
    for (const file of fs.readdirSync(path.join(miniApp, 'assets'))) {
      if (/preview-data|preview-mode/.test(file))
        throw new Error('Development preview module in Zalo build');
      const buffer = fs.readFileSync(path.join(miniApp, 'assets', file));
      if (secretValues.some((secret) => buffer.includes(secret)))
        throw new Error('Runtime secret in Mini App build');
    }
    console.log(
      `Release verified: ${manifest.files.length} hashes, admin HTML/assets, API authentication and Zalo output.`,
    );
  } finally {
    await db.$disconnect();
  }
}
main().catch(() => {
  console.error('Release verification failed. No credentials logged.');
  process.exitCode = 1;
});
