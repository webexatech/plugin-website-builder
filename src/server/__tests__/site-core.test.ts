import { describe, expect, it } from 'vitest';
import { registerCoreBlocks } from '../../site/blocks';
import { buildFilter, pageParam } from '../../site/blocks/data';
import { fillPath, resolveLink, safeImageUrl, safeUrl } from '../../site/links';
import { BlockRegistry, collectionUses, findBlock, walkDocument } from '../../site/registry';
import { sanitizeRichText } from '../../site/sanitize';
import { DEFAULT_THEME, googleFontsUrl, normalizeTheme, themeCss } from '../../site/theme';
import type { PageDocument } from '../../site/types';
import { FormTokens, RateLimiter } from '../forms';
import { clientAddress, findPage, matchPath } from '../site-server';
import { remapPageRefs } from '../templates';

function registry() {
  const r = new BlockRegistry();
  registerCoreBlocks(r);
  return r;
}

const nested: PageDocument = {
  root: { props: {} },
  content: [
    {
      type: 'Section',
      props: {
        id: 's1',
        content: [
          { type: 'Heading', props: { id: 'h1', text: 'Hi' } },
          {
            type: 'Columns',
            props: {
              id: 'c1',
              col1: [
                { type: 'Buttons', props: { id: 'b1', buttons: [{ label: 'Go', link: { kind: 'page', pageId: 7 } }] } },
              ],
            },
          },
        ],
      },
    },
    { type: 'Card', props: { id: 'card', link: { kind: 'page', pageId: 7 } } },
    { type: 'CollectionList', props: { id: 'list', detailPageId: 8 } },
  ],
};

describe('block registry', () => {
  it('rejects invalid types and versions', () => {
    const r = new BlockRegistry();
    const base = { label: 'X', category: 'content' as const, fields: {}, defaultProps: {}, render: () => null };
    expect(() => r.register({ ...base, type: 'bad type', version: 1 })).toThrow();
    expect(() => r.register({ ...base, type: 'acme.Good', version: 0 })).toThrow();
    r.register({ ...base, type: 'acme.Good', version: 1 });
    expect(r.has('acme.Good')).toBe(true);
  });

  it('walks blocks inside slots and finds them by id', () => {
    const types: string[] = [];
    walkDocument(nested, (node) => types.push(node.type));
    expect(types).toEqual(['Section', 'Heading', 'Columns', 'Buttons', 'Card', 'CollectionList']);
    expect(findBlock(nested, 'b1')?.type).toBe('Buttons');
    expect(findBlock(nested, 'missing')).toBeNull();
  });

  it('migrates old props and stamps versions, keeping unknown blocks', () => {
    const r = new BlockRegistry();
    r.register({
      type: 'Thing',
      version: 2,
      label: 'Thing',
      category: 'content',
      fields: { title: { type: 'text' } },
      defaultProps: { title: '' },
      render: () => null,
      migrate: (props) => ({ title: props.heading }),
    });
    const doc = r.migrateDocument({
      root: {},
      content: [
        { type: 'Thing', props: { id: 't', heading: 'Old' } },
        { type: 'Unknown', props: { id: 'u', keep: true } },
      ],
    });
    expect(doc.content[0].props).toEqual({ id: 't', title: 'Old', _v: 2 });
    expect(doc.content[1].props).toEqual({ id: 'u', keep: true });
  });
});

describe('links', () => {
  it('accepts only safe URLs', () => {
    expect(safeUrl('https://example.com')).toBe('https://example.com');
    expect(safeUrl('/about')).toBe('/about');
    expect(safeUrl('mailto:a@b.co')).toBe('mailto:a@b.co');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('java\nscript:alert(1)')).toBeNull();
    expect(safeUrl('//evil.example')).toBeNull();
    expect(safeUrl('data:text/html,x')).toBeNull();
    expect(safeImageUrl('mailto:a@b.co')).toBeNull();
    expect(safeImageUrl('/storage/uploads/a.png')).toBe('/storage/uploads/a.png');
  });

  it('resolves page links for path and domain mode', () => {
    const pages = [
      { id: 1, title: 'Home', path: '/' },
      { id: 2, title: 'About', path: '/about' },
      { id: 3, title: 'Product', path: '/products/:slug' },
    ];
    expect(resolveLink({ kind: 'page', pageId: 1 }, { basePath: '/site/acme', pages })?.href).toBe('/site/acme/');
    expect(resolveLink({ kind: 'page', pageId: 2, hash: 'team' }, { basePath: '', pages })?.href).toBe('/about#team');
    expect(resolveLink({ kind: 'page', pageId: 3 }, { basePath: '', pages })).toBeNull();
    expect(resolveLink({ kind: 'url', url: 'javascript:x' }, { basePath: '', pages })).toBeNull();
    expect(fillPath('/products/:slug', { slug: 'blue cup' })).toBe('/products/blue%20cup');
    expect(fillPath('/products/:slug', {})).toBeNull();
  });
});

describe('routing', () => {
  const pages = [
    { id: 1, path: '/' },
    { id: 2, path: '/products/:slug' },
    { id: 3, path: '/products/new' },
  ];
  it('matches static and dynamic paths, static first', () => {
    expect(matchPath('/products/:slug', '/products/cup')).toEqual({ slug: 'cup' });
    expect(matchPath('/products/:slug', '/products')).toBeNull();
    expect(findPage(pages, '/')?.page.id).toBe(1);
    expect(findPage(pages, '/products/new')?.page.id).toBe(3);
    expect(findPage(pages, '/products/cup')?.params).toEqual({ slug: 'cup' });
    expect(findPage(pages, '/nope')).toBeNull();
  });
});

describe('sanitizer', () => {
  it('keeps formatting and drops scripts, handlers and bad links', () => {
    const html = sanitizeRichText(
      '<p style="text-align:center;color:red" onclick="x()">Hi <a href="javascript:x" target="_blank">a</a><script>bad()</script></p><img src=x onerror=y>',
    );
    expect(html).toBe('<p style="text-align:center">Hi <a target="_blank" rel="noopener noreferrer">a</a></p>');
  });
});

describe('theme', () => {
  it('falls back for invalid values so CSS cannot be injected', () => {
    const theme = normalizeTheme({
      colors: { primary: 'red;}</style><script>', text: '#123456' },
      radius: 999,
      headingFont: 'Comic',
    });
    expect(theme.colors.primary).toBe(DEFAULT_THEME.colors.primary);
    expect(theme.colors.text).toBe('#123456');
    expect(theme.radius).toBe(40);
    expect(theme.headingFont).toBe(DEFAULT_THEME.headingFont);
    expect(themeCss(theme)).not.toContain('<');
    expect(googleFontsUrl(normalizeTheme({ headingFont: 'system', bodyFont: 'serif' }))).toBeNull();
  });
});

describe('collection list helpers', () => {
  it('builds filters only from known operators and safe field names', () => {
    expect(
      buildFilter([
        { field: 'status', operator: 'eq', value: 'active' },
        { field: 'x; drop', operator: 'eq', value: '1' },
        { field: 'price', operator: 'weird', value: '1' },
      ]),
    ).toEqual({ $and: [{ status: { $eq: 'active' } }] });
    expect(buildFilter([])).toBeUndefined();
    expect(pageParam('CollectionList-1a2b3c4d')).toBe('p_2b3c4d');
  });
});

describe('form tokens and rate limits', () => {
  const tokens = new FormTokens('secret');
  it('binds a token to page, block and time', () => {
    const token = tokens.issue(1, 'Form-1', 1_000);
    expect(tokens.check(token, 1, 'Form-1', 10_000)).toBeNull();
    expect(tokens.check(token, 1, 'Form-1', 1_500)).toBe('too-fast');
    expect(tokens.check(token, 2, 'Form-1', 10_000)).toBe('invalid');
    expect(tokens.check(token, 1, 'Form-1', 1_000 + 25 * 3600_000)).toBe('expired');
    expect(tokens.check('nonsense', 1, 'Form-1')).toBe('invalid');
  });

  it('limits hits per key within a window', () => {
    const limiter = new RateLimiter(2, 1000);
    expect(limiter.allow('a', 0)).toBe(true);
    expect(limiter.allow('a', 10)).toBe(true);
    expect(limiter.allow('a', 20)).toBe(false);
    expect(limiter.allow('b', 20)).toBe(true);
    expect(limiter.allow('a', 1500)).toBe(true);
  });

  it('only believes X-Forwarded-For from a local proxy, and only its last entry', () => {
    const from = (remoteAddress: string, forwarded?: string) =>
      clientAddress({
        socket: { remoteAddress } as never,
        headers: forwarded ? { 'x-forwarded-for': forwarded } : {},
      });
    expect(from('203.0.113.5', '1.2.3.4')).toBe('203.0.113.5');
    expect(from('127.0.0.1', 'spoofed, 198.51.100.7')).toBe('198.51.100.7');
    expect(from('::ffff:10.0.0.2', '198.51.100.7')).toBe('198.51.100.7');
    expect(from('127.0.0.1')).toBe('127.0.0.1');
  });
});

describe('collection uses', () => {
  it('lists the collections a document reads and writes', () => {
    const uses = collectionUses(registry(), {
      root: {},
      content: [
        {
          type: 'Section',
          props: { id: 's', content: [{ type: 'Form', props: { id: 'f', collection: 'enquiries' } }] },
        },
        { type: 'CollectionList', props: { id: 'l', collection: 'products' } },
        { type: 'CollectionList', props: { id: 'empty', collection: '' } },
      ],
    });
    expect(uses).toEqual(
      expect.arrayContaining([
        { collection: 'enquiries', action: 'create' },
        { collection: 'products', action: 'list' },
      ]),
    );
    expect(uses).toHaveLength(2);
  });
});

describe('templates', () => {
  it('rewires page references in page fields and links, inside slots and arrays', () => {
    const map = (id: unknown) => ({ 7: 70, 8: 80 })[Number(id)] ?? null;
    const doc = remapPageRefs(nested, registry(), map);
    expect(findBlock(doc, 'b1')?.props.buttons).toEqual([{ label: 'Go', link: { kind: 'page', pageId: 70 } }]);
    expect(findBlock(doc, 'card')?.props.link).toEqual({ kind: 'page', pageId: 70 });
    expect(findBlock(doc, 'list')?.props.detailPageId).toBe(80);
  });
});
