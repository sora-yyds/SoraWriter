import { describe, expect, it } from 'vitest';
import { checkForUpdates } from './updater.js';

describe('updater', () => {
  it('normalizes a stable GitHub release', async () => {
    const result = await checkForUpdates(async () => new Response(JSON.stringify({
      tag_name: 'v2.1.0',
      name: 'SoraWriter 2.1',
      html_url: 'https://github.com/sora-yyds/SoraWriter/releases/tag/v2.1.0',
      draft: false,
      prerelease: false,
    }), { status: 200 }));
    expect(result?.version).toBe('2.1.0');
    expect(result?.releaseUrl).toContain('v2.1.0');
  });
});
