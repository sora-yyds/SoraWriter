export interface UpdateInfo {
  version: string;
  name: string;
  releaseUrl: string;
  publishedAt?: string;
}

interface GithubRelease {
  tag_name?: unknown;
  name?: unknown;
  html_url?: unknown;
  published_at?: unknown;
  draft?: unknown;
  prerelease?: unknown;
}

export async function checkForUpdates(fetchImpl: typeof fetch = fetch): Promise<UpdateInfo | undefined> {
  const response = await fetchImpl('https://api.github.com/repos/sora-yyds/SoraWriter/releases/latest', {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'SoraWriter' },
  });
  if (!response.ok) throw new Error(`GitHub Release check failed with HTTP ${response.status}.`);
  const release = (await response.json()) as GithubRelease;
  if (release.draft === true || release.prerelease === true) return undefined;
  if (typeof release.tag_name !== 'string' || typeof release.html_url !== 'string') return undefined;
  return {
    version: release.tag_name.replace(/^v/, ''),
    name: typeof release.name === 'string' ? release.name : release.tag_name,
    releaseUrl: release.html_url,
    publishedAt: typeof release.published_at === 'string' ? release.published_at : undefined,
  };
}
