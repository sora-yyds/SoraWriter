export {};

import type { SoraBridge } from '../platform/contracts.js';

declare global {
  interface Window {
    sora: SoraBridge;
  }
}
