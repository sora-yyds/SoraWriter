import { describe, expect, it } from 'vitest';
import { redactDiagnosticText } from './logger.js';

describe('diagnostic redaction', () => {
  it('removes secrets and Windows paths from exported text', () => {
    const result = redactDiagnosticText('apiKey=secret-token path=C:\\Users\\sora\\notes.md');
    expect(result).toContain('apiKey=[REDACTED]');
    expect(result).toContain('[PATH]');
    expect(result).not.toContain('secret-token');
    expect(result).not.toContain('notes.md');
  });
});
