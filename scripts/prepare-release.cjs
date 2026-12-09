const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', shell: false });
  if (result.error || result.status !== 0) throw new Error(`Release command failed: ${command}`);
}
// Build with the installed compiler; never load or copy the application's .env.
run(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.build.json']);
const frontendRoot = path.join(root, 'frontend');
run(process.execPath, [path.join(frontendRoot, 'scripts/check-zalo.mjs')]);
run(
  process.execPath,
  [require.resolve('typescript/bin/tsc'), '--noEmit', '-p', 'tsconfig.json'],
  frontendRoot,
);
const vite = path.join(frontendRoot, 'node_modules', 'vite', 'bin', 'vite.js');
const name = `hospital-api-${new Date().toISOString().replace(/[:.]/g, '-')}`;
const releases = path.join(root, '.local', 'releases');
const builds = path.join(releases, `${name}-build`);
const adminBuild = path.join(builds, 'admin');
const zaloBuild = path.join(builds, 'zalo');
const webBuild = path.join(builds, 'web');
run(
  process.execPath,
  [vite, 'build', '--config', 'vite.admin.config.ts', '--outDir', adminBuild],
  frontendRoot,
);
run(process.execPath, [vite, 'build', '--outDir', zaloBuild], frontendRoot);
run(process.execPath, [vite, 'build', '--mode', 'web', '--outDir', webBuild], frontendRoot);
const stage = path.join(releases, name);
fs.mkdirSync(stage, { recursive: true });
for (const item of [
  'dist',
  'prisma/schema.prisma',
  'prisma/erp.prisma',
  'prisma/migrations',
  'prisma.config.ts',
  'scripts',
  'deploy',
  'package.json',
  'package-lock.json',
  'docs',
  'README.md',
]) {
  fs.cpSync(path.join(root, item), path.join(stage, item), {
    recursive: true,
    filter: (source) =>
      !/^\.env(\.|$)/.test(path.basename(source)) || path.basename(source).endsWith('.example'),
  });
}
fs.cpSync(adminBuild, path.join(stage, 'admin-dist'), {
  recursive: true,
});
fs.cpSync(webBuild, path.join(stage, 'frontend/portal-dist'), {
  recursive: true,
});
const miniAppStage = path.join(releases, `${name}-zalo`);
fs.mkdirSync(miniAppStage, { recursive: true });
fs.cpSync(zaloBuild, path.join(miniAppStage, 'dist'), { recursive: true });
for (const file of ['zmp-cli.json', 'app-config.json']) {
  fs.copyFileSync(
    path.join(file === 'app-config.json' ? zaloBuild : frontendRoot, file),
    path.join(miniAppStage, file),
  );
}
function entries(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Symlinks are not allowed in release artifacts');
    return entry.isDirectory() ? entries(file) : [file];
  });
}
const manifest = entries(stage)
  .sort()
  .map((file) => ({
    path: path.relative(stage, file).replaceAll('\\', '/'),
    sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),
  }));
fs.writeFileSync(
  path.join(stage, 'release-manifest.json'),
  JSON.stringify({ name, files: manifest }, null, 2),
);
const archive = path.join(releases, `${name}.tar.gz`);
run('tar', ['-czf', archive, '-C', stage, '.']);
const miniAppArchive = path.join(releases, `${name}-zalo.tar.gz`);
run('tar', ['-czf', miniAppArchive, '-C', miniAppStage, '.']);
fs.writeFileSync(
  path.join(releases, 'latest.json'),
  JSON.stringify(
    {
      backend: archive,
      miniApp: miniAppArchive,
      backendDirectory: stage,
      miniAppDirectory: miniAppStage,
      adminPath: '/admin/',
      sha256: {
        backend: crypto.createHash('sha256').update(fs.readFileSync(archive)).digest('hex'),
        miniApp: crypto.createHash('sha256').update(fs.readFileSync(miniAppArchive)).digest('hex'),
      },
    },
    null,
    2,
  ),
);
console.info(`Release ready: ${archive}`);
console.info(
  'Includes backend, admin, migrations and deployment templates. Runtime secrets and database records are excluded.',
);
console.info(`Zalo build ready: ${miniAppArchive}`);
