export type CommandId =
  | 'new-document'
  | 'open-document'
  | 'save-document'
  | 'save-as-document'
  | 'insert-image'
  | 'export-html'
  | 'export-diagnostics'
  | 'check-updates'
  | 'undo'
  | 'redo';

export interface CommandActions {
  newDocument(): void;
  openDocument(): void | Promise<unknown>;
  saveDocument(): void | Promise<unknown>;
  saveAsDocument(): void | Promise<unknown>;
  insertImage(): void | Promise<unknown>;
  exportHtml(): void | Promise<unknown>;
  exportDiagnostics(): void | Promise<unknown>;
  checkForUpdates(): void | Promise<unknown>;
  undo(): void;
  redo(): void;
}

export interface CommandShortcut {
  key: string;
  shift?: boolean;
}

export interface CommandDefinition {
  id: CommandId;
  action: keyof CommandActions;
  labelKey: string;
  shortcut?: CommandShortcut;
}

export const COMMAND_DEFINITIONS: readonly CommandDefinition[] = [
  { id: 'new-document', action: 'newDocument', labelKey: 'toolbar.new', shortcut: { key: 'n' } },
  { id: 'open-document', action: 'openDocument', labelKey: 'toolbar.open', shortcut: { key: 'o' } },
  { id: 'save-document', action: 'saveDocument', labelKey: 'toolbar.save', shortcut: { key: 's' } },
  { id: 'save-as-document', action: 'saveAsDocument', labelKey: 'toolbar.saveAs', shortcut: { key: 's', shift: true } },
  { id: 'insert-image', action: 'insertImage', labelKey: 'toolbar.insertImage' },
  { id: 'export-html', action: 'exportHtml', labelKey: 'toolbar.exportHtml' },
  { id: 'export-diagnostics', action: 'exportDiagnostics', labelKey: 'toolbar.exportDiagnostics' },
  { id: 'check-updates', action: 'checkForUpdates', labelKey: 'toolbar.checkUpdates' },
  { id: 'undo', action: 'undo', labelKey: 'toolbar.undo', shortcut: { key: 'z' } },
  { id: 'redo', action: 'redo', labelKey: 'toolbar.redo', shortcut: { key: 'z', shift: true } },
];

export function electronAcceleratorForCommand(id: CommandId): string | undefined {
  const shortcut = COMMAND_DEFINITIONS.find((definition) => definition.id === id)?.shortcut;
  if (!shortcut) return undefined;
  return `CmdOrCtrl+${shortcut.shift ? 'Shift+' : ''}${shortcut.key.toUpperCase()}`;
}

export interface ShortcutInput {
  key: string;
  ctrlOrMeta: boolean;
  shift: boolean;
  isComposing?: boolean;
}

export function createCommandRegistry(actions: CommandActions) {
  const definitions = new Map(COMMAND_DEFINITIONS.map((definition) => [definition.id, definition]));

  return {
    definitions: COMMAND_DEFINITIONS,
    async execute(id: CommandId): Promise<void> {
      const definition = definitions.get(id);
      if (!definition) return;
      await actions[definition.action]();
    },
    commandForShortcut(input: ShortcutInput): CommandId | undefined {
      if (!input.ctrlOrMeta || input.isComposing || input.key.length !== 1) return undefined;
      const key = input.key.toLowerCase();
      return COMMAND_DEFINITIONS.find((definition) =>
        definition.shortcut?.key === key
        && (definition.shortcut.shift ?? false) === input.shift,
      )?.id;
    },
  };
}
