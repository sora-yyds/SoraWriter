import { describe, expect, it } from 'vitest';
import { renderMarkdown, updateTaskItemMarker } from './markdown.js';

describe('Markdown pipeline', () => {
  it('renders GFM and creates unique outline ids for duplicate headings', async () => {
    const result = await renderMarkdown('# Same\n\n# Same\n\n| A | B |\n| - | - |\n| 1 | 2 |');

    expect(result.html).toContain('<div class="markdown-table-scroll"><table>');
    expect(result.outline).toHaveLength(2);
    expect(result.outline[0]?.text).toBe('Same');
    expect(result.outline[0]?.id).not.toBe(result.outline[1]?.id);
    expect(result.html).toContain(`id="user-content-${result.outline[0]?.id}"`);
  });

  it('records the first rendered source offset after YAML Front Matter', async () => {
    const source = '---\ntitle: Test\ntags:\n  - markdown\n---\n\n# Visible';
    const result = await renderMarkdown(source);

    expect(result.contentStartOffset).toBe(source.indexOf('# Visible'));
    expect(result.html).not.toContain('title: Test');
  });

  it('maps GFM task checkboxes to exact lossless source markers', async () => {
    const source = '- [ ] first\r\n  - [X] nested\r\n- ordinary [x] text';
    const result = await renderMarkdown(source);

    expect(result.taskItems).toHaveLength(2);
    expect(source[result.taskItems[0]!.markerOffset]).toBe(' ');
    expect(source[result.taskItems[1]!.markerOffset]).toBe('X');
    expect(updateTaskItemMarker(source, result.taskItems[0]!, true)).toBe('- [x] first\r\n  - [X] nested\r\n- ordinary [x] text');
    expect(updateTaskItemMarker(source, result.taskItems[1]!, false)).toBe('- [ ] first\r\n  - [ ] nested\r\n- ordinary [x] text');
  });

  it('rejects a stale task marker instead of editing a different source character', async () => {
    const source = '- [ ] task';
    const task = (await renderMarkdown(source)).taskItems[0]!;

    expect(updateTaskItemMarker(`prefix\n${source}`, task, true)).toBeUndefined();
  });

  it('keeps a heading identity when only its text length changes', async () => {
    const before = await renderMarkdown('# Stable heading\n\nBody');
    const after = await renderMarkdown('# Renamed heading with more text\n\nBody');

    expect(after.outline[0]?.id).toBe(before.outline[0]?.id);
    expect(after.outline[0]?.startOffset).toBe(before.outline[0]?.startOffset);
    expect(after.outline[0]?.endOffset).not.toBe(before.outline[0]?.endOffset);
  });

  it('renders allowlisted raw HTML by default without a preview warning', async () => {
    const result = await renderMarkdown('<details open onclick="alert(1)"><summary>Safe</summary><p>Body</p></details><script>alert(2)</script>');

    expect(result.html).toContain('<details open>');
    expect(result.html).toContain('<summary>Safe</summary>');
    expect(result.html).toContain('<p>Body</p>');
    expect(result.html).not.toContain('onerror');
    expect(result.html).not.toContain('onclick');
    expect(result.html).not.toContain('<script>');
  });

  it('keeps extended controls only when the application setting is enabled', async () => {
    const source = '<label>Name <input type="text" placeholder="Type here"></label><select><option selected>One</option></select><textarea rows="2">Text</textarea><button type="button">Run</button><progress value="2" max="5"></progress>';
    const safe = await renderMarkdown(source);
    const extended = await renderMarkdown(source, {
      extendedHtmlEnabled: true,
    });

    expect(safe.html).not.toContain('<button');
    expect(safe.html).not.toContain('type="text"');
    expect(safe.html).not.toContain('<select');
    expect(extended.html).toContain('<label>Name <input type="text" placeholder="Type here"></label>');
    expect(extended.html).toContain('<select><option selected>One</option></select>');
    expect(extended.html).toContain('<textarea rows="2">Text</textarea>');
    expect(extended.html).toContain('<button type="button">Run</button>');
    expect(extended.html).toContain('<progress value="2" max="5"></progress>');
  });

  it('removes executable and embedded HTML in both safety modes', async () => {
    const source = '<details open onclick="alert(1)"><summary>More</summary><p>Safe body</p></details><script>alert(2)</script><a href="javascript:alert(3)">bad</a><iframe srcdoc="<script>alert(4)</script>"></iframe><form action="https://attacker.invalid"><button formaction="https://attacker.invalid">Send</button></form><object data="https://attacker.invalid"></object>';
    const results = await Promise.all([
      renderMarkdown(source),
      renderMarkdown(source, { extendedHtmlEnabled: true }),
    ]);

    for (const result of results) {
      expect(result.html).toContain('<details open>');
      expect(result.html).toContain('<summary>More</summary>');
      expect(result.html).not.toContain('onclick');
      expect(result.html).not.toContain('<script');
      expect(result.html).not.toContain('javascript:');
      expect(result.html).not.toContain('<iframe');
      expect(result.html).not.toContain('<form');
      expect(result.html).not.toContain('formaction');
      expect(result.html).not.toContain('<object');
      expect(result.html).not.toContain('attacker.invalid');
    }
  });

  it('keeps safe links and removes unsafe URL protocols', async () => {
    const result = await renderMarkdown('[safe](https://example.com) [mail](mailto:test@example.com) [bad](javascript:alert(1)) [data](data:text/html,blocked)');

    expect(result.html).toContain('href="https://example.com"');
    expect(result.html).toContain('href="mailto:test@example.com"');
    expect(result.html).not.toContain('javascript:');
    expect(result.html).not.toContain('data:text/html');
  });

  it('keeps Windows absolute image paths for the controlled preview resolver', async () => {
    const result = await renderMarkdown(String.raw`![local](E:\Users\--sora--\Desktop\image.jpg)`);
    expect(result.html).toContain('<img');
    expect(result.html).toContain('sorawriter-image:E%3A%5CUsers%5C--sora--%5CDesktop%5Cimage.jpg');
  });

  it('renders KaTeX and records Mermaid blocks without executing them', async () => {
    const result = await renderMarkdown('$x^2$\n\n```mermaid\ngraph TD; A-->B\n```');

    expect(result.html).toContain('katex');
    expect(result.mermaidBlocks).toHaveLength(1);
    expect(result.mermaidBlocks[0]?.source).toContain('graph TD');
    expect(result.html).toContain('language-mermaid');
  });

  it('recognizes fenced code languages and emits highlighted syntax tokens', async () => {
    const result = await renderMarkdown('```javascript\nconst answer = 42;\n```');

    expect(result.html).toContain('data-language="javascript"');
    expect(result.html).toContain('class="hljs-keyword"');
  });

  it('honors cancellation before doing preview work', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(renderMarkdown('# cancelled', { signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});
