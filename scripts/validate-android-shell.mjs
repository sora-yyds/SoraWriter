import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const androidRoot = path.join(repositoryRoot, 'android');
const wrapper = path.join(androidRoot, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
const webEntry = path.join(androidRoot, 'app', 'src', 'main', 'assets', 'editor', 'index.html');
const debugApk = path.join(androidRoot, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const mergedManifest = path.join(androidRoot, 'app', 'build', 'intermediates', 'merged_manifest', 'debug', 'processDebugMainManifest', 'AndroidManifest.xml');

if (!existsSync(wrapper)) throw new Error(`Android Gradle wrapper is missing: ${wrapper}`);
if (!existsSync(webEntry)) throw new Error(`Android web bundle is missing: ${webEntry}`);

const html = readFileSync(webEntry, 'utf8');
if (!html.includes('Content-Security-Policy')) {
  throw new Error('Android web bundle is missing its Content Security Policy.');
}

const command = process.platform === 'win32' ? process.env.ComSpec ?? 'cmd.exe' : wrapper;
const argumentsList = process.platform === 'win32'
  ? ['/d', '/s', '/c', wrapper, '--no-daemon', '--stacktrace', 'lintDebug', 'assembleDebug']
  : ['--no-daemon', '--stacktrace', 'lintDebug', 'assembleDebug'];
const result = spawnSync(command, argumentsList, {
  cwd: androidRoot,
  encoding: 'utf8',
  stdio: 'inherit',
});
if (result.error) throw result.error;
if (result.status !== 0) throw new Error(`Android Gradle build exited with code ${result.status}.`);
if (!existsSync(debugApk)) throw new Error(`Android debug APK was not generated: ${debugApk}`);
if (!existsSync(mergedManifest)) throw new Error(`Merged Android manifest is missing: ${mergedManifest}`);
if (/<uses-permission\b/i.test(readFileSync(mergedManifest, 'utf8'))) {
  throw new Error('Android validation APK unexpectedly declares a runtime permission.');
}

const apkSize = statSync(debugApk).size;
if (apkSize < 100_000) throw new Error(`Android debug APK is unexpectedly small: ${apkSize} bytes.`);

console.log(JSON.stringify({ debugApk, apkSize, webEntry }));
