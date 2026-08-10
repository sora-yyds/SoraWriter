import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkForUpdates, downloadVerifiedInstaller, type UpdateInfo } from './updater.js';

const releaseAsset = (content: string) => ({
  name: 'SoraWriter-2.1.0 Setup.exe',
  browser_download_url: 'https://github.com/sora-yyds/SoraWriter/releases/download/v2.1.0/SoraWriter-2.1.0%20Setup.exe',
  size: Buffer.byteLength(content),
  digest: `sha256:${createHash('sha256').update(content).digest('hex')}`,
});

describe('updater', () => {
  it('normalizes a stable GitHub release and its verified installer metadata', async () => {
    const result = await checkForUpdates(async () => new Response(JSON.stringify({
      tag_name: 'v2.1.0',
      name: 'SoraWriter 2.1',
      html_url: 'https://github.com/sora-yyds/SoraWriter/releases/tag/v2.1.0',
      draft: false,
      prerelease: false,
      assets: [releaseAsset('installer fixture')],
    }), { status: 200 }));
    expect(result?.version).toBe('2.1.0');
    expect(result?.releaseUrl).toContain('v2.1.0');
    expect(result?.installer?.sha256).toMatch(/^[a-f\d]{64}$/);
  });

  it('does not report the installed version as an update', async () => {
    const result = await checkForUpdates(async () => new Response(JSON.stringify({
      tag_name: 'v2.0.0',
      html_url: 'https://github.com/sora-yyds/SoraWriter/releases/tag/v2.0.0',
      draft: false,
      prerelease: false,
    }), { status: 200 }), '2.0.0');
    expect(result).toBeUndefined();
  });

  it('ignores release metadata outside the official repository', async () => {
    const result = await checkForUpdates(async () => new Response(JSON.stringify({
      tag_name: 'v9.9.9',
      html_url: 'https://example.com/sorawriter/releases/v9.9.9',
      draft: false,
      prerelease: false,
    }), { status: 200 }));
    expect(result).toBeUndefined();
  });

  it('downloads an official installer and verifies its size and SHA-256 digest', async () => {
    const content = 'verified installer fixture';
    const asset = releaseAsset(content);
    const update: UpdateInfo = {
      version: '2.1.0',
      name: 'SoraWriter 2.1',
      releaseUrl: 'https://github.com/sora-yyds/SoraWriter/releases/tag/v2.1.0',
      installer: {
        name: asset.name,
        size: asset.size,
        downloadUrl: asset.browser_download_url,
        sha256: asset.digest.slice('sha256:'.length),
      },
    };
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-update-'));
    try {
      const filePath = await downloadVerifiedInstaller(update, directory, async () => new Response(content));
      await expect(readFile(filePath, 'utf8')).resolves.toBe(content);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('removes a download when SHA-256 verification fails', async () => {
    const content = 'tampered installer fixture';
    const asset = releaseAsset(content);
    const update: UpdateInfo = {
      version: '2.1.0',
      name: 'SoraWriter 2.1',
      releaseUrl: 'https://github.com/sora-yyds/SoraWriter/releases/tag/v2.1.0',
      installer: {
        name: asset.name,
        size: asset.size,
        downloadUrl: asset.browser_download_url,
        sha256: '0'.repeat(64),
      },
    };
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-update-'));
    try {
      await expect(downloadVerifiedInstaller(update, directory, async () => new Response(content)))
        .rejects.toThrow('SHA-256');
      await expect(readdir(directory)).resolves.toEqual([]);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
