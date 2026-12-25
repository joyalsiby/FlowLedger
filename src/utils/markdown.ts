export interface MarkdownLinkMatch {
  start: number;
  end: number;
  label: string;
  url: string;
  isBareUrl: boolean;
}

export type InlineMarkdownToken =
  | { type: "text"; value: string }
  | { type: "bold"; value: string }
  | { type: "italic"; value: string }
  | { type: "strike"; value: string }
  | { type: "code"; value: string }
  | {
      type: "link";
      label: string;
      url: string;
      start: number;
      end: number;
      isBareUrl: boolean;
    };

/**
 * Validates that a URL uses an allowed external protocol (http, https, or mailto).
 * Blocks javascript:, data:, file:, etc.
 */
export function isSafeLinkUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:"
    );
  } catch {
    return false;
  }
}

/**
 * Normalizes pasted clipboard text if it is a standalone URL (http://, https://, or www.*).
 * Returns the safe normalized URL string, or null if the text is not a standalone URL.
 */
export function normalizePastedUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

  let candidate = trimmed;
  if (/^www\.[^\s.]+\.[^\s]+$/i.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  if (!/^(https?:\/\/|mailto:)/i.test(candidate)) return null;
  if (!isSafeLinkUrl(candidate)) return null;
  return candidate;
}

/**
 * Toggles or wraps inline markdown markers (e.g. **bold**, *italic*, ~~strike~~, `code`)
 * around the active selection [selStart, selEnd].
 */
export function wrapMarkdownSelection(
  value: string,
  selStart: number,
  selEnd: number,
  prefix: string,
  suffix: string = prefix,
  placeholder: string = "text"
): { nextValue: string; nextStart: number; nextEnd: number } {
  const start = Math.max(0, Math.min(selStart, value.length));
  const end = Math.max(start, Math.min(selEnd, value.length));
  const selected = value.slice(start, end);

  // Case 1: Selection itself starts with prefix and ends with suffix -> unwrap
  if (
    selected.length >= prefix.length + suffix.length &&
    selected.startsWith(prefix) &&
    selected.endsWith(suffix)
  ) {
    const inner = selected.slice(prefix.length, selected.length - suffix.length);
    const nextValue = value.slice(0, start) + inner + value.slice(end);
    return {
      nextValue,
      nextStart: start,
      nextEnd: start + inner.length,
    };
  }

  // Case 2: Immediately surrounded by prefix & suffix outside selection -> unwrap
  const beforeHas =
    start >= prefix.length &&
    value.slice(start - prefix.length, start) === prefix;
  const afterHas =
    end + suffix.length <= value.length &&
    value.slice(end, end + suffix.length) === suffix;

  if (beforeHas && afterHas && selected.length > 0) {
    const nextValue =
      value.slice(0, start - prefix.length) +
      selected +
      value.slice(end + suffix.length);
    return {
      nextValue,
      nextStart: start - prefix.length,
      nextEnd: start - prefix.length + selected.length,
    };
  }

  // Case 3: Wrap selection (or insert placeholder if caret only)
  const content = selected.length > 0 ? selected : placeholder;
  const wrapped = `${prefix}${content}${suffix}`;
  const nextValue = value.slice(0, start) + wrapped + value.slice(end);
  return {
    nextValue,
    nextStart: start + prefix.length,
    nextEnd: start + prefix.length + content.length,
  };
}

/**
 * Escapes closing brackets in link labels so markdown link syntax stays valid.
 */
function sanitizeLinkLabel(label: string): string {
  return label.replace(/\]/g, "\\]");
}

/**
 * If text is selected and the pasted text is a valid URL, converts the selection into
 * a markdown hyperlink `[selected text](url)`.
 */
export function pasteUrlOntoSelection(
  value: string,
  selStart: number,
  selEnd: number,
  pastedText: string
): {
  handled: boolean;
  nextValue: string;
  nextStart: number;
  nextEnd: number;
} {
  const start = Math.max(0, Math.min(selStart, value.length));
  const end = Math.max(start, Math.min(selEnd, value.length));
  if (end <= start) {
    return { handled: false, nextValue: value, nextStart: start, nextEnd: end };
  }

  const normalizedUrl = normalizePastedUrl(pastedText);
  if (!normalizedUrl) {
    return { handled: false, nextValue: value, nextStart: start, nextEnd: end };
  }

  const selected = value.slice(start, end);
  // If user pasted a URL over another URL, let normal replacement happen instead of [url](url)
  if (normalizePastedUrl(selected)) {
    return { handled: false, nextValue: value, nextStart: start, nextEnd: end };
  }

  const trimmedSelection = selected.trim();
  if (!trimmedSelection) {
    return { handled: false, nextValue: value, nextStart: start, nextEnd: end };
  }

  // Preserve leading/trailing whitespace outside the link brackets
  const leadingWs = selected.match(/^\s*/)?.[0] ?? "";
  const trailingWs = selected.match(/\s*$/)?.[0] ?? "";
  const linkMarkdown = `[${sanitizeLinkLabel(trimmedSelection)}](${normalizedUrl})`;
  const replacement = `${leadingWs}${linkMarkdown}${trailingWs}`;
  const nextValue = value.slice(0, start) + replacement + value.slice(end);
  const linkStart = start + leadingWs.length;
  return {
    handled: true,
    nextValue,
    nextStart: linkStart,
    nextEnd: linkStart + linkMarkdown.length,
  };
}

/**
 * Finds all markdown links `[label](url)` and bare http(s) URLs in a string.
 */
export function findAllMarkdownLinks(value: string): MarkdownLinkMatch[] {
  const matches: MarkdownLinkMatch[] = [];
  const regex =
    /\[((?:\\\]|[^\]])+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(value)) !== null) {
    if (m[1] !== undefined && m[2] !== undefined) {
      if (isSafeLinkUrl(m[2])) {
        matches.push({
          start: m.index,
          end: m.index + m[0].length,
          label: m[1].replace(/\\\]/g, "]"),
          url: m[2],
          isBareUrl: false,
        });
      }
    } else if (m[3] !== undefined) {
      if (isSafeLinkUrl(m[3])) {
        matches.push({
          start: m.index,
          end: m.index + m[0].length,
          label: m[3],
          url: m[3],
          isBareUrl: true,
        });
      }
    }
  }
  return matches;
}

/**
 * Finds the markdown link overlapping or containing the current selection/caret.
 */
export function findMarkdownLinkAtSelection(
  value: string,
  selStart: number,
  selEnd: number
): MarkdownLinkMatch | null {
  const start = Math.max(0, Math.min(selStart, value.length));
  const end = Math.max(start, Math.min(selEnd, value.length));
  const links = findAllMarkdownLinks(value);
  for (const link of links) {
    if (start === end) {
      if (start >= link.start && start <= link.end) return link;
    } else {
      if (start < link.end && end > link.start) return link;
    }
  }
  return null;
}

/**
 * Replaces an existing markdown link (or selected range) with `[nextLabel](nextUrl)`.
 */
export function replaceMarkdownLink(
  value: string,
  start: number,
  end: number,
  nextLabel: string,
  nextUrl: string
): { nextValue: string; nextStart: number; nextEnd: number } {
  const cleanUrl = normalizePastedUrl(nextUrl) || nextUrl.trim();
  const cleanLabel = sanitizeLinkLabel(nextLabel.trim() || cleanUrl);
  const replacement = `[${cleanLabel}](${cleanUrl})`;
  const nextValue = value.slice(0, start) + replacement + value.slice(end);
  return {
    nextValue,
    nextStart: start,
    nextEnd: start + replacement.length,
  };
}

/**
 * Removes hyperlink markdown while keeping the readable label text.
 */
export function unlinkMarkdownLink(
  value: string,
  link: MarkdownLinkMatch
): { nextValue: string; nextStart: number; nextEnd: number } {
  const nextValue = value.slice(0, link.start) + link.label + value.slice(link.end);
  return {
    nextValue,
    nextStart: link.start,
    nextEnd: link.start + link.label.length,
  };
}

/**
 * Parses inline markdown (links, bare URLs, **bold**, *italic*, ~~strike~~, `code`)
 * into safe typed tokens for rendering.
 */
export function parseInlineMarkdown(text: string): InlineMarkdownToken[] {
  if (!text) return [];
  const tokens: InlineMarkdownToken[] = [];
  const tokenRegex =
    /\[((?:\\\]|[^\]])+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)|(\*\*[^*]+\*\*)|(~~[^~]+~~)|(`[^`]+`)|(\*(?!\s)[^*]+(?<!\s)\*)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/gi;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: "text", value: text.slice(lastIndex, match.index) });
    }

    if (match[1] !== undefined && match[2] !== undefined && isSafeLinkUrl(match[2])) {
      tokens.push({
        type: "link",
        label: match[1].replace(/\\\]/g, "]"),
        url: match[2],
        start: match.index,
        end: match.index + match[0].length,
        isBareUrl: false,
      });
    } else if (match[3]) {
      tokens.push({ type: "bold", value: match[3].slice(2, -2) });
    } else if (match[4]) {
      tokens.push({ type: "strike", value: match[4].slice(2, -2) });
    } else if (match[5]) {
      tokens.push({ type: "code", value: match[5].slice(1, -1) });
    } else if (match[6]) {
      tokens.push({ type: "italic", value: match[6].slice(1, -1) });
    } else if (match[7] && isSafeLinkUrl(match[7])) {
      tokens.push({
        type: "link",
        label: match[7],
        url: match[7],
        start: match.index,
        end: match.index + match[0].length,
        isBareUrl: true,
      });
    } else {
      tokens.push({ type: "text", value: match[0] });
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: "text", value: text.slice(lastIndex) });
  }

  return tokens;
}

/**
 * Splits a markdown note into clean plain description text (stripping formatting markers
 * and standalone bare URLs) plus an array of extracted safe attachment links for exports.
 */
export function extractPlainNoteAndLinks(raw: string): {
  plainText: string;
  links: { label: string; url: string }[];
} {
  if (!raw || !raw.trim()) {
    return { plainText: "", links: [] };
  }
  const links = findAllMarkdownLinks(raw).map((m) => ({
    label: m.isBareUrl ? m.url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "") : m.label,
    url: m.url,
  }));

  const tokens = parseInlineMarkdown(raw);
  const plainParts: string[] = [];
  for (const tok of tokens) {
    if (tok.type === "link") {
      // Keep named link label in description text, omit raw bare URLs since they move to Links
      if (!tok.isBareUrl) {
        plainParts.push(tok.label);
      }
    } else {
      plainParts.push(tok.value);
    }
  }

  const plainText = plainParts
    .join("")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+\n/g, "\n")
    .trim();

  return { plainText, links };
}
