import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { writeFileAtomic } from './filesystem.js';
import type { PersistedWindowState } from './window-state.js';

export const SETTINGS_SCHEMA_VERSION = 5;

export interface RecentFile {
  filePath: string;
  lastOpenedAt: number;
}

export interface AppSettings {
  schemaVersion: number;
  locale: 'zh-CN' | 'en-US';
  theme: 'system' | 'light' | 'dark';
  defaultMode: 'source' | 'split' | 'live';
  autoSaveEnabled: boolean;
  recentFiles: RecentFile[];
  trustedRawHtmlKeys: string[];
  snapshotDebounceMs: number;
  snapshotMaxPerDocument: number;
  snapshotRetentionDays: number;
  windowState?: PersistedWindowState;
}

export type SettingsPatch = Partial<Pick<AppSettings, 'locale' | 'theme' | 'defaultMode' | 'autoSaveEnabled' | 'trustedRawHtmlKeys' | 'snapshotDebounceMs' | 'snapshotMaxPerDocument' | 'snapshotRetentionDays' | 'windowState'>>;

export function isSettingsPatch(value: unknown): value is SettingsPatch {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const patch = value as Record<string, unknown>;
  return Object.keys(patch).every((key) => {
    if (key === 'locale') return patch[key] === 'zh-CN' || patch[key] === 'en-US';
    if (key === 'theme') return patch[key] === 'system' || patch[key] === 'light' || patch[key] === 'dark';
    if (key === 'defaultMode') return patch[key] === 'source' || patch[key] === 'split' || patch[key] === 'live';
    if (key === 'autoSaveEnabled') return typeof patch[key] === 'boolean';
    if (key === 'snapshotDebounceMs') return typeof patch[key] === 'number' && patch[key] >= 500 && patch[key] <= 10_000;
    if (key === 'snapshotMaxPerDocument') return typeof patch[key] === 'number' && patch[key] >= 1 && patch[key] <= 50;
    if (key === 'snapshotRetentionDays') return typeof patch[key] === 'number' && patch[key] >= 1 && patch[key] <= 90;
    if (key === 'windowState') return isWindowState(patch[key]);
    return false;
  });
}

function isWindowState(value: unknown): value is PersistedWindowState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const candidate = value as Partial<PersistedWindowState>;
  const { x, y, width, height, maximized } = candidate;
  return typeof x === 'number'
    && typeof y === 'number'
    && typeof width === 'number'
    && typeof height === 'number'
    && Number.isFinite(x)
    && Number.isFinite(y)
    && Number.isFinite(width)
    && Number.isFinite(height)
    && width >= 400
    && width <= 16_384
    && height >= 300
    && height <= 16_384
    && typeof maximized === 'boolean';
}

const settingsFileName = 'settings.json';
const settingsWriteQueues = new Map<string, Promise<void>>();

function enqueueSettingsWrite<T>(userDataPath: string, operation: () => Promise<T>): Promise<T> {
  const key = join(userDataPath, settingsFileName);
  const previous = settingsWriteQueues.get(key) ?? Promise.resolve();
  const current = previous.then(operation, operation);
  const queued = current.then(() => undefined, () => undefined);
  settingsWriteQueues.set(key, queued);
  return current.finally(() => {
    if (settingsWriteQueues.get(key) === queued) settingsWriteQueues.delete(key);
  });
}

export function defaultSettings(): AppSettings {
  return {
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    locale: 'zh-CN',
    theme: 'system',
    defaultMode: 'split',
    autoSaveEnabled: false,
    recentFiles: [],
    trustedRawHtmlKeys: [],
    snapshotDebounceMs: 1_500,
    snapshotMaxPerDocument: 10,
    snapshotRetentionDays: 7,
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
  const locale = input.locale === 'en-US' ? input.locale : defaults.locale;
  const theme = input.theme === 'light' || input.theme === 'dark' ? input.theme : defaults.theme;
  const defaultMode =
    input.defaultMode === 'source' || input.defaultMode === 'live' ? input.defaultMode : defaults.defaultMode;
  const recentFiles = Array.isArray(input.recentFiles)
    ? input.recentFiles.filter(isRecentFile).slice(0, 20)
    : defaults.recentFiles;
  const trustedRawHtmlKeys = Array.isArray(input.trustedRawHtmlKeys)
    ? input.trustedRawHtmlKeys.filter((value): value is string => typeof value === 'string').slice(0, 100)
    : defaults.trustedRawHtmlKeys;
  const snapshotDebounceMs = typeof input.snapshotDebounceMs === 'number' && input.snapshotDebounceMs >= 500 && input.snapshotDebounceMs <= 10_000
    ? Math.round(input.snapshotDebounceMs)
    : defaults.snapshotDebounceMs;
  const snapshotMaxPerDocument = typeof input.snapshotMaxPerDocument === 'number' && input.snapshotMaxPerDocument >= 1 && input.snapshotMaxPerDocument <= 50
    ? Math.round(input.snapshotMaxPerDocument)
    : defaults.snapshotMaxPerDocument;
  const snapshotRetentionDays = typeof input.snapshotRetentionDays === 'number' && input.snapshotRetentionDays >= 1 && input.snapshotRetentionDays <= 90
    ? Math.round(input.snapshotRetentionDays)
    : defaults.snapshotRetentionDays;
  const windowState = isWindowState(input.windowState) ? {
    x: Math.round(input.windowState.x),
    y: Math.round(input.windowState.y),
    width: Math.round(input.windowState.width),
    height: Math.round(input.windowState.height),
    maximized: input.windowState.maximized,
  } : undefined;
  return {
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    locale,
    theme,
    defaultMode,
    autoSaveEnabled: input.autoSaveEnabled === true,
    recentFiles,
    trustedRawHtmlKeys,
    snapshotDebounceMs,
    snapshotMaxPerDocument,
    snapshotRetentionDays,
    ...(windowState ? { windowState } : {}),
  };
}

export async function trustRawHtmlDocument(userDataPath: string, key: string): Promise<AppSettings> {
  return enqueueSettingsWrite(userDataPath, async () => {
    const settings = await loadSettings(userDataPath);
    const trustedRawHtmlKeys = [key, ...settings.trustedRawHtmlKeys.filter((value) => value !== key)].slice(0, 100);
    const nextSettings = migrateSettings({ ...settings, trustedRawHtmlKeys });
    await writeSettingsFile(userDataPath, nextSettings);
    return nextSettings;
  });
}

export async function revokeRawHtmlDocument(userDataPath: string, key: string): Promise<AppSettings> {
  return enqueueSettingsWrite(userDataPath, async () => {
    const settings = await loadSettings(userDataPath);
    const nextSettings = migrateSettings({
      ...settings,
      trustedRawHtmlKeys: settings.trustedRawHtmlKeys.filter((value) => value !== key),
    });
    await writeSettingsFile(userDataPath, nextSettings);
    return nextSettings;
  });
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
  await enqueueSettingsWrite(userDataPath, async () => {
    await writeSettingsFile(userDataPath, migrateSettings(settings));
  });
}

export async function touchRecentFile(userDataPath: string, filePath: string): Promise<AppSettings> {
  return enqueueSettingsWrite(userDataPath, async () => {
    const settings = await loadSettings(userDataPath);
    const recentFiles = [
      { filePath, lastOpenedAt: Date.now() },
      ...settings.recentFiles.filter((item) => item.filePath !== filePath),
    ].slice(0, 20);
    const nextSettings = migrateSettings({ ...settings, recentFiles });
    await writeSettingsFile(userDataPath, nextSettings);
    return nextSettings;
  });
}

export async function updateSettings(userDataPath: string, patch: SettingsPatch): Promise<AppSettings> {
  return enqueueSettingsWrite(userDataPath, async () => {
    const settings = await loadSettings(userDataPath);
    const nextSettings = migrateSettings({ ...settings, ...patch });
    await writeSettingsFile(userDataPath, nextSettings);
    return nextSettings;
  });
}

async function writeSettingsFile(userDataPath: string, settings: AppSettings): Promise<void> {
  const filePath = join(userDataPath, settingsFileName);
  await writeFileAtomic(filePath, `${JSON.stringify(settings, null, 2)}\n`);
}
