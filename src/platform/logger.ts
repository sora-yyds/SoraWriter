import { appendFile, mkdir, readFile, rename, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';

export type LogLevel = 'info' | 'warn' | 'error';

const sensitiveKey = /(api[-_]?key|authorization|token|secret|password|cookie|sourceText|documentText|content|body|headers?|filePath|path)/i;
const maxLogBytes = 1024 * 1024;
const maxLogFiles = 5;

function redact(value: unknown): unknown {
  if (typeof value === 'string') return redactDiagnosticText(value).slice(0, 2_000);
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, sensitiveKey.test(key) ? '[REDACTED]' : redact(entry)]),
    );
  }
  return value;
}

export function redactDiagnosticText(value: string): string {
  return value
    .replace(/(api[-_]?key|authorization|token|secret|password|cookie)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]')
    .replace(/([A-Z]:\\|\\\\)[^\s"']+/g, '[PATH]');
}

export async function writeLog(
  userDataPath: string,
  level: LogLevel,
  message: string,
  context?: Record<string, unknown>,
): Promise<void> {
  const directory = join(userDataPath, 'logs');
  await mkdir(directory, { recursive: true });
  await rotateLogs(userDataPath);
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message: redact(message),
    context: redact(context),
  };
  await appendFile(join(directory, 'app.log'), `${JSON.stringify(entry)}\n`, 'utf8');
}

export async function rotateLogs(userDataPath: string): Promise<void> {
  const directory = join(userDataPath, 'logs');
  const currentPath = join(directory, 'app.log');
  try {
    if ((await stat(currentPath)).size < maxLogBytes) return;
  } catch {
    return;
  }
  for (let index = maxLogFiles - 1; index >= 1; index -= 1) {
    const sourcePath = join(directory, `app.${index}.log`);
    const targetPath = join(directory, `app.${index + 1}.log`);
    await unlink(targetPath).catch(() => undefined);
    await rename(sourcePath, targetPath).catch(() => undefined);
  }
  await unlink(join(directory, 'app.1.log')).catch(() => undefined);
  await rename(currentPath, join(directory, 'app.1.log'));
}

export async function exportDiagnostics(userDataPath: string): Promise<string> {
  try {
    const contents = await Promise.all(
      ['app.log', ...Array.from({ length: maxLogFiles }, (_, index) => `app.${index + 1}.log`)]
        .map((name) => readFile(join(userDataPath, 'logs', name), 'utf8').catch(() => '')),
    );
    const content = contents.filter(Boolean).join('\n');
    return content.split('\n').filter(Boolean).map((line) => {
      try {
        return JSON.stringify(redact(JSON.parse(line)));
      } catch {
        return redactDiagnosticText(line);
      }
    }).join('\n');
  } catch {
    return '';
  }
}
