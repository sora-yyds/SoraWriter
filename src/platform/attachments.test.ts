import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyAttachment } from './attachments.js';

describe('attachment service', () => {
  it('copies an attachment to a document-local assets directory', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-attachments-'));
    try {
      const sourcePath = join(directory, 'my image.png');
      const documentPath = join(directory, 'notes.md');
      await writeFile(sourcePath, 'image-bytes');
      const result = await copyAttachment(sourcePath, documentPath);

      expect(result.relativePath).toMatch(/^assets\/my image\.png$/);
      expect(await readFile(result.absolutePath, 'utf8')).toBe('image-bytes');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
