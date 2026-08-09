import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { writeFileAtomic } from './filesystem.js';

export const SETTINGS_SCHEMA_VERSION = 2;

export interface RecentFile {
  filePath: string;
  lastOpenedAt: number;
}

export interface AppSettings {
  schemaVersion: number;
  theme: 'system' | 'light' | 'dark';
  defaultMode: 'source' | 'split' | 'live';
  autoSaveEnabled: boolean;
  recentFiles: RecentFile[];
  trustedRawHtmlKeys: string[];
}

export type SettingsPatch = Partial<Pick<AppSettings, 'theme' | 'defaultMode' | 'autoSaveEnabled' | 'trustedRawHtmlKeys'>>;

export function isSettingsPatch(value: unknown): value is SettingsPatch {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const patch = value as Record<string, unknown>;
  return Object.keys(patch).every((key) => {
    if (key === 'theme') return patch[key] === 'system' || patch[key] === 'light' || patch[key] === 'dark';
    if (key === 'defaultMode') return patch[key] === 'source' || patch[key] === 'split' || patch[key] === 'live';
    if (key === 'autoSaveEnabled') return typeof patch[key] === 'boolean';
    return false;
  });
}

const settingsFileName = 'settings.json';

export function defaultSettings(): AppSettings {
  return {
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    theme: 'system',
    defaultMode: 'split',
    autoSaveEnabled: false,
    recentFiles: [],
    trustedRawHtmlKeys: [],
  };
}

function isRecentFile(value: unknown): value is RecentFile {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<RecentFile>;
  return typeof candidate.filePath === 'string' && typeof candidate.lastOpenedAt === 'number';
}

function migrateSettings(value: unknown): AppSettings {
  const defaults = defaultSettings();
  if (!value || typeof value !== 'object') return defaults;
  const input = value as Partial<AppSettings>;
  const theme = input.theme === 'light' || input.theme === 'dark' ? input.theme : defaults.theme;
  const defaultMode =
    input.defaultMode === 'source' || input.defaultMode === 'live' ? input.defaultMode : defaults.defaultMode;
  const recentFiles = Array.isArray(input.recentFiles)
    ? input.recentFiles.filter(isRecentFile).slice(0, 20)
    : defaults.recentFiles;
  const trustedRawHtmlKeys = Array.isArray(input.trustedRawHtmlKeys)
    ? input.trustedRawHtmlKeys.filter((value): value is string => typeof value === 'string').slice(0, 100)
    : defaults.trustedRawHtmlKeys;
  return {
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    theme,
    defaultMode,
    autoSaveEnabled: input.autoSaveEnabled === true,
    recentFiles,
    trustedRawHtmlKeys,
  };
}

export async function trustRawHtmlDocument(userDataPath: string, key: string): Promise<AppSettings> {
  const settings = await loadSettings(userDataPath);
  const trustedRawHtmlKeys = [key, ...settings.trustedRawHtmlKeys.filter((value) => value !== key)].slice(0, 100);
  return saveAndReturn(userDataPath, { ...settings, trustedRawHtmlKeys });
}

export async function loadSettings(userDataPath: string): Promise<AppSettings> {
  const filePath = join(userDataPath, settingsFileName);
  try {
    const sourceText = await readFile(filePath, 'utf8');
    return migrateSettings(JSON.parse(sourceText));
  } catch {
    return defaultSettings();
  }
}

export async function saveSettings(userDataPath: string, settings: AppSettings): Promise<void> {
  const filePath = join(userDataPath, settingsFileName);
  await writeFileAtomic(filePath, `${JSON.stringify(migrateSettings(settings), null, 2)}\n`);
}

export async function touchRecentFile(userDataPath: string, filePath: string): Promise<AppSettings> {
  const settings = await loadSettings(userDataPath);
  const recentFiles = [
    { filePath, lastOpenedAt: Date.now() },
    ...settings.recentFiles.filter((item) => item.filePath !== filePath),
  ].slice(0, 20);
  const nextSettings = { ...settings, recentFiles };
  await saveSettings(userDataPath, nextSettings);
  return nextSettings;
}

export async function updateSettings(userDataPath: string, patch: SettingsPatch): Promise<AppSettings> {
  const settings = await loadSettings(userDataPath);
  return saveAndReturn(userDataPath, { ...settings, ...patch });
}

async function saveAndReturn(userDataPath: string, settings: AppSettings): Promise<AppSettings> {
  const nextSettings = migrateSettings(settings);
  await saveSettings(userDataPath, nextSettings);
  return nextSettings;
}
