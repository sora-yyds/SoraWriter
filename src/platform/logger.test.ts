import { describe, expect, it } from 'vitest';
import { exportDiagnostics, redactDiagnosticText, writeLog } from './logger.js';
import { mkdtemp, rm } from 'node:fs/promises';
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
});
