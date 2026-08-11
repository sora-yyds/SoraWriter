import { describe, expect, it } from 'vitest';
import { nextEnabledOptionIndex, type SelectDropdownOption } from './SelectDropdown.js';

const options: readonly SelectDropdownOption<string>[] = [
  { value: 'first', label: 'First' },
  { value: 'disabled', label: 'Disabled', disabled: true },
  { value: 'last', label: 'Last' },
];

describe('SelectDropdown keyboard navigation', () => {
  it('wraps while skipping disabled options', () => {
    expect(nextEnabledOptionIndex(options, 0, 1)).toBe(2);
    expect(nextEnabledOptionIndex(options, 2, 1)).toBe(0);
    expect(nextEnabledOptionIndex(options, 2, -1)).toBe(0);
    expect(nextEnabledOptionIndex(options, 0, -1)).toBe(2);
  });

  it('returns no target when every option is disabled', () => {
    expect(nextEnabledOptionIndex([
      { value: 'one', label: 'One', disabled: true },
      { value: 'two', label: 'Two', disabled: true },
    ], -1, 1)).toBe(-1);
  });
});
