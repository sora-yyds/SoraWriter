export {};

declare global {
  interface Window {
    sora: {
      getAppInfo(): Promise<{ name: string; version: string }>;
      openExternal(value: string): Promise<void>;
    };
  }
}
