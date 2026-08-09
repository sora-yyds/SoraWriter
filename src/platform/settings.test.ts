import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultSettings, loadSettings, saveSettings, touchRecentFile } from './settings.js';

describe('settings service', () => {
  it('creates versioned defaults and persists recent files', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-settings-'));
    try {
      expect(await loadSettings(directory)).toEqual(defaultSettings());
      const settings = await touchRecentFile(directory, 'C:/notes/readme.md');
      expect(settings.recentFiles[0]?.filePath).toBe('C:/notes/readme.md');
      expect(JSON.parse(await readFile(join(directory, 'settings.json'), 'utf8')).schemaVersion).toBe(1);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('migrates malformed settings back to safe defaults', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-settings-'));
    try {
      await saveSettings(directory, { ...defaultSettings(), theme: 'dark', recentFiles: [] });
      expect((await loadSettings(directory)).theme).toBe('dark');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
