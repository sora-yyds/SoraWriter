import { randomUUID } from 'node:crypto';
import { readdir, readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { VersionFingerprint } from '../core/document.js';
import { writeFileAtomic } from './filesystem.js';

export interface RecoverySnapshot {
  recoveryId: string;
  documentId: string;
  filePath?: string;
  sourceText: string;
  savedFingerprint: VersionFingerprint;
  cursorOffset?: number;
  scrollTop?: number;
  createdAt: number;
  updatedAt: number;
}

export type RecoverySnapshotInput = Omit<RecoverySnapshot, 'recoveryId' | 'createdAt' | 'updatedAt'> & {
  recoveryId?: string;
  createdAt?: number;
};

const recoveryDirectory = (userDataPath: string): string => join(userDataPath, 'recovery');
const recoveryFile = (userDataPath: string, recoveryId: string): string => {
  if (!/^[a-zA-Z0-9_-]+$/.test(recoveryId)) throw new Error('Invalid recovery id.');
  return join(recoveryDirectory(userDataPath), `${recoveryId}.json`);
};

export async function saveRecoverySnapshot(
  userDataPath: string,
  snapshot: RecoverySnapshotInput,
): Promise<RecoverySnapshot> {
  const now = Date.now();
  const recoveryId = snapshot.recoveryId ?? randomUUID();
  const result: RecoverySnapshot = {
    ...snapshot,
    recoveryId,
    createdAt: snapshot.createdAt ?? now,
    updatedAt: now,
  };
  await writeFileAtomic(recoveryFile(userDataPath, recoveryId), `${JSON.stringify(result, null, 2)}\n`);
  return result;
}

export async function listRecoverySnapshots(userDataPath: string): Promise<RecoverySnapshot[]> {
  try {
    const names = await readdir(recoveryDirectory(userDataPath));
    const snapshots = await Promise.all(
      names.filter((name) => name.endsWith('.json')).map(async (name) => {
        try {
          const sourceText = await readFile(join(recoveryDirectory(userDataPath), name), 'utf8');
          return JSON.parse(sourceText) as RecoverySnapshot;
        } catch {
          return undefined;
        }
      }),
    );
    return snapshots
      .filter((snapshot): snapshot is RecoverySnapshot => Boolean(snapshot?.recoveryId && snapshot.sourceText !== undefined))
      .sort((left, right) => right.updatedAt - left.updatedAt);
  } catch {
    return [];
  }
}

export async function deleteRecoverySnapshot(userDataPath: string, recoveryId: string): Promise<void> {
  await unlink(recoveryFile(userDataPath, recoveryId)).catch(() => undefined);
}
