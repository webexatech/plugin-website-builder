import type { LinkValue, PageInfo } from './types';

const SAFE_SCHEME = /^(?:https?:|mailto:|tel:)/i;

function hasControlCharacter(value: string) {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code < 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/**
 * Return the URL if it is safe to put in an href or src: http(s), mailto, tel, a site-relative path, a fragment or a
 * query. Anything else (javascript:, data:, protocol-relative //host) becomes null.
 */
export function safeUrl(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const url = value.trim();
  if (!url) {
    return null;
  }
  // Control characters and whitespace inside a scheme can smuggle "java\nscript:".
  if (hasControlCharacter(url)) {
    return null;
  }
  if (url.startsWith('//')) {
    return null;
  }
  if (url.startsWith('/') || url.startsWith('#') || url.startsWith('?')) {
    return url;
  }
  if (SAFE_SCHEME.test(url)) {
    return url;
  }
  return null;
}

/** Only http(s) or site-relative image sources. */
export function safeImageUrl(value: unknown): string | null {
  const url = safeUrl(value);
  if (!url || /^(?:mailto:|tel:)/i.test(url) || url.startsWith('#') || url.startsWith('?')) {
    return null;
  }
  return url;
}

export function isLinkValue(value: unknown): value is LinkValue {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const kind = (value as { kind?: unknown }).kind;
  return kind === 'page' || kind === 'url';
}

/** Build the href for a page path, filling `:params` is not supported here (dynamic pages are linked by lists). */
export function pageHref(basePath: string, path: string) {
  if (path === '/') {
    return basePath ? `${basePath}/` : '/';
  }
  return `${basePath}${path}`;
}

export function resolveLink(
  link: unknown,
  options: { basePath: string; pages: PageInfo[] },
): { href: string; newTab: boolean } | null {
  if (!isLinkValue(link)) {
    return null;
  }
  if (link.kind === 'url') {
    const href = safeUrl(link.url);
    return href ? { href, newTab: Boolean(link.newTab) } : null;
  }
  const page = options.pages.find((item) => item.id === link.pageId);
  if (!page || page.path.includes(':')) {
    return null;
  }
  const hash = typeof link.hash === 'string' && /^[A-Za-z0-9_-]+$/.test(link.hash) ? `#${link.hash}` : '';
  return { href: pageHref(options.basePath, page.path) + hash, newTab: Boolean(link.newTab) };
}

/** Replace `:param` segments of a dynamic page path with values from a record. Returns null if a value is missing. */
export function fillPath(path: string, values: Record<string, unknown>) {
  let missing = false;
  const filled = path.replace(/:([a-zA-Z][a-zA-Z0-9_]*)/g, (_match, name: string) => {
    const value = values[name];
    if (value === null || value === undefined || value === '') {
      missing = true;
      return '';
    }
    return encodeURIComponent(String(value));
  });
  return missing ? null : filled;
}
