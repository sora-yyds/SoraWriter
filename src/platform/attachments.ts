import { copyFile, mkdir, readFile, rename, stat, unlink } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, parse, relative, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { normalizeFilePath } from './filesystem.js';

export interface AttachmentCopyResult {
  absolutePath: string;
  relativePath: string;
}

export interface AttachmentReadResult {
  dataUrl: string;
}

const mimeTypes: Record<string, string> = {
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

const safeName = (value: string): string => {
  const parsed = parse(basename(value));
  const stem = parsed.name.replace(/[<>:"/\\|?*]/g, '-').trim() || 'image';
  const extension = extname(parsed.base).replace(/[^a-zA-Z0-9.]/g, '').toLowerCase();
  return `${stem.slice(0, 120)}${extension}`;
};

async function uniquePath(directory: string, fileName: string): Promise<string> {
  const parsed = parse(fileName);
  let candidate = join(directory, fileName);
  let suffix = 1;
  while (true) {
    try {
      await stat(candidate);
      candidate = join(directory, `${parsed.name}-${suffix}${parsed.ext}`);
      suffix += 1;
    } catch {
      return candidate;
    }
  }
}

export async function copyAttachment(sourceInputPath: string, documentInputPath: string): Promise<AttachmentCopyResult> {
  const sourcePath = normalizeFilePath(sourceInputPath);
  const documentPath = normalizeFilePath(documentInputPath);
  const assetsDirectory = join(dirname(documentPath), 'assets');
  await mkdir(assetsDirectory, { recursive: true });
  const targetPath = await uniquePath(assetsDirectory, safeName(sourcePath));
  const temporaryPath = join(assetsDirectory, `.${basename(targetPath)}.${randomUUID()}.tmp`);

  try {
    await copyFile(sourcePath, temporaryPath);
    await rename(temporaryPath, targetPath);
    return {
      absolutePath: targetPath,
      relativePath: `assets/${basename(targetPath)}`,
    };
  } finally {
    await unlink(temporaryPath).catch(() => undefined);
  }
}

export async function readDocumentAttachment(
  documentInputPath: string,
  relativeInputPath: string,
): Promise<AttachmentReadResult> {
  const documentPath = normalizeFilePath(documentInputPath);
  if (isAbsolute(relativeInputPath)) throw new Error('Attachment path must be relative.');
  const assetsDirectory = resolve(dirname(documentPath), 'assets');
  const targetPath = resolve(dirname(documentPath), relativeInputPath.replaceAll('/', '\\'));
  const targetRelativePath = relative(assetsDirectory, targetPath);
  if (!targetRelativePath || targetRelativePath.startsWith('..') || isAbsolute(targetRelativePath)) {
    throw new Error('Attachment path is outside the document assets directory.');
  }
  const extension = extname(targetPath).toLowerCase();
  const mimeType = mimeTypes[extension];
  if (!mimeType) throw new Error('Attachment type is not allowed.');
  const bytes = await readFile(targetPath);
  if (bytes.byteLength > 10 * 1024 * 1024) throw new Error('Attachment is too large to preview.');
  return { dataUrl: `data:${mimeType};base64,${bytes.toString('base64')}` };
}
