import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readUtf8File, writeFileAtomic } from './filesystem.js';

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe('filesystem service', () => {
  it('reads UTF-8 content and records line endings and a fingerprint', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-'));
    temporaryDirectories.push(directory);
    const filePath = join(directory, 'notes.md');
    await writeFileAtomic(filePath, '# Title\r\n\r\nBody');

    const result = await readUtf8File(filePath);

    expect(result.sourceText).toBe('# Title\r\n\r\nBody');
    expect(result.lineEnding).toBe('crlf');
    expect(result.fingerprint.contentHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('writes through a temporary file and leaves the exact source text', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-'));
    temporaryDirectories.push(directory);
    const filePath = join(directory, 'notes.md');

    await writeFileAtomic(filePath, 'one\n二');

    expect(await readFile(filePath, 'utf8')).toBe('one\n二');
  });

  it('preserves an explicit UTF-8 byte order mark', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-'));
    temporaryDirectories.push(directory);
    const filePath = join(directory, 'bom.md');

    await writeFileAtomic(filePath, 'hello', true);

    const result = await readUtf8File(filePath);
    expect(result.hasUtf8Bom).toBe(true);
    expect(result.sourceText).toBe('hello');
  });

  it('rejects malformed UTF-8 instead of silently replacing bytes', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-'));
    temporaryDirectories.push(directory);
    const filePath = join(directory, 'invalid.md');
    await writeFile(filePath, Buffer.from([0x23, 0xc3, 0x28]));

    await expect(readUtf8File(filePath)).rejects.toMatchObject({ name: 'InvalidUtf8Error' });
  });

  it('rejects unpaired Unicode surrogates before writing lossy UTF-8', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-'));
    temporaryDirectories.push(directory);
    const filePath = join(directory, 'invalid-unicode.md');

    await expect(writeFileAtomic(filePath, '\uD800')).rejects.toMatchObject({ name: 'InvalidUtf8Error' });
  });
});
