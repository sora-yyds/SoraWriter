export interface UpdateInfo {
  version: string;
  name: string;
  releaseUrl: string;
  publishedAt?: string;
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

interface GithubRelease {
  tag_name?: unknown;
  name?: unknown;
  html_url?: unknown;
  published_at?: unknown;
  draft?: unknown;
  prerelease?: unknown;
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
  if (typeof release.tag_name !== 'string' || typeof release.html_url !== 'string') return undefined;
  const version = release.tag_name.replace(/^v/, '');
  if (compareVersions(version, currentVersion) <= 0) return undefined;
  return {
    version,
    name: typeof release.name === 'string' ? release.name : release.tag_name,
    releaseUrl: release.html_url,
    publishedAt: typeof release.published_at === 'string' ? release.published_at : undefined,
  };
}
