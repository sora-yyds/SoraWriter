import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const androidBuild = await readFile(path.join(repositoryRoot, 'android', 'app', 'build.gradle.kts'), 'utf8');
const licenseDocument = await readFile(path.join(repositoryRoot, 'android', 'THIRD_PARTY_LICENSES.md'), 'utf8');

const allowedDirectDependencies = new Map([
  ['androidx.webkit:webkit:1.14.0', 'Apache-2.0'],
]);

const dependencies = [...androidBuild.matchAll(/implementation\("([^"]+)"\)/g)].map((match) => match[1]);
const unknown = dependencies.filter((dependency) => !allowedDirectDependencies.has(dependency));
const undocumented = dependencies.filter((dependency) => !licenseDocument.includes(dependency));
if (unknown.length || undocumented.length) {
  if (unknown.length) console.error(`Unknown Android dependency license: ${unknown.join(', ')}`);
  if (undocumented.length) console.error(`Android dependency is missing from android/THIRD_PARTY_LICENSES.md: ${undocumented.join(', ')}`);
  throw new Error('Android dependency license check failed.');
}

console.log(`Android dependency license check passed for ${dependencies.length} direct runtime dependency.`);
