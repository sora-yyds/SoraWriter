import { copyFile, mkdir, rename, stat, unlink } from 'node:fs/promises';
import { basename, dirname, extname, join, parse } from 'node:path';
import { randomUUID } from 'node:crypto';
import { normalizeFilePath } from './filesystem.js';

export interface AttachmentCopyResult {
  absolutePath: string;
  relativePath: string;
}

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
