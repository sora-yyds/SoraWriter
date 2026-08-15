/* eslint-disable @typescript-eslint/no-require-imports */
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { resolveReleaseArtifacts } = require('./release-artifacts.cjs');

// Must match [Setup] AppId in installer/windows/SoraWriter.iss; Inno appends
// "_is1" to build the uninstall registry key name.
const UNINSTALL_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\{C76C709F-5DF2-46AE-9D32-BF05C551A62E}_is1';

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

function registryValue(key, valueName) {
  let output;
  try {
    output = execFileSync('reg.exe', ['query', key, '/v', valueName], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return undefined;
  }
  // reg.exe prints "    <name>    REG_SZ    <data>" and the data may contain spaces.
  for (const line of output.split(/\r?\n/u)) {
    const match = /^\s+(\S+)\s+REG_[A-Z_]+\s+(.*)$/u.exec(line);
    if (match && match[1] === valueName) return match[2].trim();
  }
  return undefined;
}

async function main() {
  if (process.platform !== 'win32') throw new Error('Installer smoke must run on Windows.');
  const { installer: setupPath, version } = resolveReleaseArtifacts();
  if (!fs.existsSync(setupPath)) throw new Error(`Installer not found: ${setupPath}`);

  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) throw new Error('LOCALAPPDATA is not available.');
  // Matches DefaultDirName={autopf}\SoraWriter, which resolves to
  // %LOCALAPPDATA%\Programs for a per-user (/CURRENTUSER) install.
  const installRoot = path.join(localAppData, 'Programs', 'SoraWriter');
  if (fs.existsSync(installRoot)) {
    throw new Error(`Refusing installer smoke because an existing SoraWriter install is present: ${installRoot}`);
  }
  if (registryText(UNINSTALL_KEY).trim().length > 0) {
    throw new Error(`Refusing installer smoke because an existing SoraWriter uninstall entry is present: ${UNINSTALL_KEY}`);
  }
  // Squirrel installs (2.0 release candidates and earlier) live directly under
  // %LOCALAPPDATA%\SoraWriter and own the same ProgID and file associations, so
  // the uninstall assertions below would report on their registry state.
  const legacyInstallRoot = path.join(localAppData, 'SoraWriter');
  if (fs.existsSync(legacyInstallRoot)) {
    throw new Error(
      `Refusing installer smoke because a legacy Squirrel SoraWriter install is present: ${legacyInstallRoot}. `
        + 'Uninstall it from Windows "Apps & features" first.',
    );
  }

  let uninstallCommand;
  let result;
  let installError;
  try {
    const installResult = await runProcess(setupPath, [
      '/VERYSILENT',
      '/SUPPRESSMSGBOXES',
      '/CURRENTUSER',
      '/NORESTART',
      '/NOCANCEL',
    ]);
    if (installResult.code !== 0) throw new Error(`Inno Setup installer exited with code ${installResult.code}.`);
    await waitFor('Inno Setup installation directory', () => fs.existsSync(installRoot));
    const installedExe = path.join(installRoot, 'SoraWriter.exe');
    await waitFor('installed SoraWriter executable', () => fs.existsSync(installedExe));
    uninstallCommand = await waitFor(
      'uninstall entry',
      () => registryValue(UNINSTALL_KEY, 'UninstallString'),
      30_000,
    );

    const markdownRegistry = [
      registryText('HKCU\\Software\\Classes\\SoraWriter.Markdown'),
      registryText('HKCU\\Software\\Classes\\.md'),
      registryText('HKCU\\Software\\Classes\\.markdown'),
    ].join('\n');
    if (!markdownRegistry.includes('SoraWriter.Markdown')) {
      throw new Error('Inno Setup installation did not register SoraWriter Markdown file associations.');
    }
    if (!registryText('HKCU\\Software\\Classes\\SoraWriter.Markdown\\shell\\open\\command').includes('SoraWriter.exe')) {
      throw new Error('The SoraWriter.Markdown ProgID does not point at the installed executable.');
    }
    result = { version, setupPath, installRoot, installedExe, fileAssociationsRegistered: true, scope: 'currentuser' };
  } catch (error) {
    installError = error;
  }

  let cleanupError;
  try {
    // UninstallString is a quoted path to unins###.exe; strip the quotes so it
    // can be spawned directly with silent switches.
    const uninstallExe = uninstallCommand?.replace(/^"(.*)"$/u, '$1');
    if (uninstallExe && fs.existsSync(uninstallExe)) {
      await runProcess(uninstallExe, ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART']).catch(() => undefined);
      await waitFor(
        'Inno Setup uninstall registry cleanup',
        () => !registryText('HKCU\\Software\\Classes\\SoraWriter.Markdown').includes('SoraWriter.exe')
          && registryText(UNINSTALL_KEY).trim().length === 0,
        60_000,
      );
    }
  } catch (error) {
    cleanupError = error;
  } finally {
    if (fs.existsSync(installRoot)) {
      fs.rmSync(installRoot, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
    }
    if (fs.existsSync(installRoot) && !cleanupError) {
      cleanupError = new Error(`Inno Setup uninstall left an unexpected installation directory: ${installRoot}`);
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
