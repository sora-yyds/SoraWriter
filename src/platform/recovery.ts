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

export interface RecoveryRetentionPolicy {
  maxPerDocument: number;
  maxAgeMs: number;
}

export const defaultRecoveryRetentionPolicy: RecoveryRetentionPolicy = {
  maxPerDocument: 10,
  maxAgeMs: 7 * 24 * 60 * 60 * 1_000,
};

const recoveryDirectory = (userDataPath: string): string => join(userDataPath, 'recovery');
const recoveryFile = (userDataPath: string, recoveryId: string): string => {
  if (!/^[a-zA-Z0-9_-]+$/.test(recoveryId)) throw new Error('Invalid recovery id.');
  return join(recoveryDirectory(userDataPath), `${recoveryId}.json`);
};

export async function saveRecoverySnapshot(
  userDataPath: string,
  snapshot: RecoverySnapshotInput,
  policy: RecoveryRetentionPolicy = defaultRecoveryRetentionPolicy,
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
  await pruneRecoverySnapshots(userDataPath, result.documentId, policy);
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

export async function pruneRecoverySnapshots(
  userDataPath: string,
  documentId: string,
  policy: RecoveryRetentionPolicy = defaultRecoveryRetentionPolicy,
): Promise<void> {
  const snapshots = (await listRecoverySnapshots(userDataPath))
    .filter((snapshot) => snapshot.documentId === documentId)
    .sort((left, right) => right.updatedAt - left.updatedAt);
  const cutoff = Date.now() - policy.maxAgeMs;
  const keep = snapshots.slice(0, Math.max(1, policy.maxPerDocument)).filter((snapshot) => snapshot.updatedAt >= cutoff);
  const keepIds = new Set(keep.map((snapshot) => snapshot.recoveryId));
  await Promise.all(snapshots
    .filter((snapshot) => !keepIds.has(snapshot.recoveryId))
    .map((snapshot) => deleteRecoverySnapshot(userDataPath, snapshot.recoveryId)));
}
