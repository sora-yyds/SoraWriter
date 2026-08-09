import { copyFile, mkdir, readFile, readdir, rename, rm, stat, unlink } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, parse, relative, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { normalizeFilePath } from './filesystem.js';

export interface AttachmentCopyResult {
  absolutePath: string;
  relativePath: string;
  temporary?: boolean;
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

function assertSafeDocumentId(documentId: string): string {
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(documentId)) throw new Error('Invalid temporary document id.');
  return documentId;
}

const temporaryAssetsDirectory = (userDataPath: string, documentId: string): string =>
  join(normalizeFilePath(userDataPath), 'temp', 'attachments', assertSafeDocumentId(documentId), 'assets');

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

export async function copyTemporaryAttachment(
  sourceInputPath: string,
  userDataPath: string,
  documentId: string,
): Promise<AttachmentCopyResult> {
  const sourcePath = normalizeFilePath(sourceInputPath);
  const assetsDirectory = temporaryAssetsDirectory(userDataPath, documentId);
  await mkdir(assetsDirectory, { recursive: true });
  const targetPath = await uniquePath(assetsDirectory, safeName(sourcePath));
  const temporaryPath = join(assetsDirectory, `.${basename(targetPath)}.${randomUUID()}.tmp`);

  try {
    await copyFile(sourcePath, temporaryPath);
    await rename(temporaryPath, targetPath);
    return {
      absolutePath: targetPath,
      relativePath: `assets/${basename(targetPath)}`,
      temporary: true,
    };
  } finally {
    await unlink(temporaryPath).catch(() => undefined);
  }
}

export async function migrateTemporaryAttachments(
  userDataPath: string,
  documentId: string,
  documentInputPath: string,
): Promise<void> {
  const sourceAssetsDirectory = temporaryAssetsDirectory(userDataPath, documentId);
  const documentPath = normalizeFilePath(documentInputPath);
  const targetAssetsDirectory = join(dirname(documentPath), 'assets');
  let names: string[];
  try {
    names = (await readdir(sourceAssetsDirectory, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
      .map((entry) => entry.name);
  } catch {
    return;
  }
  if (names.length === 0) return;

  await mkdir(targetAssetsDirectory, { recursive: true });
  const createdTargets: string[] = [];
  const temporaryCopies: string[] = [];
  try {
    for (const name of names) {
      const sourcePath = join(sourceAssetsDirectory, name);
      const targetPath = join(targetAssetsDirectory, name);
      try {
        const [sourceBytes, targetBytes] = await Promise.all([readFile(sourcePath), readFile(targetPath)]);
        if (!sourceBytes.equals(targetBytes)) {
          throw new Error(`Attachment name conflict: ${name}`);
        }
        temporaryCopies.push(sourcePath);
        continue;
      } catch (error) {
        if (error instanceof Error && error.message.startsWith('Attachment name conflict:')) throw error;
        // The destination does not exist; copy it into a temporary sibling and commit with rename.
      }
      const temporaryTarget = join(targetAssetsDirectory, `.${name}.${randomUUID()}.tmp`);
      await copyFile(sourcePath, temporaryTarget);
      await rename(temporaryTarget, targetPath);
      createdTargets.push(targetPath);
      temporaryCopies.push(sourcePath);
    }
    await Promise.all(temporaryCopies.map((sourcePath) => unlink(sourcePath)));
    await rm(join(sourceAssetsDirectory, '..'), { recursive: true, force: true });
  } catch (error) {
    await Promise.all(createdTargets.map((targetPath) => unlink(targetPath).catch(() => undefined)));
    throw error;
  }
}

async function readAttachmentAt(assetsDirectory: string, relativeInputPath: string): Promise<AttachmentReadResult> {
  if (isAbsolute(relativeInputPath)) throw new Error('Attachment path must be relative.');
  const targetPath = resolve(dirname(assetsDirectory), relativeInputPath.replaceAll('/', '\\'));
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

export async function readDocumentAttachment(
  documentInputPath: string,
  relativeInputPath: string,
): Promise<AttachmentReadResult> {
  const documentPath = normalizeFilePath(documentInputPath);
  const assetsDirectory = resolve(dirname(documentPath), 'assets');
  return readAttachmentAt(assetsDirectory, relativeInputPath);
}

export async function readTemporaryAttachment(
  userDataPath: string,
  documentId: string,
  relativeInputPath: string,
): Promise<AttachmentReadResult> {
  return readAttachmentAt(temporaryAssetsDirectory(userDataPath, documentId), relativeInputPath);
}
