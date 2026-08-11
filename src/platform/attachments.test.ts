import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  copyAttachment,
  copyAttachmentBytes,
  copyTemporaryAttachment,
  copyTemporaryAttachmentBytes,
  migrateTemporaryAttachments,
  readDocumentAttachment,
  readTemporaryAttachment,
} from './attachments.js';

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

  it('reads document-relative image paths, including a parent assets directory, as data URLs', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-attachments-read-'));
    try {
      const documentDirectory = join(directory, 'documents');
      const documentPath = join(documentDirectory, 'notes.md');
      const assetsDirectory = join(documentDirectory, 'assets');
      const parentAssetsDirectory = join(directory, 'assets');
      await import('node:fs/promises').then(({ mkdir }) => Promise.all([
        mkdir(assetsDirectory, { recursive: true }),
        mkdir(parentAssetsDirectory, { recursive: true }),
      ]));
      await writeFile(join(assetsDirectory, 'pixel.png'), 'image-bytes');
      await writeFile(join(documentDirectory, 'sibling.png'), 'sibling-bytes');
      await writeFile(join(parentAssetsDirectory, 'parent.png'), 'parent-bytes');
      const result = await readDocumentAttachment(documentPath, 'assets/pixel.png');
      expect(result.dataUrl).toBe(`data:image/png;base64,${Buffer.from('image-bytes').toString('base64')}`);
      const sibling = await readDocumentAttachment(documentPath, './sibling.png');
      expect(sibling.dataUrl).toBe(`data:image/png;base64,${Buffer.from('sibling-bytes').toString('base64')}`);
      const parent = await readDocumentAttachment(documentPath, '../assets/parent.png');
      expect(parent.dataUrl).toBe(`data:image/png;base64,${Buffer.from('parent-bytes').toString('base64')}`);
      await expect(readDocumentAttachment(documentPath, '../notes.md')).rejects.toThrow('not allowed');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('keeps unsaved attachments in private temporary storage and migrates them on first save', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-attachments-temp-'));
    try {
      const sourcePath = join(directory, 'diagram.png');
      const documentPath = join(directory, 'notes.md');
      await writeFile(sourcePath, 'image-bytes');

      const copied = await copyTemporaryAttachment(sourcePath, directory, 'doc-1');
      expect(copied.temporary).toBe(true);
      expect(await readTemporaryAttachment(directory, 'doc-1', copied.relativePath)).toEqual({
        dataUrl: `data:image/png;base64,${Buffer.from('image-bytes').toString('base64')}`,
      });

      await migrateTemporaryAttachments(directory, 'doc-1', documentPath);
      expect(await readDocumentAttachment(documentPath, copied.relativePath)).toEqual({
        dataUrl: `data:image/png;base64,${Buffer.from('image-bytes').toString('base64')}`,
      });
      await expect(readTemporaryAttachment(directory, 'doc-1', copied.relativePath)).rejects.toThrow();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('copies image bytes for clipboard images and preserves atomic attachment paths', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-attachments-bytes-'));
    try {
      const documentPath = join(directory, 'notes.md');
      const bytes = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
      const copied = await copyAttachmentBytes(bytes, 'clipboard-image', 'image/png', documentPath);
      expect(copied.relativePath).toBe('assets/clipboard-image.png');
      expect(await readFile(copied.absolutePath)).toEqual(Buffer.from(bytes));

      const temporary = await copyTemporaryAttachmentBytes(bytes, 'pasted.png', '', directory, 'doc-2');
      expect(temporary).toMatchObject({ relativePath: 'assets/pasted.png', temporary: true });
      expect(await readTemporaryAttachment(directory, 'doc-2', temporary.relativePath)).toEqual({
        dataUrl: `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`,
      });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('rejects unsupported or oversized clipboard image bytes', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-attachments-bytes-invalid-'));
    try {
      await expect(copyAttachmentBytes(new Uint8Array([1]), 'payload.bin', 'application/octet-stream', join(directory, 'notes.md')))
        .rejects.toThrow('not allowed');
      await expect(copyAttachmentBytes(new Uint8Array(10 * 1024 * 1024 + 1), 'large.png', 'image/png', join(directory, 'notes.md')))
        .rejects.toThrow('too large');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
