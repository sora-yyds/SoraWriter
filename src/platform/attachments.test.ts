import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyAttachment, readDocumentAttachment } from './attachments.js';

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

  it('reads only document-local image attachments as data URLs', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-attachments-read-'));
    try {
      const documentPath = join(directory, 'notes.md');
      const assetsDirectory = join(directory, 'assets');
      await import('node:fs/promises').then(({ mkdir }) => mkdir(assetsDirectory));
      await writeFile(join(assetsDirectory, 'pixel.png'), 'image-bytes');
      const result = await readDocumentAttachment(documentPath, 'assets/pixel.png');
      expect(result.dataUrl).toBe(`data:image/png;base64,${Buffer.from('image-bytes').toString('base64')}`);
      await expect(readDocumentAttachment(documentPath, '../notes.md')).rejects.toThrow('outside');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
