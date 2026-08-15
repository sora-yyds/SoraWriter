/**
 * Inline math detection that mirrors the `micromark-extension-math` text
 * tokenizer used by the rendering pipeline.
 *
 * The Live projection layer has to decide, synchronously and per line, whether
 * a paragraph contains inline math. Guessing with a loose `$...$` regex would
 * disagree with the actual renderer in both directions, so the rules below
 * follow the tokenizer instead:
 *
 * - a `$` run of length N opens math and must be closed by a run of exactly N;
 * - a mismatched run is consumed as data and scanning continues;
 * - reaching the end of the text without a matching run is not math;
 * - a backslash escape (`\$`) never opens math, and backslashes inside math are
 *   ordinary data;
 * - a backtick code span is tokenized first, so `$` inside it is never math.
 */

const dollarSign = '$';
const backtick = '`';

function runLength(text: string, index: number, character: string): number {
  let length = 0;
  while (text[index + length] === character) length += 1;
  return length;
}

/** Returns the index after a closing math run, or undefined when it never closes. */
function mathTextEnd(text: string, startIndex: number): number | undefined {
  const sizeOpen = runLength(text, startIndex, dollarSign);
  let index = startIndex + sizeOpen;
  while (index < text.length) {
    if (text[index] !== dollarSign) {
      index += 1;
      continue;
    }
    const size = runLength(text, index, dollarSign);
    index += size;
    if (size === sizeOpen) return index;
  }
  return undefined;
}

/** Returns the index after a closing backtick run, or undefined when unclosed. */
function codeTextEnd(text: string, startIndex: number): number | undefined {
  const sizeOpen = runLength(text, startIndex, backtick);
  let index = startIndex + sizeOpen;
  while (index < text.length) {
    if (text[index] !== backtick) {
      index += 1;
      continue;
    }
    const size = runLength(text, index, backtick);
    index += size;
    if (size === sizeOpen) return index;
  }
  return undefined;
}

export function hasInlineMath(text: string): boolean {
  let index = 0;
  while (index < text.length) {
    const character = text[index];
    if (character === '\\') {
      index += 2;
      continue;
    }
    if (character === backtick) {
      const codeEnd = codeTextEnd(text, index);
      index = codeEnd ?? index + runLength(text, index, backtick);
      continue;
    }
    if (character === dollarSign) {
      const mathEnd = mathTextEnd(text, index);
      if (mathEnd !== undefined) return true;
      index += runLength(text, index, dollarSign);
      continue;
    }
    index += 1;
  }
  return false;
}
