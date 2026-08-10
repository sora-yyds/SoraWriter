/* eslint-disable @typescript-eslint/no-require-imports */
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function waitFor(description, predicate, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = predicate();
    if (result) return result;
    await wait(250);
  }
  throw new Error(`Timed out waiting for ${description}.`);
}

function runProcess(executable, argumentsList, timeoutMs = 90_000) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, argumentsList, { stdio: 'ignore', windowsHide: true });
    const timer = setTimeout(() => {
      try {
        execFileSync(process.env.ComSpec ?? 'cmd.exe', ['/d', '/c', 'taskkill', '/PID', String(child.pid), '/T', '/F'], {
          stdio: 'ignore',
        });
      } catch {
        // The process may have exited while the timeout handler ran.
      }
      reject(new Error(`Process timed out: ${path.basename(executable)} ${argumentsList.join(' ')}`));
    }, timeoutMs);
    child.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once('exit', (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal });
    });
  });
}

function registryText(key) {
  try {
    return execFileSync('reg.exe', ['query', key, '/s'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
}

async function main() {
  if (process.platform !== 'win32') throw new Error('Installer smoke must run on Windows.');
  const repositoryRoot = path.resolve(__dirname, '..');
  const setupPath = path.join(repositoryRoot, 'out', 'make', 'squirrel.windows', 'x64', 'SoraWriter-2.0.0-dev.0 Setup.exe');
  if (!fs.existsSync(setupPath)) throw new Error(`Installer not found: ${setupPath}`);

  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) throw new Error('LOCALAPPDATA is not available.');
  const installRoot = path.join(localAppData, 'SoraWriter');
  if (fs.existsSync(installRoot)) {
    throw new Error(`Refusing installer smoke because an existing SoraWriter install is present: ${installRoot}`);
  }

  let updatePath;
  let result;
  let installError;
  try {
    const installResult = await runProcess(setupPath, ['--silent']);
    if (installResult.code !== 0) throw new Error(`Squirrel installer exited with code ${installResult.code}.`);
    await waitFor('Squirrel installation directory', () => fs.existsSync(installRoot));
    updatePath = path.join(installRoot, 'Update.exe');
    const installedExe = path.join(installRoot, 'SoraWriter.exe');
    await waitFor('installed SoraWriter executable', () => fs.existsSync(installedExe));

    const markdownRegistry = `${registryText('HKCU\\Software\\Classes\\.md')}\n${registryText('HKCU\\Software\\Classes\\.markdown')}\n${registryText('HKCU\\Software\\Classes\\Applications')}`;
    if (!markdownRegistry.includes('SoraWriter')) {
      throw new Error('Squirrel installation did not register SoraWriter Markdown file associations.');
    }
    result = { installRoot, installedExe, fileAssociationsRegistered: true };
  } catch (error) {
    installError = error;
  }

  let cleanupError;
  try {
    if (updatePath && fs.existsSync(updatePath)) {
      await runProcess(updatePath, ['--uninstall']).catch(() => undefined);
      await waitFor('Squirrel uninstall registry cleanup', () => !registryText('HKCU\\Software\\Classes\\.md').includes('SoraWriter.Markdown')
        && !registryText('HKCU\\Software\\Classes\\.markdown').includes('SoraWriter.Markdown'), 30_000);
    }
  } catch (error) {
    cleanupError = error;
  } finally {
    if (fs.existsSync(installRoot)) {
      fs.rmSync(installRoot, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
    }
    if (fs.existsSync(installRoot) && !cleanupError) {
      cleanupError = new Error(`Squirrel uninstall left an unexpected installation directory: ${installRoot}`);
    }
  }
  if (installError) throw installError;
  if (cleanupError) throw cleanupError;
  console.log(JSON.stringify(result));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
