import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { deleteRecoverySnapshot, listRecoverySnapshots, saveRecoverySnapshot } from './recovery.js';

describe('recovery service', () => {
  it('writes, lists and deletes raw Markdown snapshots', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-recovery-'));
    try {
      const snapshot = await saveRecoverySnapshot(directory, {
        documentId: 'doc-1',
        sourceText: '# Draft',
        savedFingerprint: {},
        cursorOffset: 8,
        scrollTop: 240,
      });
      expect((await listRecoverySnapshots(directory))[0]).toMatchObject({
        sourceText: '# Draft',
        cursorOffset: 8,
        scrollTop: 240,
      });
      await deleteRecoverySnapshot(directory, snapshot.recoveryId);
      expect(await listRecoverySnapshots(directory)).toHaveLength(0);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('keeps at most ten recent snapshots per document', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sorawriter-recovery-retention-'));
    try {
      for (let index = 0; index < 12; index += 1) {
        await saveRecoverySnapshot(directory, {
          documentId: 'doc-1',
          sourceText: `# Draft ${index}`,
          savedFingerprint: {},
        });
      }
      expect(await listRecoverySnapshots(directory)).toHaveLength(10);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
