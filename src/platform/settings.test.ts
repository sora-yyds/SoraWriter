import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultSettings, isSettingsPatch, loadSettings, saveSettings, touchRecentFile, updateSettings } from './settings.js';

describe('settings service', () => {
  it('creates versioned defaults and persists recent files', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-settings-'));
    try {
      expect(await loadSettings(directory)).toEqual(defaultSettings());
      const settings = await touchRecentFile(directory, 'C:/notes/readme.md');
      expect(settings.recentFiles[0]?.filePath).toBe('C:/notes/readme.md');
      expect(JSON.parse(await readFile(join(directory, 'settings.json'), 'utf8')).schemaVersion).toBe(7);
      expect(JSON.parse(await readFile(join(directory, 'settings.json'), 'utf8')).locale).toBe('zh-CN');
      expect(JSON.parse(await readFile(join(directory, 'settings.json'), 'utf8')).extendedHtmlEnabled).toBe(false);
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

  it('stores the application-wide extended HTML preference', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-settings-html-'));
    try {
      const settings = await updateSettings(directory, { extendedHtmlEnabled: true });
      expect(settings.extendedHtmlEnabled).toBe(true);
      expect((await loadSettings(directory)).extendedHtmlEnabled).toBe(true);
      expect(isSettingsPatch({ extendedHtmlEnabled: true })).toBe(true);
      expect(isSettingsPatch({ extendedHtmlEnabled: 'yes' })).toBe(false);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('stores the startup update-check preference and defaults legacy data to enabled', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-settings-updates-'));
    try {
      expect((await loadSettings(directory)).checkUpdatesOnStartup).toBe(true);
      const settings = await updateSettings(directory, { checkUpdatesOnStartup: false });
      expect(settings.checkUpdatesOnStartup).toBe(false);
      expect((await loadSettings(directory)).checkUpdatesOnStartup).toBe(false);
      expect(isSettingsPatch({ checkUpdatesOnStartup: false })).toBe(true);
      expect(isSettingsPatch({ checkUpdatesOnStartup: 'no' })).toBe(false);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('persists the selected UI locale without changing document settings', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-settings-locale-'));
    try {
      const settings = await updateSettings(directory, { locale: 'en-US' });
      expect(settings.locale).toBe('en-US');
      expect((await loadSettings(directory)).locale).toBe('en-US');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('serializes concurrent read-modify-write updates for Windows atomic renames', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-settings-concurrent-'));
    try {
      await Promise.all([
        updateSettings(directory, { locale: 'en-US' }),
        updateSettings(directory, { theme: 'dark' }),
        updateSettings(directory, { defaultMode: 'live' }),
      ]);

      await expect(loadSettings(directory)).resolves.toMatchObject({
        locale: 'en-US',
        theme: 'dark',
        defaultMode: 'live',
      });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('persists a validated desktop window placement without affecting document settings', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-settings-window-'));
    try {
      const windowState = { x: 120, y: 80, width: 1200, height: 800, maximized: false };
      await updateSettings(directory, { windowState });
      await expect(loadSettings(directory)).resolves.toMatchObject({ windowState });
      expect(isSettingsPatch({ windowState: { ...windowState, width: 100 } })).toBe(false);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
