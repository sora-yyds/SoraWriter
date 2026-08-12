import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

const luminance = (hex: string): number => {
  const channels = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) =>
    channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
};

const contrastRatio = (foreground: string, background: string): number => {
  const foregroundLuminance = luminance(foreground);
  const backgroundLuminance = luminance(background);
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);
  return (lighter + 0.05) / (darker + 0.05);
};

const readVariable = (styles: string, selector: string, variable: string): string => {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const block = [...styles.matchAll(new RegExp(`${escapedSelector}\\s*\\{([^}]*)\\}`, 'g'))]
    .map((match) => match[1] ?? '')
    .find((candidate) => candidate.includes(`--${variable}`)) ?? '';
  return block.match(new RegExp(`--${variable}:\\s*(#[0-9a-fA-F]{6})`))?.[1] ?? '';
};

describe('theme contrast', () => {
  it('keeps muted text and active controls at WCAG AA contrast', async () => {
    const styles = await readFile(new URL('./styles.css', import.meta.url), 'utf8');
    const themes = [
      {
        selector: ':root',
        background: '#ffffff',
        foreground: '#ffffff',
        mutedBackground: '#ffffff',
        activeText: 'accent-contrast',
      },
      {
        selector: ":root[data-theme='light']",
        background: '#ffffff',
        foreground: '#ffffff',
        mutedBackground: '#ffffff',
        activeText: 'accent-contrast',
      },
      {
        selector: ":root[data-theme='dark']",
        background: '#20252b',
        foreground: '#20252b',
        mutedBackground: '#20252b',
        activeText: 'accent-contrast',
      },
    ];

    for (const theme of themes) {
      const muted = readVariable(styles, theme.selector, 'muted');
      const accent = readVariable(styles, theme.selector, 'accent');
      const activeText = readVariable(styles, theme.selector, theme.activeText);
      expect(muted).toMatch(/^#[0-9a-f]{6}$/i);
      expect(accent).toMatch(/^#[0-9a-f]{6}$/i);
      expect(activeText).toMatch(/^#[0-9a-f]{6}$/i);
      expect(contrastRatio(muted, theme.mutedBackground), theme.selector).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(accent, theme.background), theme.selector).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(activeText, accent), theme.selector).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('disables renderer network connections in the document CSP', async () => {
    const styles = await readFile(new URL('../../index.html', import.meta.url), 'utf8');
    expect(styles).toContain("connect-src 'none'");
    expect(styles).toMatch(/img-src[^;]*http:[^;]*https:/);
  });

  it('defines distinct accessible Markdown surfaces for light and dark themes', async () => {
    const styles = await readFile(new URL('./styles.css', import.meta.url), 'utf8');
    const themes = [':root', ":root[data-theme='dark']"];

    for (const selector of themes) {
      const codeBackground = readVariable(styles, selector, 'markdown-code-background');
      const codeForeground = readVariable(styles, selector, 'markdown-code-foreground');
      const inlineCodeBackground = readVariable(styles, selector, 'markdown-inline-code-background');
      const tableBorder = readVariable(styles, selector, 'markdown-table-border');
      expect(codeBackground, selector).toMatch(/^#[0-9a-f]{6}$/i);
      expect(codeForeground, selector).toMatch(/^#[0-9a-f]{6}$/i);
      expect(inlineCodeBackground, selector).toMatch(/^#[0-9a-f]{6}$/i);
      expect(tableBorder, selector).toMatch(/^#[0-9a-f]{6}$/i);
      expect(contrastRatio(codeForeground, codeBackground), selector).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(codeForeground, inlineCodeBackground), selector).toBeGreaterThanOrEqual(4.5);
    }

    expect(styles).toContain('.markdown-preview table');
    expect(styles).toContain('.markdown-table-scroll');
    expect(styles).not.toMatch(/\.markdown-preview table\s*\{[^}]*display:\s*block/s);
    expect(styles).toContain('.markdown-preview tbody tr:nth-child(even) td');
    expect(styles).toContain(".inline-editor-content blockquote[data-md-block='blockquote']");
    expect(styles).toContain('.markdown-preview .katex-display');
    expect(styles).toContain('.markdown-preview .mermaid-render');
  });
});
