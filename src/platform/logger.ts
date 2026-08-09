import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export type LogLevel = 'info' | 'warn' | 'error';

const sensitiveKey = /(api[-_]?key|authorization|token|secret|password|cookie|sourceText|documentText|content|body|headers?|filePath|path)/i;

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
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message: redact(message),
    context: redact(context),
  };
  await appendFile(join(directory, 'app.log'), `${JSON.stringify(entry)}\n`, 'utf8');
}

export async function exportDiagnostics(userDataPath: string): Promise<string> {
  try {
    const content = await readFile(join(userDataPath, 'logs', 'app.log'), 'utf8');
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
