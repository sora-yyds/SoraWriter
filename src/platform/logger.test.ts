import { describe, expect, it } from 'vitest';
import { exportDiagnostics, redactDiagnosticText, writeLog } from './logger.js';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

describe('diagnostic redaction', () => {
  it('removes secrets and Windows paths from exported text', () => {
    const result = redactDiagnosticText('apiKey=secret-token path=C:\\Users\\sora\\notes.md');
    expect(result).toContain('apiKey=[REDACTED]');
    expect(result).toContain('[PATH]');
    expect(result).not.toContain('secret-token');
    expect(result).not.toContain('notes.md');
  });

  it('redacts document fields before diagnostics leave the machine', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-logs-'));
    try {
      await writeLog(directory, 'error', 'render failed', {
        sourceText: '# private document',
        filePath: 'C:/Users/sora/private.md',
        headers: { authorization: 'Bearer secret' },
      });
      const exported = await exportDiagnostics(directory);
      expect(exported).not.toContain('private document');
      expect(exported).not.toContain('private.md');
      expect(exported).not.toContain('Bearer secret');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('rotates local logs before they grow without bound', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-logs-rotate-'));
    try {
      const logsDirectory = join(directory, 'logs');
      await import('node:fs/promises').then(({ mkdir }) => mkdir(logsDirectory));
      await writeFile(join(logsDirectory, 'app.log'), Buffer.alloc(1024 * 1024 + 1, 'x'));
      await writeLog(directory, 'info', 'after rotation');
      expect((await readFile(join(logsDirectory, 'app.1.log'))).byteLength).toBeGreaterThan(1024 * 1024);
      expect(await readFile(join(logsDirectory, 'app.log'), 'utf8')).toContain('after rotation');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
