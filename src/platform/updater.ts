import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export interface UpdateInstallerInfo {
  name: string;
  size: number;
  downloadUrl: string;
  sha256: string;
}

export interface UpdateInfo {
  version: string;
  name: string;
  releaseUrl: string;
  publishedAt?: string;
  installer?: UpdateInstallerInfo;
}

function compareVersions(left: string, right: string): number {
  const parse = (value: string) => {
    const [core, ...suffix] = value.replace(/^v/, '').split('-');
    const numbers = (core ?? '').split('.').map((part) => Number.parseInt(part, 10) || 0);
    return { numbers, prerelease: suffix.length > 0 };
  };
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < 3; index += 1) {
    const difference = (a.numbers[index] ?? 0) - (b.numbers[index] ?? 0);
    if (difference !== 0) return difference;
  }
  if (a.prerelease === b.prerelease) return 0;
  return a.prerelease ? -1 : 1;
}

interface GithubAsset {
  name?: unknown;
  browser_download_url?: unknown;
  size?: unknown;
  digest?: unknown;
}

interface GithubRelease {
  tag_name?: unknown;
  name?: unknown;
  html_url?: unknown;
  published_at?: unknown;
  draft?: unknown;
  prerelease?: unknown;
  assets?: unknown;
}

function githubInstaller(release: GithubRelease, version: string): UpdateInstallerInfo | undefined {
  if (!Array.isArray(release.assets)) return undefined;
  // Matches OutputBaseFilename in installer/windows/SoraWriter.iss. The name has
  // no spaces because GitHub rewrites special characters in uploaded asset names.
  const expectedName = `SoraWriter-${version}-Setup.exe`.toLowerCase();
  const asset = (release.assets as GithubAsset[]).find((candidate) =>
    typeof candidate.name === 'string' && candidate.name.toLowerCase() === expectedName,
  );
  if (!asset
    || typeof asset.name !== 'string'
    || typeof asset.browser_download_url !== 'string'
    || typeof asset.size !== 'number'
    || !Number.isSafeInteger(asset.size)
    || asset.size <= 0
    || typeof asset.digest !== 'string') return undefined;
  const digest = /^sha256:([a-f\d]{64})$/i.exec(asset.digest)?.[1]?.toLowerCase();
  if (!digest || !isOfficialInstallerUrl(asset.browser_download_url, asset.name)) return undefined;
  return {
    name: asset.name,
    size: asset.size,
    downloadUrl: asset.browser_download_url,
    sha256: digest,
  };
}

function isOfficialInstallerUrl(value: string, assetName: string): boolean {
  try {
    const url = new URL(value);
    const expectedPrefix = '/sora-yyds/sorawriter/releases/download/';
    return url.protocol === 'https:'
      && url.hostname.toLowerCase() === 'github.com'
      && url.pathname.toLowerCase().startsWith(expectedPrefix)
      && decodeURIComponent(url.pathname.split('/').at(-1) ?? '') === assetName;
  } catch {
    return false;
  }
}

function isOfficialReleaseUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      && url.hostname.toLowerCase() === 'github.com'
      && url.pathname.toLowerCase().startsWith('/sora-yyds/sorawriter/releases/tag/');
  } catch {
    return false;
  }
}

export async function checkForUpdates(
  fetchImpl: typeof fetch = fetch,
  currentVersion = '2.0.0-dev.0',
): Promise<UpdateInfo | undefined> {
  const response = await fetchImpl('https://api.github.com/repos/sora-yyds/SoraWriter/releases/latest', {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'SoraWriter' },
  });
  if (!response.ok) throw new Error(`GitHub Release check failed with HTTP ${response.status}.`);
  const release = (await response.json()) as GithubRelease;
  if (release.draft === true || release.prerelease === true) return undefined;
  if (typeof release.tag_name !== 'string'
    || typeof release.html_url !== 'string'
    || !isOfficialReleaseUrl(release.html_url)) return undefined;
  const version = release.tag_name.replace(/^v/, '');
  if (compareVersions(version, currentVersion) <= 0) return undefined;
  return {
    version,
    name: typeof release.name === 'string' ? release.name : release.tag_name,
    releaseUrl: release.html_url,
    publishedAt: typeof release.published_at === 'string' ? release.published_at : undefined,
    installer: githubInstaller(release, version),
  };
}

async function sha256File(filePath: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(filePath)) hash.update(chunk);
  return hash.digest('hex');
}

export async function downloadVerifiedInstaller(
  update: UpdateInfo,
  destinationDirectory: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const installer = update.installer;
  if (!installer) throw new Error('This release does not provide a verifiable Windows installer.');
  if (basename(installer.name) !== installer.name || !isOfficialInstallerUrl(installer.downloadUrl, installer.name)) {
    throw new Error('The update installer URL is not an official SoraWriter GitHub Release asset.');
  }

  await mkdir(destinationDirectory, { recursive: true });
  const destinationPath = join(destinationDirectory, installer.name);
  const existing = await stat(destinationPath).catch(() => undefined);
  if (existing?.isFile() && existing.size === installer.size
    && await sha256File(destinationPath) === installer.sha256) return destinationPath;
  if (existing) await rm(destinationPath, { force: true });

  const temporaryPath = join(destinationDirectory, `.${installer.name}.${randomUUID()}.tmp`);
  try {
    const response = await fetchImpl(installer.downloadUrl, {
      redirect: 'follow',
      headers: { Accept: 'application/octet-stream', 'User-Agent': 'SoraWriter' },
    });
    if (!response.ok || !response.body) {
      throw new Error(`Update download failed with HTTP ${response.status}.`);
    }

    const hash = createHash('sha256');
    let bytesWritten = 0;
    const verifier = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        bytesWritten += chunk.length;
        hash.update(chunk);
        callback(null, chunk);
      },
    });
    await pipeline(
      Readable.fromWeb(response.body as never),
      verifier,
      createWriteStream(temporaryPath, { flags: 'wx' }),
    );

    const actualSha256 = hash.digest('hex');
    if (bytesWritten !== installer.size) {
      throw new Error(`Update download size mismatch: expected ${installer.size}, received ${bytesWritten}.`);
    }
    if (actualSha256 !== installer.sha256) throw new Error('Update installer SHA-256 verification failed.');
    await rename(temporaryPath, destinationPath);
    return destinationPath;
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(() => undefined);
    throw error;
  }
}
