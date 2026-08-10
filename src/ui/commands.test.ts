import { describe, expect, it, vi } from 'vitest';
import { createCommandRegistry } from './commands.js';

describe('fixed command registry', () => {
  it('maps the fixed save shortcuts without conflating Save As', () => {
    const actions = {
      newDocument: vi.fn(),
      openDocument: vi.fn(),
      saveDocument: vi.fn(),
      saveAsDocument: vi.fn(),
      insertImage: vi.fn(),
      exportHtml: vi.fn(),
      exportDiagnostics: vi.fn(),
      checkForUpdates: vi.fn(),
      undo: vi.fn(),
      redo: vi.fn(),
    };
    const registry = createCommandRegistry(actions);

    expect(registry.commandForShortcut({ key: 's', ctrlOrMeta: true, shift: false })).toBe('save-document');
    expect(registry.commandForShortcut({ key: 'S', ctrlOrMeta: true, shift: true })).toBe('save-as-document');
    expect(registry.commandForShortcut({ key: 's', ctrlOrMeta: false, shift: false })).toBeUndefined();
    expect(registry.commandForShortcut({ key: 's', ctrlOrMeta: true, shift: false, isComposing: true })).toBeUndefined();
  });

  it('executes actions through the registered command id', async () => {
    const saveAsDocument = vi.fn();
    const actions = {
      newDocument: vi.fn(),
      openDocument: vi.fn(),
      saveDocument: vi.fn(),
      saveAsDocument,
      insertImage: vi.fn(),
      exportHtml: vi.fn(),
      exportDiagnostics: vi.fn(),
      checkForUpdates: vi.fn(),
      undo: vi.fn(),
      redo: vi.fn(),
    };
    const registry = createCommandRegistry(actions);

    await registry.execute('save-as-document');

    expect(saveAsDocument).toHaveBeenCalledOnce();
  });
});
