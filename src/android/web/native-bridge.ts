export interface MobileFilePayload {
  uri: string;
  displayName: string;
  sourceText?: string;
  hasUtf8Bom: boolean;
  modifiedTimeMs: number;
}

export interface MobileErrorPayload {
  operation: 'open' | 'save' | 'snapshot';
  message: string;
}

export interface SoraAndroidCallbacks {
  receiveOpen(payloadJson: string): void;
  receiveSave(payloadJson: string): void;
  receiveSaveCancelled(): void;
  receiveError(payloadJson: string): void;
  requestBack(): void;
}

export interface SoraNativeBridge {
  openDocument(): void;
  saveDocument(sourceText: string, documentUri: string, suggestedName: string, hasUtf8Bom: boolean): void;
  saveSnapshot(snapshotJson: string): void;
  loadSnapshot(): string;
  clearSnapshot(): void;
  finishApp(): void;
}

declare global {
  interface Window {
    SoraNative?: SoraNativeBridge;
    soraAndroid?: SoraAndroidCallbacks;
  }
}

export function requireNativeBridge(): SoraNativeBridge {
  if (!window.SoraNative) throw new Error('Android native bridge is unavailable.');
  return window.SoraNative;
}
