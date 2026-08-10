import { execFileSync } from 'node:child_process';

const classesRoot = 'HKCU\\Software\\Classes';
const progId = 'SoraWriter.Markdown';
const extensions = ['.md', '.markdown'] as const;

export interface RegistryClient {
  run(argumentsList: string[]): void;
  readDefault(key: string): string | undefined;
}

const defaultRegistryClient: RegistryClient = {
  run(argumentsList) {
    execFileSync('reg.exe', argumentsList, { stdio: 'ignore' });
  },
  readDefault(key) {
    try {
      const raw = execFileSync('reg.exe', ['QUERY', key, '/ve'], { encoding: 'buffer' }) as Buffer;
      const utf16Output = raw.toString('utf16le').replace(/^\uFEFF/, '');
      const utf8Output = raw.toString('utf8');
      return parseRegistryDefaultOutput(utf16Output) ?? parseRegistryDefaultOutput(utf8Output);
    } catch {
      return undefined;
    }
  },
};

const extensionKey = (extension: string): string => `${classesRoot}\\${extension}`;
const progIdKey = (): string => `${classesRoot}\\${progId}`;

export function parseRegistryDefaultOutput(output: string): string | undefined {
  const line = output.split(/\r?\n/).find((candidate) => /\bREG_[A-Z0-9_]+\b/.test(candidate));
  if (!line) return undefined;
  const typeMatch = /\bREG_[A-Z0-9_]+\b/.exec(line);
  if (!typeMatch) return undefined;
  const value = line.slice((typeMatch.index ?? 0) + typeMatch[0].length).trim();
  // reg.exe localizes its “value not set” marker, but always wraps it in parentheses.
  return !value || /^\([^\r\n]*\)$/.test(value) ? undefined : value;
}

function addValue(client: RegistryClient, key: string, valueName: string | undefined, type: 'REG_SZ' | 'REG_NONE', value: string): void {
  const argumentsList = ['ADD', key];
  if (valueName) argumentsList.push('/v', valueName);
  else argumentsList.push('/ve');
  argumentsList.push('/t', type, '/d', value, '/f');
  client.run(argumentsList);
}

function deleteValue(client: RegistryClient, key: string, valueName?: string): void {
  const argumentsList = ['DELETE', key, valueName ? '/v' : '/ve'];
  if (valueName) argumentsList.push(valueName);
  argumentsList.push('/f');
  try {
    client.run(argumentsList);
  } catch {
    // Missing registry values are expected during first install or after a partial uninstall.
  }
}

export function registerMarkdownFileAssociations(
  executablePath: string,
  client: RegistryClient = defaultRegistryClient,
): void {
  const command = `"${executablePath}" "%1"`;
  addValue(client, progIdKey(), undefined, 'REG_SZ', 'SoraWriter Markdown document');
  addValue(client, `${progIdKey()}\\DefaultIcon`, undefined, 'REG_SZ', `"${executablePath}",0`);
  addValue(client, `${progIdKey()}\\shell\\open\\command`, undefined, 'REG_SZ', command);

  for (const extension of extensions) {
    const key = extensionKey(extension);
    const existingDefault = client.readDefault(key);
    if (!existingDefault || existingDefault === progId) {
      addValue(client, key, undefined, 'REG_SZ', progId);
    }
    addValue(client, `${key}\\OpenWithProgids`, progId, 'REG_NONE', '');
  }
}

export function unregisterMarkdownFileAssociations(client: RegistryClient = defaultRegistryClient): void {
  for (const extension of extensions) {
    const key = extensionKey(extension);
    if (client.readDefault(key) === progId) deleteValue(client, key);
    deleteValue(client, `${key}\\OpenWithProgids`, progId);
  }
  try {
    client.run(['DELETE', progIdKey(), '/f']);
  } catch {
    // Missing keys are expected after an interrupted uninstall.
  }
}

export function squirrelLifecycleEvent(argumentsList: readonly string[]): 'install' | 'uninstall' | undefined {
  if (argumentsList.includes('--squirrel-uninstall')) return 'uninstall';
  if (argumentsList.includes('--squirrel-install') || argumentsList.includes('--squirrel-updated')) return 'install';
  return undefined;
}
