import { describe, expect, it } from 'vitest';
import {
  registerMarkdownFileAssociations,
  parseRegistryDefaultOutput,
  squirrelLifecycleEvent,
  unregisterMarkdownFileAssociations,
  type RegistryClient,
} from './file-associations.js';

function createRegistryClient(defaults: Record<string, string | undefined> = {}): RegistryClient & { calls: string[][] } {
  const calls: string[][] = [];
  return {
    calls,
    run(argumentsList) { calls.push(argumentsList); },
    readDefault(key) { return defaults[key]; },
  };
}

describe('Windows Markdown file associations', () => {
  it('registers a ProgID and does not override another default application', () => {
    const client = createRegistryClient({ 'HKCU\\Software\\Classes\\.md': 'Other.Markdown' });
    registerMarkdownFileAssociations('C:\\Apps\\SoraWriter.exe', client);

    expect(client.calls.some((call) => call.some((value) => value.includes('OpenWithProgids')) && call.includes('SoraWriter.Markdown'))).toBe(true);
    expect(client.calls.some((call) => call[0] === 'ADD' && call[1] === 'HKCU\\Software\\Classes\\.md' && call.includes('/ve'))).toBe(false);
    expect(client.calls.some((call) => call[0] === 'ADD' && call[1] === 'HKCU\\Software\\Classes\\.markdown' && call.includes('/ve'))).toBe(true);
  });

  it('removes only SoraWriter-owned extension values during uninstall', () => {
    const client = createRegistryClient({
      'HKCU\\Software\\Classes\\.md': 'SoraWriter.Markdown',
      'HKCU\\Software\\Classes\\.markdown': 'Other.Markdown',
    });
    unregisterMarkdownFileAssociations(client);

    expect(client.calls.some((call) => call[0] === 'DELETE' && call[1] === 'HKCU\\Software\\Classes\\.md' && call.includes('/ve'))).toBe(true);
    expect(client.calls.some((call) => call[0] === 'DELETE' && call[1] === 'HKCU\\Software\\Classes\\.markdown' && call.includes('/ve'))).toBe(false);
    expect(client.calls.some((call) => call.some((value) => value.includes('OpenWithProgids')) && call.includes('SoraWriter.Markdown'))).toBe(true);
  });

  it('recognizes only Squirrel lifecycle arguments', () => {
    expect(squirrelLifecycleEvent(['--squirrel-install', '2.0.0'])).toBe('install');
    expect(squirrelLifecycleEvent(['--squirrel-updated', '2.0.0'])).toBe('install');
    expect(squirrelLifecycleEvent(['--squirrel-uninstall', '2.0.0'])).toBe('uninstall');
    expect(squirrelLifecycleEvent(['--user-data-dir=C:\\Temp'])).toBeUndefined();
  });

  it('parses registry default values from reg.exe output', () => {
    expect(parseRegistryDefaultOutput('\r\n    (Default)    REG_SZ    SoraWriter.Markdown\r\n')).toBe('SoraWriter.Markdown');
    expect(parseRegistryDefaultOutput('\r\n    (Default)    REG_SZ    (value not set)\r\n')).toBeUndefined();
    expect(parseRegistryDefaultOutput('\r\n    (默认)    REG_SZ    Other.Markdown\r\n')).toBe('Other.Markdown');
    expect(parseRegistryDefaultOutput('\r\n    (默认)    REG_SZ    (数值未设置)\r\n')).toBeUndefined();
    expect(parseRegistryDefaultOutput('HKEY_CURRENT_USER\\Software\\Classes\\.md\r\n')).toBeUndefined();
  });
});
