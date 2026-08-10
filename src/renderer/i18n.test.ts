import { describe, expect, it } from 'vitest';
import { createTranslator } from './i18n.js';

describe('renderer localization', () => {
  it('provides Chinese-first strings and English fallback translations', () => {
    const chinese = createTranslator('zh-CN');
    const english = createTranslator('en-US');

    expect(chinese('welcome.title')).toBe('欢迎开始写作');
    expect(chinese('error.invalidUtf8')).toContain('UTF-8');
    expect(english('welcome.title')).toBe('Welcome to your writing space');
    expect(english('update.found', { version: '2.0.1', name: 'Stable' })).toContain('2.0.1');
  });
});
