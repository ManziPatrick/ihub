/**
 * Allow-list HTML sanitiser for user-written rich text (course feedback and replies).
 *
 * Keeps basic formatting, links, https images and embedded YouTube/Vimeo players.
 * Everything else (scripts, event handlers, styles other than colours/alignment,
 * unknown tags, javascript: URLs, other iframes) is removed. The frontend also runs
 * DOMPurify when rendering, so this is defence in depth.
 */

const ALLOWED_TAGS = new Set([
  'p', 'br', 'hr', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'img', 'span', 'div', 'iframe',
]);

// Removed together with everything inside them.
const DROP_WITH_CONTENT = new Set([
  'script', 'style', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select', 'link', 'meta',
  'svg', 'math', 'template', 'noscript', 'base', 'frame', 'frameset', 'applet', 'audio', 'video', 'source',
]);

const IFRAME_SRC = /^https:\/\/(www\.youtube\.com\/embed\/|www\.youtube-nocookie\.com\/embed\/|player\.vimeo\.com\/video\/)[\w\-./?=&%]+$/;
const STYLE_VALUE = /^(#[0-9a-f]{3,8}|rgba?\([\d\s,.%]+\)|[a-z]+)$/i;

const MAX_LENGTH = 30000;

function safeHref(value: string): string | null {
  try {
    const u = new URL(value.trim());
    return ['http:', 'https:', 'mailto:'].includes(u.protocol) ? u.toString() : null;
  } catch {
    return null;
  }
}

function safeImgSrc(value: string): string | null {
  try {
    const u = new URL(value.trim());
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

function cleanStyle(value: string): string {
  return value
    .split(';')
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => d.split(':').map((x) => x.trim()))
    .filter(([prop, val]) => ['color', 'background-color', 'text-align'].includes((prop || '').toLowerCase()) && !!val && STYLE_VALUE.test(val))
    .map(([prop, val]) => `${prop.toLowerCase()}: ${val}`)
    .join('; ');
}

function cleanClass(value: string): string {
  return value.split(/\s+/).filter((c) => /^ql-[a-z0-9-]+$/.test(c)).join(' ');
}

function sanitizeNode(node: any, doc: any): void {
  for (const child of Array.from(node.childNodes) as any[]) {
    if (child.nodeType === 3) continue; // text
    if (child.nodeType !== 1) { // comments etc.
      node.removeChild(child);
      continue;
    }
    const tag = String(child.tagName).toLowerCase();

    if (DROP_WITH_CONTENT.has(tag)) {
      node.removeChild(child);
      continue;
    }

    sanitizeNode(child, doc); // clean children first

    if (!ALLOWED_TAGS.has(tag)) {
      // unwrap: keep the (already cleaned) children, drop the tag
      while (child.firstChild) node.insertBefore(child.firstChild, child);
      node.removeChild(child);
      continue;
    }

    // Reduce attributes to a safe allow-list per tag
    const attrs: Record<string, string> = {};
    for (const a of Array.from(child.attributes) as any[]) attrs[a.name.toLowerCase()] = a.value;
    for (const name of Object.keys(attrs)) child.removeAttribute(name);

    const cls = attrs['class'] ? cleanClass(attrs['class']) : '';
    if (cls) child.setAttribute('class', cls);
    const style = attrs['style'] ? cleanStyle(attrs['style']) : '';
    if (style && tag !== 'img' && tag !== 'iframe') child.setAttribute('style', style);

    if (tag === 'a') {
      const href = attrs['href'] ? safeHref(attrs['href']) : null;
      if (!href) {
        while (child.firstChild) node.insertBefore(child.firstChild, child);
        node.removeChild(child);
        continue;
      }
      child.setAttribute('href', href);
      child.setAttribute('target', '_blank');
      child.setAttribute('rel', 'noopener noreferrer nofollow');
    } else if (tag === 'img') {
      const src = attrs['src'] ? safeImgSrc(attrs['src']) : null;
      if (!src) { node.removeChild(child); continue; }
      child.setAttribute('src', src);
      if (attrs['alt']) child.setAttribute('alt', attrs['alt'].slice(0, 200));
    } else if (tag === 'iframe') {
      if (!attrs['src'] || !IFRAME_SRC.test(attrs['src'].trim())) { node.removeChild(child); continue; }
      child.setAttribute('src', attrs['src'].trim());
      child.setAttribute('frameborder', '0');
      child.setAttribute('allowfullscreen', 'true');
      child.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    }
  }
}

export interface SanitizedHtml {
  html: string;
  /** Plain-text version (for notifications and emptiness checks). */
  text: string;
  hasMedia: boolean;
}

export function sanitizeRichText(input: string): SanitizedHtml {
  const raw = String(input ?? '');
  if (raw.length > MAX_LENGTH * 4) throw new Error('Message is too long');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(`<body>${raw}</body>`);
  const doc = dom.window.document;
  sanitizeNode(doc.body, doc);
  const html = doc.body.innerHTML.trim();
  if (html.length > MAX_LENGTH) throw new Error('Message is too long');
  const text = (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  const hasMedia = !!doc.body.querySelector('img, iframe');
  dom.window.close();
  return { html, text, hasMedia };
}
