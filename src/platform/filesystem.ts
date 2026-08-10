import { createHash, randomUUID } from 'node:crypto';
import { dirname, isAbsolute, join, parse, resolve } from 'node:path';
import { mkdir, open, readFile, rename, stat, unlink } from 'node:fs/promises';
import { TextDecoder } from 'node:util';
import type { VersionFingerprint } from '../core/document.js';
import type { FileReadResult, FileWriteResult } from './contracts.js';

const utf8Bom = '\uFEFF';
const strictUtf8 = (): TextDecoder => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function invalidUtf8Error(): Error {
  const error = new Error('The Markdown document must be valid UTF-8 text.');
  error.name = 'InvalidUtf8Error';
  return error;
}

export function normalizeFilePath(filePath: string): string {
  if (!isAbsolute(filePath)) throw new Error('File path must be absolute.');
  return resolve(filePath);
}

function detectLineEnding(sourceText: string): FileReadResult['lineEnding'] {
  const hasCrLf = sourceText.includes('\r\n');
  const withoutCrLf = sourceText.replaceAll('\r\n', '');
  const hasLf = withoutCrLf.includes('\n');
  const hasCr = withoutCrLf.includes('\r');
  if ((hasCrLf && (hasLf || hasCr)) || (hasLf && hasCr)) return 'mixed';
  if (hasCrLf) return 'crlf';
  return 'lf';
}

function fingerprintFromBytes(bytes: Buffer, fileStats: Awaited<ReturnType<typeof stat>>): VersionFingerprint {
  return {
    contentHash: createHash('sha256').update(bytes).digest('hex'),
    modifiedTimeMs:
      typeof fileStats.mtimeMs === 'bigint' ? Number(fileStats.mtimeMs) : fileStats.mtimeMs,
    inode: fileStats.ino === undefined ? undefined : String(fileStats.ino),
  };
}

async function readFingerprint(filePath: string, bytes?: Buffer): Promise<VersionFingerprint> {
  const fileStats = await stat(filePath);
  const fileBytes = bytes ?? (await readFile(filePath));
  return fingerprintFromBytes(fileBytes, fileStats);
}

export async function readUtf8File(inputPath: string): Promise<FileReadResult> {
  const filePath = normalizeFilePath(inputPath);
  const bytes = await readFile(filePath);
  let decoded: string;
  try {
    decoded = strictUtf8().decode(bytes);
  } catch {
    throw invalidUtf8Error();
  }
  const hasUtf8Bom = decoded.startsWith(utf8Bom);
  const sourceText = hasUtf8Bom ? decoded.slice(1) : decoded;
  const fileStats = await stat(filePath);

  return {
    filePath,
    sourceText,
    encoding: 'utf-8',
    lineEnding: detectLineEnding(sourceText),
    hasUtf8Bom,
    fingerprint: fingerprintFromBytes(bytes, fileStats),
  };
}

export async function writeFileAtomic(
  inputPath: string,
  sourceText: string,
  hasUtf8Bom = false,
): Promise<FileWriteResult> {
  const filePath = normalizeFilePath(inputPath);
  const directory = dirname(filePath);
  await mkdir(directory, { recursive: true });

  const parsed = parse(filePath);
  const temporaryPath = join(directory, `.${parsed.base}.${randomUUID()}.tmp`);
  const expectedText = `${hasUtf8Bom ? utf8Bom : ''}${sourceText}`;
  const bytes = Buffer.from(expectedText, 'utf8');
  try {
    if (strictUtf8().decode(bytes) !== expectedText) throw invalidUtf8Error();
  } catch (error) {
    if (error instanceof Error && error.name === 'InvalidUtf8Error') throw error;
    throw invalidUtf8Error();
  }

  try {
    const temporaryFile = await open(temporaryPath, 'wx');
    try {
      await temporaryFile.writeFile(bytes);
      await temporaryFile.sync();
    } finally {
      await temporaryFile.close();
    }
    await rename(temporaryPath, filePath);
    return { filePath, fingerprint: await readFingerprint(filePath, bytes) };
  } finally {
    await unlink(temporaryPath).catch(() => undefined);
  }
}
