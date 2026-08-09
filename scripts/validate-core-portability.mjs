import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const coreRoot = path.resolve(process.cwd(), 'src', 'core');
const forbiddenImportPatterns = [
  /from\s+['"](?:react|react-dom|electron)(?:\/|['"])/,
  /from\s+['"]node:(?:fs|fs\/promises|path|child_process|os|process|worker_threads)(?:['"]|\/)/,
  /import\s*\(\s*['"](?:react|react-dom|electron|node:)/,
];
const forbiddenRuntimePatterns = [
  /\b(?:window|DOMParser|HTMLElement|NodeList)\s*(?:\.|\[|\()/,
  /\bglobalThis\s*\.\s*document\b/,
];

async function collectSourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collectSourceFiles(entryPath));
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) files.push(entryPath);
  }
  return files;
}

const files = await collectSourceFiles(coreRoot);
const violations = [];
for (const filePath of files) {
  const source = await readFile(filePath, 'utf8');
  for (const pattern of forbiddenImportPatterns) {
    if (pattern.test(source)) violations.push(`${path.relative(process.cwd(), filePath)}: forbidden platform import (${pattern})`);
  }
  for (const pattern of forbiddenRuntimePatterns) {
    if (pattern.test(source)) violations.push(`${path.relative(process.cwd(), filePath)}: forbidden browser global (${pattern})`);
  }
}

if (violations.length > 0) {
  console.error('Core portability check failed.');
  for (const violation of violations) console.error(`- ${violation}`);
  process.exitCode = 1;
} else {
  console.log(`Core portability check passed for ${files.length} implementation modules.`);
}
