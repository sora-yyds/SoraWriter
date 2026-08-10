/* eslint-disable @typescript-eslint/no-require-imports */
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function waitFor(description, predicate, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = predicate();
    if (result) return result;
    await wait(100);
  }
  throw new Error(`Timed out waiting for ${description}.`);
}

function readRecentFile(settingsPath) {
  try {
    const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    return settings.recentFiles?.[0]?.filePath;
  } catch {
    return undefined;
  }
}

function stopProcessTree(child) {
  if (!child || child.exitCode !== null || child.killed || !child.pid) return;
  try {
    execFileSync(process.env.ComSpec ?? 'cmd.exe', ['/d', '/c', 'taskkill', '/PID', String(child.pid), '/T', '/F'], {
      stdio: 'ignore',
    });
  } catch {
    // The process may have exited between the check and taskkill.
  }
}

async function main() {
  if (process.platform !== 'win32') throw new Error('Packaged Windows smoke must run on Windows.');
  const repositoryRoot = path.resolve(__dirname, '..');
  const executable = path.join(repositoryRoot, 'out', 'SoraWriter-win32-x64', 'SoraWriter.exe');
  if (!fs.existsSync(executable)) throw new Error(`Packaged executable not found: ${executable}`);

  const smokeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sorawriter-packaged-smoke-'));
  const userData = path.join(smokeRoot, 'user-data');
  fs.mkdirSync(userData, { recursive: true });
  const firstFixture = path.join(smokeRoot, 'first.md');
  const secondFixture = path.join(smokeRoot, 'second.md');
  const settingsPath = path.join(userData, 'settings.json');
  fs.writeFileSync(firstFixture, '# First packaged smoke fixture\n', 'utf8');
  fs.writeFileSync(secondFixture, '# Second packaged smoke fixture\n', 'utf8');

  const launch = (fixturePath) => spawn(executable, [
    `--user-data-dir=${userData}`,
    '--disable-gpu',
    fixturePath,
  ], {
    cwd: path.dirname(executable),
    stdio: 'ignore',
    windowsHide: true,
  });

  let first;
  let second;
  try {
    first = launch(firstFixture);
    await waitFor('the packaged application to record its first command-line document', () => {
      const recentPath = readRecentFile(settingsPath);
      return recentPath && path.resolve(recentPath).toLowerCase() === path.resolve(firstFixture).toLowerCase();
    });
    if (first.exitCode !== null) throw new Error(`Packaged application exited early with code ${first.exitCode}.`);

    second = launch(secondFixture);
    await waitFor('the packaged application to reuse its first instance for a second document', () => {
      const recentPath = readRecentFile(settingsPath);
      return recentPath && path.resolve(recentPath).toLowerCase() === path.resolve(secondFixture).toLowerCase();
    });
    console.log(JSON.stringify({ executable, firstFixture, secondFixture, singleInstanceReused: true }));
  } finally {
    stopProcessTree(second);
    stopProcessTree(first);
    await wait(1_000);
    try {
      fs.rmSync(smokeRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch (error) {
      console.warn(`Packaged smoke cleanup deferred: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
