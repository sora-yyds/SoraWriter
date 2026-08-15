import { describe, expect, it } from 'vitest';
import { hasInlineMath } from './inline-math.js';
import { renderMarkdown } from './markdown.js';

const mathSamples = [
  'Energy is $E = mc^2$.',
  '$E=mc^2$',
  '$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$',
  'cost $5 and $10 total',
  'a $ x $ b',
  'a $$x$$ b',
  'the $a_i$ term',
  'gap $ x$ and $x $ here',
  'from $5 to $10 per $unit$',
  'money: $100 and $200.',
  '行内公式 $\\alpha + \\beta$ 混排中文。',
];

const plainSamples = [
  'price is $5.',
  'a \\$5 and \\$6 b',
  'code `$x$` only',
  'no dollars at all',
  'unbalanced $$ open only',
  'escaped \\$E = mc^2\\$ stays text',
];

describe('hasInlineMath', () => {
  it('agrees with the Markdown pipeline on inline math detection', async () => {
    for (const source of [...mathSamples, ...plainSamples]) {
      const { html } = await renderMarkdown(source);
      expect(hasInlineMath(source), source).toBe(html.includes('katex'));
    }
  });

  it('detects inline math the renderer accepts', () => {
    for (const source of mathSamples) expect(hasInlineMath(source), source).toBe(true);
  });

  it('leaves currency, escapes and code spans as plain text', () => {
    for (const source of plainSamples) expect(hasInlineMath(source), source).toBe(false);
  });
});
