export interface EmailInlineSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  href?: string;
}

export type EmailBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; spans: EmailInlineSpan[] }
  | { kind: 'paragraph'; spans: EmailInlineSpan[] }
  | { kind: 'bullet'; spans: EmailInlineSpan[] }
  | { kind: 'quote'; spans: EmailInlineSpan[] }
  | { kind: 'cta'; label: string; href: string }
  | { kind: 'kv'; label: string; value: EmailInlineSpan[] }
  | { kind: 'divider' };

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  rsquo: '\u2019',
  lsquo: '\u2018',
  rdquo: '\u201D',
  ldquo: '\u201C',
  mdash: '\u2014',
  ndash: '\u2013',
  hellip: '\u2026',
  bull: '\u2022',
  copy: '\u00A9',
  reg: '\u00AE',
  trade: '\u2122',
};

export function decodeHtmlEntities(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/&([a-z]+);/gi, (match, name: string) => {
      const lower = name.toLowerCase();
      return lower in NAMED_ENTITIES ? NAMED_ENTITIES[lower] : match;
    })
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    });
}

function cleanInlineText(raw: string): string {
  return decodeHtmlEntities(raw)
    .replace(/\u200B|\u200C|\u200D|\uFEFF/g, '')
    .replace(/[ \t\r\n]+/g, ' ');
}

function sanitizeHref(raw: string): string | undefined {
  const cleaned = decodeHtmlEntities(raw).trim();
  if (/^(https?:|mailto:|tel:)/i.test(cleaned)) {
    return cleaned;
  }
  return undefined;
}

function parseAttr(attrs: string, name: string): string | undefined {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = attrs.match(re);
  return m?.[1] ?? m?.[2] ?? m?.[3];
}

function parseInlineSpans(htmlFragment: string): EmailInlineSpan[] {
  const normalized = htmlFragment
    .replace(/<img\b[^>]*>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n');

  const tagRegex = /<\/?([a-z0-9]+)([^>]*)>/gi;
  const spans: EmailInlineSpan[] = [];
  let boldDepth = 0;
  let italicDepth = 0;
  let codeDepth = 0;
  const hrefStack: (string | undefined)[] = [];

  const pushText = (rawText: string) => {
    const lines = rawText.split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const part = cleanInlineText(lines[i]);
      const piece = i < lines.length - 1 ? `${part}\n` : part;
      if (!piece) continue;
      const href = hrefStack.length > 0 ? hrefStack[hrefStack.length - 1] : undefined;
      const prev = spans[spans.length - 1];
      if (
        prev &&
        Boolean(prev.bold) === (boldDepth > 0) &&
        Boolean(prev.italic) === (italicDepth > 0) &&
        Boolean(prev.code) === (codeDepth > 0) &&
        prev.href === href
      ) {
        prev.text += piece;
      } else {
        spans.push({
          text: piece,
          bold: boldDepth > 0 || undefined,
          italic: italicDepth > 0 || undefined,
          code: codeDepth > 0 || undefined,
          href,
        });
      }
    }
  };

  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(normalized)) !== null) {
    if (match.index > lastIdx) {
      pushText(normalized.slice(lastIdx, match.index));
    }
    const full = match[0];
    const tag = match[1].toLowerCase();
    const attrs = match[2] ?? '';
    const isClosing = full.startsWith('</');

    if (tag === 'b' || tag === 'strong') {
      boldDepth = isClosing ? Math.max(0, boldDepth - 1) : boldDepth + 1;
    } else if (tag === 'i' || tag === 'em') {
      italicDepth = isClosing ? Math.max(0, italicDepth - 1) : italicDepth + 1;
    } else if (tag === 'code' || tag === 'pre') {
      codeDepth = isClosing ? Math.max(0, codeDepth - 1) : codeDepth + 1;
    } else if (tag === 'a') {
      if (isClosing) {
        if (hrefStack.length > 0) hrefStack.pop();
      } else {
        hrefStack.push(sanitizeHref(parseAttr(attrs, 'href') ?? ''));
      }
    }
    lastIdx = tagRegex.lastIndex;
  }

  if (lastIdx < normalized.length) {
    pushText(normalized.slice(lastIdx));
  }

  // Trim outer whitespace across the span list cleanly
  while (spans.length > 0) {
    const first = spans[0];
    first.text = first.text.replace(/^\s+/, '');
    if (first.text.length === 0) spans.shift();
    else break;
  }
  while (spans.length > 0) {
    const last = spans[spans.length - 1];
    last.text = last.text.replace(/\s+$/, '');
    if (last.text.length === 0) spans.pop();
    else break;
  }

  return spans;
}

function spansPlainText(spans: EmailInlineSpan[]): string {
  return spans.map((s) => s.text).join('').trim();
}

function findMatchingClose(html: string, tag: string, contentStart: number): {
  innerEnd: number;
  outerEnd: number;
} {
  const re = new RegExp(`</?${tag}\\b[^>]*>`, 'gi');
  re.lastIndex = contentStart;
  let depth = 1;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    if (m[0].startsWith('</')) {
      depth -= 1;
      if (depth === 0) {
        return { innerEnd: m.index, outerEnd: re.lastIndex };
      }
    } else if (!m[0].endsWith('/>')) {
      depth += 1;
    }
  }
  return { innerEnd: html.length, outerEnd: html.length };
}

function extractDirectCells(trInner: string): string[] {
  const cells: string[] = [];
  const re = /<(td|th)\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(trInner)) !== null) {
    const tag = m[1].toLowerCase();
    const start = re.lastIndex;
    const { innerEnd, outerEnd } = findMatchingClose(trInner, tag, start);
    cells.push(trInner.slice(start, innerEnd));
    re.lastIndex = outerEnd;
  }
  return cells;
}

function looksLikeButtonAnchor(html: string): { label: string; href: string } | null {
  const m = html.match(/^\s*<a\b([^>]*)>([\s\S]*?)<\/a>\s*$/i);
  if (!m) return null;
  const attrs = m[1] ?? '';
  const inner = m[2] ?? '';
  const href = sanitizeHref(parseAttr(attrs, 'href') ?? '');
  if (!href) return null;
  const label = cleanInlineText(inner.replace(/<[^>]+>/g, '')).trim();
  if (!label || label.length > 48) return null;
  const styleOrClass = `${parseAttr(attrs, 'style') ?? ''} ${parseAttr(attrs, 'class') ?? ''}`;
  if (/(background|border-radius|padding|button|btn)/i.test(styleOrClass)) {
    return { label, href };
  }
  return null;
}

function preprocessEmailHtml(rawHtml: string): string {
  return rawHtml
    .replace(/<!--\[if[\s\S]*?<!\[endif\]-->/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<head[\s\S]*?<\/head>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<title[\s\S]*?<\/title>/gi, '')
    .replace(/<[a-z0-9]+\b[^>]*display\s*:\s*none[^>]*>[\s\S]*?<\/[a-z0-9]+>/gi, '');
}

const CONTAINER_TAGS = new Set([
  'html',
  'body',
  'table',
  'tbody',
  'thead',
  'tfoot',
  'section',
  'article',
  'main',
  'header',
  'footer',
  'center',
]);

function walkHtmlBlocks(html: string, out: EmailBlock[]): void {
  const openTagRe = /<([a-z0-9]+)\b([^>]*)>/gi;
  let cursor = 0;

  const flushLooseText = (raw: string) => {
    const trimmed = cleanInlineText(raw).trim();
    if (!trimmed) return;
    const spans = parseInlineSpans(raw);
    if (spansPlainText(spans)) {
      out.push({ kind: 'paragraph', spans });
    }
  };

  while (cursor < html.length) {
    openTagRe.lastIndex = cursor;
    const m = openTagRe.exec(html);
    if (!m) {
      flushLooseText(html.slice(cursor));
      break;
    }

    if (m.index > cursor) {
      const between = html.slice(cursor, m.index);
      if (cleanInlineText(between).trim()) {
        // Collect inline run up to next block-level tag
        const blockLookahead = /<(h[1-6]|p|div|ul|ol|li|table|tr|blockquote|hr|section|article|main|center)\b/i;
        const rest = html.slice(cursor);
        const nextBlockIdx = rest.search(blockLookahead);
        if (nextBlockIdx > 0) {
          const inlineChunk = rest.slice(0, nextBlockIdx);
          const spans = parseInlineSpans(inlineChunk);
          if (spansPlainText(spans)) {
            out.push({ kind: 'paragraph', spans });
          }
          cursor += nextBlockIdx;
          continue;
        }
        if (nextBlockIdx === -1) {
          const spans = parseInlineSpans(rest);
          if (spansPlainText(spans)) {
            out.push({ kind: 'paragraph', spans });
          }
          break;
        }
      }
    }

    const fullTag = m[0];
    const tag = m[1].toLowerCase();
    const attrs = m[2] ?? '';

    if (tag === 'hr') {
      out.push({ kind: 'divider' });
      cursor = openTagRe.lastIndex;
      continue;
    }

    if (tag === 'br' || tag === 'img' || tag === 'meta' || tag === 'link') {
      cursor = openTagRe.lastIndex;
      continue;
    }

    const isSelfClosing = fullTag.endsWith('/>');
    const { innerEnd, outerEnd } = isSelfClosing
      ? { innerEnd: openTagRe.lastIndex, outerEnd: openTagRe.lastIndex }
      : findMatchingClose(html, tag, openTagRe.lastIndex);
    const inner = html.slice(openTagRe.lastIndex, innerEnd);

    if (CONTAINER_TAGS.has(tag)) {
      walkHtmlBlocks(inner, out);
      cursor = outerEnd;
      continue;
    }

    if (tag === 'tr') {
      const cells = extractDirectCells(inner);
      const nonEmptyCells = cells.filter(
        (c) =>
          c.replace(/<[^>]+>/g, '').trim().length > 0 &&
          cleanInlineText(c.replace(/<[^>]+>/g, '')).trim().length > 0
      );

      if (
        nonEmptyCells.length === 2 &&
        !/<table\b/i.test(nonEmptyCells[0]) &&
        !/<table\b/i.test(nonEmptyCells[1])
      ) {
        const label = cleanInlineText(
          nonEmptyCells[0].replace(/<[^>]+>/g, ' ')
        ).trim();
        const valSpans = parseInlineSpans(nonEmptyCells[1]);
        const valText = spansPlainText(valSpans);
        if (label && label.length <= 28 && valText && valText.length <= 120) {
          out.push({ kind: 'kv', label: label.replace(/:$/, ''), value: valSpans });
          cursor = outerEnd;
          continue;
        }
      }

      for (const cell of cells) {
        walkHtmlBlocks(cell, out);
      }
      cursor = outerEnd;
      continue;
    }

    if (tag === 'td' || tag === 'th') {
      const btn = looksLikeButtonAnchor(inner);
      if (btn) {
        out.push({ kind: 'cta', label: btn.label, href: btn.href });
      } else if (/<(p|div|table|ul|ol|h[1-6]|blockquote|hr)\b/i.test(inner)) {
        walkHtmlBlocks(inner, out);
      } else {
        const spans = parseInlineSpans(inner);
        if (spansPlainText(spans)) {
          out.push({ kind: 'paragraph', spans });
        }
      }
      cursor = outerEnd;
      continue;
    }

    if (tag === 'ul' || tag === 'ol') {
      walkHtmlBlocks(inner, out);
      cursor = outerEnd;
      continue;
    }

    if (tag === 'li') {
      const spans = parseInlineSpans(inner);
      const plain = spansPlainText(spans).replace(/^[•\-*]\s*/, '');
      if (plain) {
        out.push({ kind: 'bullet', spans });
      }
      cursor = outerEnd;
      continue;
    }

    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
      const spans = parseInlineSpans(inner);
      if (spansPlainText(spans)) {
        const level: 1 | 2 | 3 = tag === 'h1' ? 1 : tag === 'h2' ? 2 : 3;
        out.push({ kind: 'heading', level, spans });
      }
      cursor = outerEnd;
      continue;
    }

    if (tag === 'blockquote') {
      const spans = parseInlineSpans(inner);
      if (spansPlainText(spans)) {
        out.push({ kind: 'quote', spans });
      }
      cursor = outerEnd;
      continue;
    }

    if (tag === 'p' || tag === 'div') {
      const btn = looksLikeButtonAnchor(inner);
      if (btn) {
        out.push({ kind: 'cta', label: btn.label, href: btn.href });
      } else if (/<(p|div|table|ul|ol|h[1-6]|blockquote|hr)\b/i.test(inner)) {
        walkHtmlBlocks(inner, out);
      } else {
        const spans = parseInlineSpans(inner);
        if (spansPlainText(spans)) {
          out.push({ kind: 'paragraph', spans });
        }
      }
      cursor = outerEnd;
      continue;
    }

    if (tag === 'a') {
      const href = sanitizeHref(parseAttr(attrs, 'href') ?? '');
      const styleOrClass = `${parseAttr(attrs, 'style') ?? ''} ${parseAttr(attrs, 'class') ?? ''}`;
      const label = cleanInlineText(inner.replace(/<[^>]+>/g, '')).trim();
      if (href && label && label.length <= 48 && /(background|border-radius|padding|button|btn)/i.test(styleOrClass)) {
        out.push({ kind: 'cta', label, href });
      } else {
        // Inline anchor / paragraph segment
        const spans = parseInlineSpans(fullTag + inner + '</a>');
        if (spansPlainText(spans)) {
          out.push({ kind: 'paragraph', spans });
        }
      }
      cursor = outerEnd;
      continue;
    }

    // Inline span/font/etc. outside a block container
    const remaining = html.slice(cursor);
    const nextBlockIdx = remaining.search(/<(h[1-6]|p|div|ul|ol|li|table|tr|blockquote|hr)\b/i);
    if (nextBlockIdx > 0) {
      const spans = parseInlineSpans(remaining.slice(0, nextBlockIdx));
      if (spansPlainText(spans)) {
        out.push({ kind: 'paragraph', spans });
      }
      cursor += nextBlockIdx;
    } else if (nextBlockIdx === -1) {
      const spans = parseInlineSpans(remaining);
      if (spansPlainText(spans)) {
        out.push({ kind: 'paragraph', spans });
      }
      break;
    } else {
      cursor = outerEnd;
    }
  }
}

export function parsePlainTextToBlocks(text: string): EmailBlock[] {
  const cleaned = decodeHtmlEntities(text).replace(/\r\n/g, '\n');
  const rawParagraphs = cleaned
    .split(/\n{2,}/)
    .map((p) =>
      p
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .join('\n')
    )
    .filter(Boolean);

  return rawParagraphs.map((para) => {
    if (/^[•\-*]\s+/.test(para)) {
      return {
        kind: 'bullet',
        spans: [{ text: para.replace(/^[•\-*]\s+/, '') }],
      };
    }
    return { kind: 'paragraph', spans: [{ text: para }] };
  });
}

export function parseEmailToBlocks(
  htmlContent?: string | null,
  textFallback?: string | null
): EmailBlock[] {
  const rawHtml = (htmlContent ?? '').trim();
  if (rawHtml && /<[a-z][\s\S]*>/i.test(rawHtml)) {
    const cleaned = preprocessEmailHtml(rawHtml);
    const blocks: EmailBlock[] = [];
    walkHtmlBlocks(cleaned, blocks);
    // Deduplicate consecutive dividers and trim leading/trailing dividers
    const normalized: EmailBlock[] = [];
    for (const block of blocks) {
      if (block.kind === 'divider') {
        if (normalized.length === 0 || normalized[normalized.length - 1].kind === 'divider') {
          continue;
        }
      }
      normalized.push(block);
    }
    if (normalized[normalized.length - 1]?.kind === 'divider') {
      normalized.pop();
    }
    if (normalized.length > 0) {
      return normalized;
    }
  }

  return parsePlainTextToBlocks(textFallback || '(Empty message)');
}
