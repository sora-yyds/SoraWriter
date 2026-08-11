import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';

export type SelectValue = string | number;

export interface SelectDropdownOption<Value extends SelectValue> {
  value: Value;
  label: ReactNode;
  textValue?: string;
  disabled?: boolean;
}

export interface SelectDropdownProps<Value extends SelectValue> {
  value: Value;
  options: readonly SelectDropdownOption<Value>[];
  onChange(value: Value): void;
  ariaLabel: string;
  id?: string;
  className?: string;
  disabled?: boolean;
  placement?: 'auto' | 'down' | 'up';
  size?: 'regular' | 'compact';
}

const optionText = <Value extends SelectValue>(option: SelectDropdownOption<Value>): string =>
  option.textValue ?? (typeof option.label === 'string' || typeof option.label === 'number'
    ? String(option.label)
    : String(option.value));

export function nextEnabledOptionIndex<Value extends SelectValue>(
  options: readonly SelectDropdownOption<Value>[],
  startIndex: number,
  direction: 1 | -1,
): number {
  if (options.length === 0) return -1;
  let index = startIndex >= 0 ? startIndex : direction === 1 ? -1 : 0;
  for (let step = 0; step < options.length; step += 1) {
    index = (index + direction + options.length) % options.length;
    if (!options[index]?.disabled) return index;
  }
  return -1;
}

const edgeEnabledOptionIndex = <Value extends SelectValue>(
  options: readonly SelectDropdownOption<Value>[],
  edge: 'first' | 'last',
): number => {
  const startIndex = edge === 'first' ? -1 : 0;
  return nextEnabledOptionIndex(options, startIndex, edge === 'first' ? 1 : -1);
};

export function SelectDropdown<Value extends SelectValue>({
  value,
  options,
  onChange,
  ariaLabel,
  id,
  className = '',
  disabled = false,
  placement = 'auto',
  size = 'regular',
}: SelectDropdownProps<Value>) {
  const generatedId = useId();
  const listboxId = `${generatedId}-listbox`;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});

  const selectedIndex = options.findIndex((option) => Object.is(option.value, value));
  const selectedOption = options[selectedIndex];

  const close = () => setOpen(false);

  const updateMenuPosition = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportMargin = 8;
    const menuGap = 4;
    const preferredHeight = 240;
    const downSpace = window.innerHeight - rect.bottom - viewportMargin - menuGap;
    const upSpace = rect.top - viewportMargin - menuGap;
    const openUp = placement === 'up' || (placement === 'auto' && downSpace < 160 && upSpace > downSpace);
    const availableHeight = Math.max(80, openUp ? upSpace : downSpace);
    const width = Math.max(rect.width, 136);
    const left = Math.max(viewportMargin, Math.min(rect.left, window.innerWidth - width - viewportMargin));
    setMenuStyle({
      left,
      width,
      maxHeight: Math.min(preferredHeight, availableHeight),
      ...(openUp
        ? { bottom: window.innerHeight - rect.top + menuGap, top: 'auto' }
        : { top: rect.bottom + menuGap, bottom: 'auto' }),
    });
  };

  const openWithActiveIndex = (nextIndex = selectedIndex) => {
    if (disabled) return;
    const fallbackIndex = edgeEnabledOptionIndex(options, 'first');
    setActiveIndex(nextIndex >= 0 && !options[nextIndex]?.disabled ? nextIndex : fallbackIndex);
    setOpen(true);
  };

  const selectIndex = (index: number) => {
    const option = options[index];
    if (!option || option.disabled) return;
    onChange(option.value);
    close();
    triggerRef.current?.focus();
  };

  const moveActive = (direction: 1 | -1) => {
    const startIndex = activeIndex >= 0 ? activeIndex : selectedIndex;
    const nextIndex = nextEnabledOptionIndex(options, startIndex, direction);
    if (nextIndex >= 0) setActiveIndex(nextIndex);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      if (!open) {
        const nextIndex = nextEnabledOptionIndex(options, selectedIndex, direction);
        openWithActiveIndex(nextIndex);
      } else {
        moveActive(direction);
      }
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const nextIndex = edgeEnabledOptionIndex(options, event.key === 'Home' ? 'first' : 'last');
      if (!open) openWithActiveIndex(nextIndex);
      else setActiveIndex(nextIndex);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) selectIndex(activeIndex);
      else openWithActiveIndex();
      return;
    }
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      close();
      triggerRef.current?.focus();
    }
    if (event.key === 'Tab') close();
  };

  useLayoutEffect(() => {
    if (!open) return undefined;
    updateMenuPosition();
    const update = () => updateMenuPosition();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, placement]);

  useEffect(() => {
    if (!open) return undefined;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
    const handleOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (rootRef.current?.contains(target) || listRef.current?.contains(target)) return;
      close();
    };
    const handleWindowBlur = () => close();
    document.addEventListener('pointerdown', handleOutsidePointer);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointer);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [activeIndex, open]);

  const listbox = open ? (
    <div
      ref={listRef}
      id={listboxId}
      className={`select-dropdown-menu select-dropdown-menu-${size}`}
      style={menuStyle}
      role="listbox"
      aria-label={ariaLabel}
    >
      <div className="select-dropdown-list">
        {options.map((option, index) => {
          const selected = Object.is(option.value, value);
          const active = index === activeIndex;
          return (
            <button
              key={String(option.value)}
              ref={(node) => { optionRefs.current[index] = node; }}
              id={`${listboxId}-option-${index}`}
              type="button"
              role="option"
              tabIndex={-1}
              className={`select-dropdown-option ${selected ? 'select-dropdown-option-selected' : ''} ${active ? 'select-dropdown-option-active' : ''}`}
              aria-selected={selected}
              aria-disabled={option.disabled || undefined}
              disabled={option.disabled}
              onPointerMove={() => { if (!option.disabled) setActiveIndex(index); }}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectIndex(index)}
            >
              <span className="select-dropdown-option-label">{option.label}</span>
              <span className="select-dropdown-option-check" aria-hidden="true">{selected ? '✓' : ''}</span>
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  return (
    <div ref={rootRef} className={`select-dropdown select-dropdown-${size} ${open ? 'select-dropdown-open' : ''} ${disabled ? 'select-dropdown-disabled' : ''} ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className="select-dropdown-trigger"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-expanded={open}
        aria-activedescendant={open && activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined}
        disabled={disabled}
        onClick={() => { if (open) close(); else openWithActiveIndex(); }}
        onKeyDown={handleKeyDown}
        onBlur={(event) => {
          const nextTarget = event.relatedTarget;
          if (nextTarget instanceof Node && (rootRef.current?.contains(nextTarget) || listRef.current?.contains(nextTarget))) return;
          close();
        }}
      >
        <span className="select-dropdown-value">{selectedOption?.label ?? String(value)}</span>
        <span className="select-dropdown-chevron" aria-hidden="true" />
      </button>
      <select
        className="select-dropdown-native"
        value={String(value)}
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        onChange={(event) => {
          const option = options.find((candidate) => String(candidate.value) === event.target.value);
          if (option && !option.disabled) onChange(option.value);
        }}
      >
        {options.map((option) => <option key={String(option.value)} value={String(option.value)} disabled={option.disabled}>{optionText(option)}</option>)}
      </select>
      {listbox ? createPortal(listbox, document.body) : null}
    </div>
  );
}
