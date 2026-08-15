/* eslint-disable @typescript-eslint/no-require-imports */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { resolveReleaseArtifacts } = require('./release-artifacts.cjs');

const COMPILER_NAME = 'ISCC.exe';

function candidateCompilerPaths() {
  const candidates = [];
  const localPrograms = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Programs') : undefined;
  // The winget package installs per-user under %LOCALAPPDATA%\Programs, the
  // classic installer under Program Files.
  for (const root of [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, localPrograms]) {
    if (!root) continue;
    candidates.push(path.join(root, 'Inno Setup 6', COMPILER_NAME));
  }
  return candidates;
}

function resolveCompiler() {
  // `where.exe` covers a PATH install (including the one on GitHub-hosted
  // Windows runners) before the default installation directories are tried.
  const lookup = spawnSync('where.exe', [COMPILER_NAME], { encoding: 'utf8' });
  if (lookup.status === 0) {
    const found = lookup.stdout.split(/\r?\n/u).map((line) => line.trim()).find((line) => line.length > 0);
    if (found && fs.existsSync(found)) return found;
  }
  for (const candidate of candidateCompilerPaths()) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    `Inno Setup compiler (${COMPILER_NAME}) not found. Install Inno Setup 6 from https://jrsoftware.org/isdl.php `
      + `or add it to PATH. Looked in PATH and: ${candidateCompilerPaths().join(', ')}`,
  );
}

function main() {
  if (process.platform !== 'win32') throw new Error('The Windows installer can only be built on Windows.');

  const { repositoryRoot, productName, version, packagedExecutable, installer } = resolveReleaseArtifacts();
  const sourceDir = path.dirname(packagedExecutable);
  if (!fs.existsSync(packagedExecutable)) {
    throw new Error(`Packaged application not found: ${packagedExecutable}. Run "npm run package" first.`);
  }

  const scriptPath = path.join(repositoryRoot, 'installer', 'windows', 'SoraWriter.iss');
  if (!fs.existsSync(scriptPath)) throw new Error(`Installer script not found: ${scriptPath}`);

  const outputDir = path.dirname(installer);
  fs.mkdirSync(outputDir, { recursive: true });
  fs.rmSync(installer, { force: true });

  const compiler = resolveCompiler();
  const result = spawnSync(
    compiler,
    [
      `/DAppVersion=${version}`,
      `/DSourceDir=${sourceDir}`,
      `/DOutputDir=${outputDir}`,
      scriptPath,
    ],
    { cwd: repositoryRoot, stdio: 'inherit' },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${COMPILER_NAME} exited with code ${result.status}.`);
  if (!fs.existsSync(installer)) {
    throw new Error(`${COMPILER_NAME} reported success but the installer is missing: ${installer}`);
  }

  const { size } = fs.statSync(installer);
  console.log(JSON.stringify({ productName, version, compiler, sourceDir, installer, size }));
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
}
