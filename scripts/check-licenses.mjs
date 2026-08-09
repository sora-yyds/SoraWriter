import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = process.cwd();
const lock = JSON.parse(await readFile(join(root, 'package-lock.json'), 'utf8'));
const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));

const allowedLicenses = new Set([
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'BlueOak-1.0.0',
  'CC-BY-3.0',
  'CC-BY-4.0',
  'CC0-1.0',
  'ISC',
  'MIT',
  'MPL-2.0',
  'Unlicense',
  'Python-2.0',
]);

function isAllowedLicenseExpression(license) {
  const tokens = license.match(/[A-Za-z0-9][A-Za-z0-9.+-]*/g) ?? [];
  return tokens
    .filter((token) => token !== 'OR' && token !== 'AND')
    .every((token) => allowedLicenses.has(token));
}

// A small number of packages expose their license through the legacy
// `licenses` field or a license file instead of package-lock's `license` key.
const knownOverrides = new Map([
  ['format@0.2.2', 'MIT'],
  ['khroma@2.1.0', 'MIT'],
]);

function packageNameFromLockPath(lockPath) {
  const marker = '/node_modules/';
  const index = lockPath.lastIndexOf(marker);
  return index >= 0 ? lockPath.slice(index + marker.length) : lockPath.slice('node_modules/'.length);
}

const packages = [];
for (const [lockPath, entry] of Object.entries(lock.packages ?? {})) {
  if (!lockPath || !lockPath.startsWith('node_modules/')) continue;
  const name = packageNameFromLockPath(lockPath);
  const version = typeof entry.version === 'string' ? entry.version : 'unknown';
  const key = `${name}@${version}`;
  const license = typeof entry.license === 'string' ? entry.license : knownOverrides.get(key);
  packages.push({ name, version, license: license ?? 'UNKNOWN', dev: entry.dev === true });
}

const unknown = packages.filter((item) => item.license === 'UNKNOWN');
const unsupported = packages.filter((item) => item.license !== 'UNKNOWN' && !isAllowedLicenseExpression(item.license));
if (unknown.length || unsupported.length) {
  for (const item of [...unknown, ...unsupported]) console.error(`${item.name}@${item.version}: ${item.license}`);
  throw new Error('Dependency license check failed. Add a reviewed SPDX license or an explicit override.');
}

const counts = new Map();
for (const item of packages) counts.set(item.license, (counts.get(item.license) ?? 0) + 1);
const directDependencies = Object.keys(packageJson.dependencies ?? {}).map((name) => {
  const entry = lock.packages?.[`node_modules/${name}`];
  return {
    name,
    version: typeof entry?.version === 'string' ? entry.version : 'unknown',
    license: typeof entry?.license === 'string' ? entry.license : knownOverrides.get(`${name}@${entry?.version}`) ?? 'UNKNOWN',
  };
});

if (process.argv.includes('--write')) {
  const report = [
    '# SoraWriter 第三方依赖许可证清单',
    '',
    '> 此清单由 `npm run licenses:write` 根据 `package-lock.json` 生成。构建前会执行 `npm run check:licenses`，发现未知或未审核许可证时失败。',
    '',
    `锁文件版本：${lock.lockfileVersion ?? 'unknown'}`,
    '',
    '## 运行时直接依赖',
    '',
    '| 包 | 版本 | SPDX 许可证 |',
    '|---|---:|---|',
    ...directDependencies.sort((a, b) => a.name.localeCompare(b.name)).map((item) => `| ${item.name} | ${item.version} | ${item.license} |`),
    '',
    '## 已解析依赖统计',
    '',
    '| SPDX 许可证 | 包数量 |',
    '|---|---:|',
    ...[...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([license, count]) => `| ${license} | ${count} |`),
    '',
    '这份统计覆盖锁文件中的生产与开发依赖；应用发布包只会包含生产依赖。许可证文本和版权声明仍以各依赖包随附文件为准。',
    '',
  ].join('\n');
  await writeFile(join(root, 'docs', 'THIRD_PARTY_LICENSES.md'), report, 'utf8');
}

console.log(`Dependency license check passed for ${packages.length} locked packages.`);
