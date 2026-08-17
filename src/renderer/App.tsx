import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import faviconUrl from '../../assets/favicon.png';
import { SourceEditor, type SourceEditorHandle } from './SourceEditor.js';
import { InlineEditor } from '../editor/InlineEditor.js';
import { MarkdownPreview } from './MarkdownPreview.js';
import { SelectDropdown } from './SelectDropdown.js';
import { useMarkdownPreview } from './useMarkdownPreview.js';
import { type EditorMode, useDocumentController } from './useDocumentController.js';
import { createCommandRegistry, type CommandId } from '../ui/commands.js';
import type { Locale, Translator } from './i18n.js';
import type { OutlineItem } from '../core/markdown.js';
import { previewToSourceScroll, sourceToPreviewScroll, type ScrollAnchor } from './scroll-sync.js';

const displayName = (filePath: string | undefined, fallback: string): string =>
  filePath?.split(/[\\/]/).at(-1) ?? fallback;

type MenuId = 'file' | 'edit' | 'help';

interface SettingsDraft {
  theme: 'system' | 'light' | 'dark';
  locale: Locale;
  defaultMode: EditorMode;
  autoSaveEnabled: boolean;
  extendedHtmlEnabled: boolean;
  checkUpdatesOnStartup: boolean;
  snapshotDebounceMs: number;
  snapshotMaxPerDocument: number;
  snapshotRetentionDays: number;
}

interface WindowTitleBarProps {
  documentName: string;
  statusLabel: string;
  isMaximized: boolean;
  t: Translator;
  onMinimize(): void;
  onToggleMaximize(): void;
  onClose(): void;
}

function WindowTitleBar({
  documentName,
  statusLabel,
  isMaximized,
  t,
  onMinimize,
  onToggleMaximize,
  onClose,
}: WindowTitleBarProps) {
  return (
    <div className="titlebar" onDoubleClick={onToggleMaximize}>
      <div className="titlebar-brand">
        <img src={faviconUrl} alt="" aria-hidden="true" />
        <div className="brand">
          <strong>SoraWriter</strong>
          <span className="titlebar-document" title={documentName}>{documentName}</span>
        </div>
        <span className="titlebar-status">{statusLabel}</span>
      </div>
      <div className="titlebar-controls" onDoubleClick={(event) => event.stopPropagation()}>
        <button type="button" className="titlebar-btn" onClick={onMinimize} aria-label={t('titlebar.minimize')} title={t('titlebar.minimize')}>
          <span aria-hidden="true" className="window-glyph window-glyph-minimize" />
        </button>
        <button type="button" className="titlebar-btn" onClick={onToggleMaximize} aria-label={isMaximized ? t('titlebar.restore') : t('titlebar.maximize')} title={isMaximized ? t('titlebar.restore') : t('titlebar.maximize')}>
          <span aria-hidden="true" className={`window-glyph ${isMaximized ? 'window-glyph-restore' : 'window-glyph-maximize'}`} />
        </button>
        <button type="button" className="titlebar-btn titlebar-btn-close" onClick={onClose} aria-label={t('titlebar.close')} title={t('titlebar.close')}>
          <span aria-hidden="true" className="window-glyph window-glyph-close" />
        </button>
      </div>
    </div>
  );
}

interface MenuBarProps {
  t: Translator;
  onCommand(command: CommandId | 'close-window'): void;
  onEditAction(action: 'cut' | 'copy' | 'paste' | 'selectAll'): void;
}

function MenuBar({ t, onCommand, onEditAction }: MenuBarProps) {
  const [openMenu, setOpenMenu] = useState<MenuId>();

  useEffect(() => {
    const closeMenu = () => setOpenMenu(undefined);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  const toggleMenu = (event: ReactMouseEvent, menu: MenuId) => {
    event.stopPropagation();
    setOpenMenu((current) => current === menu ? undefined : menu);
  };

  const run = (event: ReactMouseEvent, callback: () => void) => {
    event.stopPropagation();
    callback();
    setOpenMenu(undefined);
  };

  return (
    <nav className="menubar" aria-label="Application menu" onClick={(event) => event.stopPropagation()}>
      <div className={`menu-item ${openMenu === 'file' ? 'menu-item-open' : ''}`}>
        <button type="button" className="menu-trigger" onClick={(event) => toggleMenu(event, 'file')}>{t('menu.file')}</button>
        {openMenu === 'file' ? (
          <div className="menu-dropdown" role="menu">
            <button type="button" className="menu-dropdown-item" onClick={(event) => run(event, () => onCommand('new-document'))}>{t('toolbar.new')}<span className="shortcut">Ctrl+N</span></button>
            <button type="button" className="menu-dropdown-item" onClick={(event) => run(event, () => onCommand('open-document'))}>{t('toolbar.open')}<span className="shortcut">Ctrl+O</span></button>
            <button type="button" className="menu-dropdown-item" onClick={(event) => run(event, () => onCommand('save-document'))}>{t('toolbar.save')}<span className="shortcut">Ctrl+S</span></button>
            <button type="button" className="menu-dropdown-item" onClick={(event) => run(event, () => onCommand('save-as-document'))}>{t('toolbar.saveAs')}<span className="shortcut">Ctrl+Shift+S</span></button>
            <hr />
            <button type="button" className="menu-dropdown-item" onClick={(event) => run(event, () => onCommand('export-html'))}>{t('toolbar.exportHtml')}</button>
            <hr />
            <button type="button" className="menu-dropdown-item" onClick={(event) => run(event, () => onCommand('close-window'))}>{t('menu.quit')}</button>
          </div>
        ) : null}
      </div>
      <div className={`menu-item ${openMenu === 'edit' ? 'menu-item-open' : ''}`}>
        <button type="button" className="menu-trigger" onClick={(event) => toggleMenu(event, 'edit')}>{t('menu.edit')}</button>
        {openMenu === 'edit' ? (
          <div className="menu-dropdown" role="menu">
            <button type="button" className="menu-dropdown-item" onClick={(event) => run(event, () => onCommand('undo'))}>{t('toolbar.undo')}<span className="shortcut">Ctrl+Z</span></button>
            <button type="button" className="menu-dropdown-item" onClick={(event) => run(event, () => onCommand('redo'))}>{t('toolbar.redo')}<span className="shortcut">Ctrl+Y</span></button>
            <hr />
            <button type="button" className="menu-dropdown-item" onClick={(event) => run(event, () => onEditAction('cut'))}>{t('menu.cut')}<span className="shortcut">Ctrl+X</span></button>
            <button type="button" className="menu-dropdown-item" onClick={(event) => run(event, () => onEditAction('copy'))}>{t('menu.copy')}<span className="shortcut">Ctrl+C</span></button>
            <button type="button" className="menu-dropdown-item" onClick={(event) => run(event, () => onEditAction('paste'))}>{t('menu.paste')}<span className="shortcut">Ctrl+V</span></button>
            <button type="button" className="menu-dropdown-item" onClick={(event) => run(event, () => onEditAction('selectAll'))}>{t('menu.selectAll')}<span className="shortcut">Ctrl+A</span></button>
            <hr />
            <button type="button" className="menu-dropdown-item" onClick={(event) => run(event, () => onCommand('insert-image'))}>{t('toolbar.insertImage')}</button>
          </div>
        ) : null}
      </div>
      <div className={`menu-item ${openMenu === 'help' ? 'menu-item-open' : ''}`}>
        <button type="button" className="menu-trigger" onClick={(event) => toggleMenu(event, 'help')}>{t('menu.help')}</button>
        {openMenu === 'help' ? (
          <div className="menu-dropdown" role="menu">
            <button type="button" className="menu-dropdown-item" onClick={(event) => run(event, () => onCommand('check-updates'))}>{t('toolbar.checkUpdates')}</button>
            <button type="button" className="menu-dropdown-item" onClick={(event) => run(event, () => onCommand('export-diagnostics'))}>{t('toolbar.exportDiagnostics')}</button>
          </div>
        ) : null}
      </div>
    </nav>
  );
}

interface SettingsDialogProps {
  open: boolean;
  draft: SettingsDraft;
  t: Translator;
  modeLabels: Record<EditorMode, string>;
  saving: boolean;
  error?: string;
  onChange(patch: Partial<SettingsDraft>): void;
  onCancel(): void;
  onSave(): Promise<void>;
}

function SettingsDialog({ open, draft, t, modeLabels, saving, error, onChange, onCancel, onSave }: SettingsDialogProps) {
  if (!open) return null;
  return (
    <div className="settings-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <section className="settings-panel" role="dialog" aria-modal="true" aria-label={t('settings.title')}>
        <header className="settings-header">
          <div>
            <p className="eyebrow">SoraWriter</p>
            <h2>{t('settings.title')}</h2>
          </div>
          <button type="button" className="settings-close" onClick={onCancel} aria-label={t('settings.close')}>×</button>
        </header>
        <div className="settings-body">
          <section className="settings-section">
            <h3>{t('settings.appearance')}</h3>
            <div className="settings-row"><div><label htmlFor="settings-theme">{t('theme.label')}</label><p className="hint">{t('settings.themeHint')}</p></div><SelectDropdown<SettingsDraft['theme']> id="settings-theme" className="settings-select" ariaLabel={t('theme.label')} value={draft.theme} options={[{ value: 'system', label: t('theme.system') }, { value: 'light', label: t('theme.light') }, { value: 'dark', label: t('theme.dark') }]} onChange={(theme) => onChange({ theme })} /></div>
            <div className="settings-row"><div><label htmlFor="settings-locale">{t('locale.label')}</label><p className="hint">{t('settings.localeHint')}</p></div><SelectDropdown<Locale> id="settings-locale" className="settings-select" ariaLabel={t('locale.label')} value={draft.locale} options={[{ value: 'zh-CN', label: t('locale.zh') }, { value: 'en-US', label: t('locale.en') }]} onChange={(locale) => onChange({ locale })} /></div>
          </section>
          <section className="settings-section">
            <h3>{t('settings.editor')}</h3>
            <div className="settings-row"><div><label htmlFor="settings-mode">{t('settings.defaultMode')}</label><p className="hint">{t('settings.defaultModeHint')}</p></div><SelectDropdown<EditorMode> id="settings-mode" className="settings-select" ariaLabel={t('settings.defaultMode')} value={draft.defaultMode} options={[{ value: 'source', label: modeLabels.source }, { value: 'split', label: modeLabels.split }, { value: 'live', label: modeLabels.live }]} onChange={(defaultMode) => onChange({ defaultMode })} /></div>
            <div className="settings-row"><div><label htmlFor="settings-autosave">{t('settings.autoSave')}</label><p className="hint">{t('settings.autoSaveHint')}</p></div><button type="button" id="settings-autosave" className={`settings-toggle ${draft.autoSaveEnabled ? 'on' : ''}`} role="switch" aria-checked={draft.autoSaveEnabled} onClick={() => onChange({ autoSaveEnabled: !draft.autoSaveEnabled })}><span className="sr-only">{t('settings.autoSave')}</span></button></div>
          </section>
          <section className="settings-section">
            <h3>{t('settings.security')}</h3>
            <div className="settings-row"><div><label htmlFor="settings-extended-html">{t('settings.extendedHtml')}</label><p className="hint">{t('settings.extendedHtmlHint')}</p></div><button type="button" id="settings-extended-html" className={`settings-toggle ${draft.extendedHtmlEnabled ? 'on' : ''}`} role="switch" aria-checked={draft.extendedHtmlEnabled} onClick={() => onChange({ extendedHtmlEnabled: !draft.extendedHtmlEnabled })}><span className="sr-only">{t('settings.extendedHtml')}</span></button></div>
          </section>
          <section className="settings-section">
            <h3>{t('settings.updates')}</h3>
            <div className="settings-row"><div><label htmlFor="settings-check-updates">{t('settings.checkUpdatesOnStartup')}</label><p className="hint">{t('settings.checkUpdatesOnStartupHint')}</p></div><button type="button" id="settings-check-updates" className={`settings-toggle ${draft.checkUpdatesOnStartup ? 'on' : ''}`} role="switch" aria-checked={draft.checkUpdatesOnStartup} onClick={() => onChange({ checkUpdatesOnStartup: !draft.checkUpdatesOnStartup })}><span className="sr-only">{t('settings.checkUpdatesOnStartup')}</span></button></div>
          </section>
          <section className="settings-section">
            <h3>{t('settings.recovery')}</h3>
            <div className="settings-row"><div><label htmlFor="settings-debounce">{t('settings.snapshotDebounce')}</label><p className="hint">{t('settings.snapshotDebounceHint')}</p></div><SelectDropdown<number> id="settings-debounce" className="settings-select" ariaLabel={t('settings.snapshotDebounce')} value={draft.snapshotDebounceMs} options={[{ value: 1000, label: t('snapshot.oneSecond') }, { value: 1500, label: t('snapshot.oneAndHalfSeconds') }, { value: 3000, label: t('snapshot.threeSeconds') }]} onChange={(snapshotDebounceMs) => onChange({ snapshotDebounceMs })} /></div>
            <div className="settings-row"><div><label htmlFor="settings-max">{t('settings.snapshotMax')}</label><p className="hint">{t('settings.snapshotMaxHint')}</p></div><input id="settings-max" type="number" min={1} max={50} value={draft.snapshotMaxPerDocument} onChange={(event) => onChange({ snapshotMaxPerDocument: Math.max(1, Math.min(50, Number(event.target.value) || 1)) })} /></div>
            <div className="settings-row"><div><label htmlFor="settings-retention">{t('settings.snapshotRetention')}</label><p className="hint">{t('settings.snapshotRetentionHint')}</p></div><SelectDropdown<number> id="settings-retention" className="settings-select" ariaLabel={t('settings.snapshotRetention')} value={draft.snapshotRetentionDays} options={[{ value: 1, label: t('snapshot.oneDay') }, { value: 7, label: t('snapshot.sevenDays') }, { value: 30, label: t('snapshot.thirtyDays') }]} onChange={(snapshotRetentionDays) => onChange({ snapshotRetentionDays })} /></div>
          </section>
        </div>
        {error ? <p className="settings-error" role="alert">{error}</p> : null}
        <footer className="settings-footer"><button type="button" className="btn-cancel" disabled={saving} onClick={onCancel}>{t('settings.cancel')}</button><button type="button" className="btn-save" disabled={saving} aria-busy={saving} onClick={() => void onSave()}>{saving ? t('settings.saving') : t('settings.save')}</button></footer>
      </section>
    </div>
  );
}

export function App() {
  const [appInfo, setAppInfo] = useState<{ name: string; version: string }>();
  const [recoveryPreviewId, setRecoveryPreviewId] = useState<string>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsDraft, setSettingsDraft] = useState<SettingsDraft>();
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState<string>();
  const [isMaximized, setIsMaximized] = useState(false);
  const controller = useDocumentController();
  const controllerRef = useRef(controller);
  const editorPaneRef = useRef<HTMLElement>(null);
  const previewPaneRef = useRef<HTMLElement>(null);
  const sourceEditorRef = useRef<SourceEditorHandle>(null);
  controllerRef.current = controller;
  const { document, undoDepth, redoDepth } = controller.snapshot;
  const t = controller.t;
  const isImageFile = (file: File): boolean => file.type.startsWith('image/')
    || /\.(?:gif|jpe?g|png|svg|webp)$/i.test(file.name);
  const commands = useMemo(() => createCommandRegistry({
    newDocument: () => controllerRef.current.newDocument(),
    openDocument: () => controllerRef.current.openDocument(),
    saveDocument: () => controllerRef.current.saveDocument(),
    saveAsDocument: () => controllerRef.current.saveAsDocument(),
    insertImage: () => controllerRef.current.insertImage(),
    exportHtml: () => controllerRef.current.exportHtml(),
    exportDiagnostics: () => controllerRef.current.exportDiagnostics(),
    checkForUpdates: () => controllerRef.current.checkForUpdates(),
    undo: () => controllerRef.current.undo(),
    redo: () => controllerRef.current.redo(),
  }), []);
  const modeLabels: Record<EditorMode, string> = {
    source: t('mode.source'),
    split: t('mode.split'),
    live: t('mode.live'),
  };
  const statusLabels = {
    new: t('status.new'),
    dirty: t('status.dirty'),
    saving: t('status.saving'),
    clean: t('status.clean'),
    'save-failed': t('status.saveFailed'),
    'external-conflict': t('status.externalConflict'),
    'recovery-available': t('status.recoveryAvailable'),
    'read-only': t('status.readOnly'),
  } as const;

  const openSettings = () => {
    setSettingsError(undefined);
    setSettingsDraft({
      theme: controller.theme,
      locale: controller.locale,
      defaultMode: controller.mode,
      autoSaveEnabled: controller.autoSaveEnabled,
      extendedHtmlEnabled: controller.extendedHtmlEnabled,
      checkUpdatesOnStartup: controller.checkUpdatesOnStartup,
      snapshotDebounceMs: controller.snapshotDebounceMs,
      snapshotMaxPerDocument: controller.snapshotMaxPerDocument,
      snapshotRetentionDays: controller.snapshotRetentionDays,
    });
    setSettingsOpen(true);
  };

  const saveSettings = async () => {
    const draft = settingsDraft;
    if (!draft) return;
    setSettingsSaving(true);
    setSettingsError(undefined);
    try {
      await controller.updateSettings({
        theme: draft.theme,
        locale: draft.locale,
        defaultMode: draft.defaultMode,
        autoSaveEnabled: draft.autoSaveEnabled,
        extendedHtmlEnabled: draft.extendedHtmlEnabled,
        checkUpdatesOnStartup: draft.checkUpdatesOnStartup,
        snapshotDebounceMs: draft.snapshotDebounceMs,
        snapshotMaxPerDocument: draft.snapshotMaxPerDocument,
        snapshotRetentionDays: draft.snapshotRetentionDays,
      });
      setSettingsOpen(false);
    } catch {
      setSettingsError(t('settings.saveError'));
    } finally {
      setSettingsSaving(false);
    }
  };

  const focusSearch = () => {
    if (controller.mode !== 'source') controller.setMode('source');
    window.setTimeout(() => {
      const source = globalThis.document.querySelector('.cm-content');
      if (!(source instanceof HTMLElement)) return;
      source.focus();
      source.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'f',
        code: 'KeyF',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }));
    }, 0);
  };

  const executeEditAction = (action: 'cut' | 'copy' | 'paste' | 'selectAll') => {
    globalThis.document.execCommand(action);
  };
  const {
    result: previewResult,
    pending: previewPending,
    error: previewError,
    deferred: previewDeferred,
    needsRefresh: previewNeedsRefresh,
    refresh: refreshPreview,
  } = useMarkdownPreview(document.sourceText, {
    extendedHtmlEnabled: controller.extendedHtmlEnabled,
    identityKey: document.identity.documentId,
  });
  const previewResultRef = useRef(previewResult);
  previewResultRef.current = previewResult;

  const navigateToOutlineItem = (item: OutlineItem) => {
    const previewPane = previewPaneRef.current;
    const target = controller.mode === 'live'
      ? previewPane?.querySelector<HTMLElement>(`[data-md-block="heading"][data-md-start-offset="${item.startOffset}"]`)
      : globalThis.document.getElementById(`user-content-${item.id}`);
    if (!previewPane || !target || !previewPane.contains(target)) {
      controller.editSourceRange(item.startOffset, item.endOffset);
      return;
    }
    const targetTop = previewPane.scrollTop
      + target.getBoundingClientRect().top
      - previewPane.getBoundingClientRect().top
      - 16;
    const maximum = Math.max(0, previewPane.scrollHeight - previewPane.clientHeight);
    previewPane.scrollTo({ top: Math.max(0, Math.min(maximum, targetTop)), behavior: 'smooth' });
  };

  const welcomePage = document.status === 'new' && document.sourceText.length === 0 ? (
    <div className="welcome-page">
      <p className="eyebrow">{t('welcome.eyebrow')}</p>
      <h1>{t('welcome.title')}</h1>
      <p>{t('welcome.description')}</p>
      <div className="welcome-actions">
        <button type="button" onClick={() => void controller.openDocument()}>{t('welcome.open')}</button>
        <button type="button" onClick={controller.newDocument}>{t('welcome.new')}</button>
      </div>
      {controller.recentFiles.length ? (
        <div className="welcome-recent">
          <h2>{t('welcome.recent')}</h2>
          {controller.recentFiles.slice(0, 8).map((recent) => (
            <button key={recent.filePath} type="button" onClick={() => void controller.openRecentDocumentPath(recent.filePath)}>
              {recent.filePath.split(/[\\/]/).at(-1)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  ) : null;

  useEffect(() => {
    void window.sora.getAppInfo().then(setAppInfo);
  }, []);

  useEffect(() => window.sora.onWindowStateChange(setIsMaximized), []);

  useEffect(() => {
    if (controller.mode !== 'split') return undefined;
    let cleanup: (() => void) | undefined;
    const timer = window.setTimeout(() => {
      const sourceScroller = sourceEditorRef.current?.getScroller()
        ?? editorPaneRef.current?.querySelector<HTMLElement>('.cm-scroller');
      const previewScroller = previewPaneRef.current;
      if (!sourceScroller || !previewScroller) return;
      let activeDriver: 'source' | 'preview' | undefined;
      let unlockFrame = 0;
      const unlockAfterFrame = (driver: 'source' | 'preview') => {
        window.cancelAnimationFrame(unlockFrame);
        unlockFrame = window.requestAnimationFrame(() => {
          if (activeDriver === driver) activeDriver = undefined;
        });
      };
      const createAnchors = (): ScrollAnchor[] => {
        const result = previewResultRef.current;
        const sourceEditor = sourceEditorRef.current;
        const previewRoot = previewScroller.querySelector<HTMLElement>('.markdown-preview');
        const firstPreviewBlock = previewRoot?.firstElementChild;
        if (!result || !sourceEditor || !(firstPreviewBlock instanceof HTMLElement)) return [];
        const firstSourceTop = sourceEditor.getScrollTopForOffset(result.contentStartOffset);
        if (firstSourceTop === undefined) return [];
        const previewBounds = previewScroller.getBoundingClientRect();
        const firstPreviewTop = previewScroller.scrollTop
          + firstPreviewBlock.getBoundingClientRect().top
          - previewBounds.top;
        const anchors: ScrollAnchor[] = [{ sourceTop: firstSourceTop, previewTop: 0 }];
        for (const item of result.outline) {
          const sourceTop = sourceEditor.getScrollTopForOffset(item.startOffset);
          const target = globalThis.document.getElementById(`user-content-${item.id}`);
          if (sourceTop === undefined || !(target instanceof HTMLElement) || !previewScroller.contains(target)) continue;
          const targetTop = previewScroller.scrollTop + target.getBoundingClientRect().top - previewBounds.top;
          anchors.push({ sourceTop, previewTop: Math.max(0, targetTop - firstPreviewTop) });
        }
        return anchors;
      };
      const synchronize = (driver: HTMLElement, follower: HTMLElement, driverName: 'source' | 'preview') => {
        if (activeDriver && activeDriver !== driverName) return;
        activeDriver = driverName;
        const sourceRange = Math.max(0, sourceScroller.scrollHeight - sourceScroller.clientHeight);
        const previewRange = Math.max(0, previewScroller.scrollHeight - previewScroller.clientHeight);
        const anchors = createAnchors();
        follower.scrollTop = driverName === 'source'
          ? sourceToPreviewScroll(driver.scrollTop, sourceRange, previewRange, anchors)
          : previewToSourceScroll(driver.scrollTop, sourceRange, previewRange, anchors);
        unlockAfterFrame(driverName);
      };
      const onSourceScroll = () => synchronize(sourceScroller, previewScroller, 'source');
      const onPreviewScroll = () => synchronize(previewScroller, sourceScroller, 'preview');
      sourceScroller.addEventListener('scroll', onSourceScroll, { passive: true });
      previewScroller.addEventListener('scroll', onPreviewScroll, { passive: true });
      cleanup = () => {
        window.cancelAnimationFrame(unlockFrame);
        sourceScroller.removeEventListener('scroll', onSourceScroll);
        previewScroller.removeEventListener('scroll', onPreviewScroll);
      };
    }, 0);
    return () => {
      window.clearTimeout(timer);
      cleanup?.();
    };
  }, [controller.mode, document.identity.documentId]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      const commandId = commands.commandForShortcut({
        key: event.key,
        ctrlOrMeta: event.ctrlKey || event.metaKey,
        shift: event.shiftKey,
        isComposing: event.isComposing,
      });
      if (!commandId) return;
      event.preventDefault();
      void commands.execute(commandId);
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [commands]);

  useEffect(() => window.sora.onCommand((commandId) => {
    void commands.execute(commandId);
  }), [commands]);

  useEffect(() => {
    const handleError = (event: ErrorEvent) => {
      void window.sora.logDiagnostic('error', event.message);
    };
    const handleRejection = (event: PromiseRejectionEvent) => {
      void window.sora.logDiagnostic('error', 'Unhandled promise rejection.', {
        reason: String(event.reason),
      });
    };
    window.addEventListener('error', handleError);
    window.addEventListener('unhandledrejection', handleRejection);
    return () => {
      window.removeEventListener('error', handleError);
      window.removeEventListener('unhandledrejection', handleRejection);
    };
  }, []);

  return (
    <div
      className="app-shell"
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(event) => {
        event.preventDefault();
        const file = event.dataTransfer.files[0];
        if (!file) return;
        if (isImageFile(file)) void controller.insertImageFile(file);
        else void controller.openDroppedFile(file);
      }}
      onPasteCapture={(event) => {
        const item = [...event.clipboardData.items].find((candidate) => candidate.kind === 'file' && candidate.type.startsWith('image/'));
        const file = item?.getAsFile() ?? [...event.clipboardData.files].find(isImageFile);
        if (!file) {
          if ([...event.clipboardData.types].some((type) => type.startsWith('text/'))) return;
          event.preventDefault();
          void controller.insertClipboardImage();
          return;
        }
        event.preventDefault();
        void controller.insertImageFile(file);
      }}
    >
      <WindowTitleBar
        documentName={displayName(document.identity.filePath, t('document.untitled'))}
        statusLabel={statusLabels[document.status]}
        isMaximized={isMaximized}
        t={t}
        onMinimize={() => void window.sora.minimizeWindow()}
        onToggleMaximize={() => void window.sora.toggleMaximizeWindow().then(setIsMaximized)}
        onClose={() => void window.sora.closeWindow()}
      />

      <MenuBar
        t={t}
        onCommand={(command) => {
          if (command === 'close-window') void window.sora.closeWindow();
          else void commands.execute(command);
        }}
        onEditAction={executeEditAction}
      />

      <header className="toolbar-bar topbar">
        <nav className="toolbar" aria-label={t('toolbar.aria')}>
          <div className="toolbar-group">
            <button type="button" className="toolbar-button" onClick={() => void commands.execute('new-document')} title={`${t('toolbar.new')} · Ctrl+N`}>{t('toolbar.new')}</button>
            <button type="button" className="toolbar-button" onClick={() => void commands.execute('open-document')} title={`${t('toolbar.open')} · Ctrl+O`}>{t('toolbar.open')}</button>
            <button type="button" className="toolbar-button toolbar-button-primary" onClick={() => void commands.execute('save-document')} title={`${t('toolbar.save')} · Ctrl+S`}>{t('toolbar.save')}</button>
            <button type="button" className="toolbar-button" onClick={() => void commands.execute('save-as-document')} title={`${t('toolbar.saveAs')} · Ctrl+Shift+S`}>{t('toolbar.saveAs')}</button>
          </div>
          <span className="toolbar-divider" />
          <div className="toolbar-group">
            <button type="button" className="toolbar-button" onClick={() => void commands.execute('insert-image')} title={t('toolbar.insertImage')}>{t('toolbar.insertImage')}</button>
            <button type="button" className="toolbar-button" onClick={() => void commands.execute('export-html')} title={t('toolbar.exportHtml')}>{t('toolbar.exportHtml')}</button>
          </div>
          <span className="toolbar-divider" />
          <div className="toolbar-group">
            <button type="button" className="toolbar-button icon-button" disabled={undoDepth === 0} onClick={() => void commands.execute('undo')} title={t('toolbar.undo')} aria-label={t('toolbar.undo')}>↶</button>
            <button type="button" className="toolbar-button icon-button" disabled={redoDepth === 0} onClick={() => void commands.execute('redo')} title={t('toolbar.redo')} aria-label={t('toolbar.redo')}>↷</button>
            <button type="button" className="toolbar-button" onClick={focusSearch} title={`${t('toolbar.find')} · Ctrl+F`}>{t('toolbar.find')}</button>
          </div>
          <span className="toolbar-divider" />
          <button type="button" className="toolbar-button icon-button settings-button" onClick={openSettings} title={t('toolbar.settings')} aria-label={t('toolbar.settings')}>⚙</button>
          <span className="toolbar-spacer" />
          <div className="mode-switch" role="group" aria-label={t('mode.aria')}>
            {(Object.keys(modeLabels) as EditorMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                className={`mode-button mode-btn ${controller.mode === mode ? 'mode-button-active active' : ''}`}
                onClick={() => controller.setMode(mode)}
              >
                {modeLabels[mode]}
              </button>
            ))}
          </div>
        </nav>
      </header>

      <SettingsDialog
        open={settingsOpen && !!settingsDraft}
        draft={settingsDraft ?? {
          theme: controller.theme,
          locale: controller.locale,
          defaultMode: controller.mode,
          autoSaveEnabled: controller.autoSaveEnabled,
          extendedHtmlEnabled: controller.extendedHtmlEnabled,
          checkUpdatesOnStartup: controller.checkUpdatesOnStartup,
          snapshotDebounceMs: controller.snapshotDebounceMs,
          snapshotMaxPerDocument: controller.snapshotMaxPerDocument,
          snapshotRetentionDays: controller.snapshotRetentionDays,
        }}
        t={t}
        modeLabels={modeLabels}
        saving={settingsSaving}
        error={settingsError}
        onChange={(patch) => setSettingsDraft((current) => current ? { ...current, ...patch } : current)}
        onCancel={() => { if (!settingsSaving) { setSettingsError(undefined); setSettingsOpen(false); } }}
        onSave={saveSettings}
      />

      {controller.operationError ? (
        <div className="error-banner" role="alert">
          <span>{controller.operationError}</span>
          <button type="button" onClick={controller.clearOperationError}>{t('update.close')}</button>
        </div>
      ) : null}

      {controller.recoverySnapshots.length ? (
        <section className="recovery-panel" aria-label={t('recovery.title')}>
          <div className="recovery-panel-heading">
            <strong>{t('recovery.title')}</strong>
            <span>{t('recovery.found', { time: new Date(controller.recoverySnapshots[0]!.updatedAt).toLocaleString(controller.locale) })}</span>
          </div>
          <div className="recovery-list">
            {controller.recoverySnapshots.map((recovery) => {
              const name = recovery.filePath?.split(/[\\/]/).at(-1) ?? recovery.documentId;
              const isPreviewing = recoveryPreviewId === recovery.recoveryId;
              return (
                <article className="recovery-item" key={recovery.recoveryId}>
                  <div className="recovery-item-meta">
                    <strong>{t('recovery.document', { name })}</strong>
                    <span>{t('recovery.updated', { time: new Date(recovery.updatedAt).toLocaleString(controller.locale) })}</span>
                  </div>
                  <div className="recovery-item-actions">
                    <button
                      type="button"
                      data-recovery-action="preview"
                      onClick={() => setRecoveryPreviewId(isPreviewing ? undefined : recovery.recoveryId)}
                    >
                      {isPreviewing ? t('recovery.closePreview') : t('recovery.preview')}
                    </button>
                    <button
                      type="button"
                      data-recovery-action="restore"
                      onClick={() => {
                        setRecoveryPreviewId(undefined);
                        controller.restoreRecovery(recovery);
                      }}
                    >
                      {t('recovery.restore')}
                    </button>
                    <button
                      type="button"
                      data-recovery-action="discard"
                      onClick={() => {
                        setRecoveryPreviewId(undefined);
                        void controller.deleteRecovery(recovery.recoveryId);
                      }}
                    >
                      {t('recovery.discard')}
                    </button>
                  </div>
                  {isPreviewing ? (
                    <pre className="recovery-preview" aria-label={t('recovery.preview')}>{recovery.sourceText}</pre>
                  ) : null}
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {document.status === 'external-conflict' ? (
        <div className="conflict-banner" role="alert">
          <span>
            {controller.externalConflict?.deleted
              ? t('conflict.deleted')
              : t('conflict.modified')}
          </span>
          <button type="button" disabled={controller.externalConflict?.deleted} onClick={() => void controller.reloadExternal()}>{t('conflict.reload')}</button>
          <button type="button" onClick={() => void controller.saveAsDocument()}>{t('conflict.saveAs')}</button>
          {!controller.externalConflict?.deleted ? (
            <button type="button" onClick={() => controller.setShowConflictDiff(!controller.showConflictDiff)}>
              {controller.showConflictDiff ? t('conflict.hideDiff') : t('conflict.showDiff')}
            </button>
          ) : null}
        </div>
      ) : null}

      {controller.showConflictDiff ? (
        <section className="conflict-diff" aria-label={t('conflict.showDiff')}>
          <div>
            <h2>{t('conflict.current')}</h2>
            <pre>{document.sourceText}</pre>
          </div>
          <div>
            <h2>{t('conflict.external')}</h2>
            <pre>{controller.externalConflict?.sourceText ?? t('conflict.unavailable')}</pre>
          </div>
        </section>
      ) : null}

      {controller.updateInfo ? (
        <div className="update-banner" role="status">
          <span>{t('update.found', { version: controller.updateInfo.version, name: controller.updateInfo.name })}</span>
          {controller.updateInfo.installer ? (
            <button type="button" onClick={() => void controller.installUpdate()}>{t('update.install')}</button>
          ) : null}
          <button type="button" onClick={() => void window.sora.openExternal(controller.updateInfo!.releaseUrl)}>
            {controller.updateInfo.installer ? t('update.details') : t('update.open')}
          </button>
          <button type="button" onClick={controller.clearUpdateInfo}>{t('update.close')}</button>
        </div>
      ) : null}

      <main className={`workspace workspace-${controller.mode}`}>
        <aside className="outline-pane" aria-label={t('outline.aria')}>
          <div className="outline-heading">{t('outline.title')}</div>
          {previewResult?.outline.length ? (
            <ol>
              {previewResult.outline.map((item) => (
                <li key={item.id} style={{ paddingLeft: `${Math.max(0, item.depth - 1) * 10}px` }}>
                  <button
                    type="button"
                    onClick={() => navigateToOutlineItem(item)}
                  >
                    {item.text || t('outline.untitled')}
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <>
              <p className="outline-empty">{t('outline.empty')}</p>
              {document.status === 'new' && controller.recentFiles.length ? (
                <div className="recent-list">
                  <div className="outline-heading">{t('outline.recent')}</div>
                  {controller.recentFiles.slice(0, 8).map((recent) => (
                    <button
                      type="button"
                      key={recent.filePath}
                      title={recent.filePath}
                      onClick={() => void controller.openRecentDocumentPath(recent.filePath)}
                    >
                      {recent.filePath.split(/[\\/]/).at(-1)}
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          )}
        </aside>
        {controller.mode !== 'live' ? (
          <section ref={editorPaneRef} className="editor-pane" aria-label={t('source.aria')}>
            <SourceEditor
              ref={sourceEditorRef}
              value={document.sourceText}
              onChange={controller.applySourceText}
              selection={controller.sourceSelection}
              restoreScrollTop={controller.restoreScrollTop}
              onViewStateChange={controller.updateSourceViewState}
            />
          </section>
        ) : null}

        {controller.mode !== 'source' ? (
          <section ref={previewPaneRef} className="preview-pane" aria-label={controller.mode === 'live' ? t('inline.aria') : t('preview.aria')}>
            {controller.mode === 'live' ? (
              <InlineEditor
                sourceText={document.sourceText}
                onSourceTextChange={controller.applySourceText}
                locale={controller.locale}
                documentPath={document.identity.filePath}
                documentId={document.identity.documentId}
                extendedHtmlEnabled={controller.extendedHtmlEnabled}
              />
            ) : welcomePage ? (
              welcomePage
            ) : (
              <MarkdownPreview
                result={previewResult}
                pending={previewPending}
                documentPath={document.identity.filePath}
                documentId={document.identity.documentId}
                extendedHtmlEnabled={controller.extendedHtmlEnabled}
                t={t}
                locale={controller.locale}
                error={previewError}
                deferred={previewDeferred}
                needsRefresh={previewNeedsRefresh}
                onRefresh={refreshPreview}
                onToggleTaskItem={controller.toggleTaskItem}
              />
            )}
          </section>
        ) : null}
      </main>

      <footer className="statusbar">
        <div className="statusbar-left">
          <span className="statusbar-status">{statusLabels[document.status]}</span>
          <span>{document.lineEnding.toUpperCase()} · UTF-8{document.hasUtf8Bom ? ' BOM' : ''}</span>
          <label className="autosave-control status-item">
            <input
              type="checkbox"
              checked={controller.autoSaveEnabled}
              onChange={(event) => void controller.setAutoSaveEnabled(event.target.checked)}
            />
            {t('autosave.label')}
          </label>
        </div>
        <div className="statusbar-right">
          <label className="theme-control status-item">
            {t('theme.label')}
            <SelectDropdown<SettingsDraft['theme']>
              size="compact"
              placement="up"
              ariaLabel={t('theme.label')}
              value={controller.theme}
              options={[{ value: 'system', label: t('theme.system') }, { value: 'light', label: t('theme.light') }, { value: 'dark', label: t('theme.dark') }]}
              onChange={(theme) => void controller.setTheme(theme)}
            />
          </label>
          <label className="locale-control status-item">
            {t('locale.label')}
            <SelectDropdown<Locale>
              size="compact"
              placement="up"
              ariaLabel={t('locale.label')}
              value={controller.locale}
              options={[{ value: 'zh-CN', label: t('locale.zh') }, { value: 'en-US', label: t('locale.en') }]}
              onChange={(locale) => void controller.setLocale(locale)}
            />
          </label>
          <label className="snapshot-control status-item">
            {t('snapshot.label')}
            <SelectDropdown<number>
              size="compact"
              placement="up"
              ariaLabel={t('snapshot.label')}
              value={controller.snapshotDebounceMs}
              options={[{ value: 1000, label: t('snapshot.oneSecond') }, { value: 1500, label: t('snapshot.oneAndHalfSeconds') }, { value: 3000, label: t('snapshot.threeSeconds') }]}
              onChange={(snapshotDebounceMs) => void controller.updateSnapshotPolicy({ snapshotDebounceMs })}
            />
          </label>
          <button type="button" className="status-settings-button" onClick={openSettings}>{t('toolbar.settings')}</button>
          <span>{appInfo ? `${appInfo.name} ${appInfo.version}` : t('app.loading')}</span>
        </div>
      </footer>
    </div>
  );
}
