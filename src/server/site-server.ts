import type { IncomingMessage, ServerResponse } from 'http';
import type Database from '@nocobase/database';
import type { Model } from '@nocobase/database';
import { COLLECTION_PAGES, COLLECTION_SITES, FORM_BLOCK_FIELD, SITE_PATH_PREFIX } from '../common/constants';
import type { FormProps } from '../site/blocks/forms';
import { pageHref, resolveLink } from '../site/links';
import { BlockRegistry, findBlock, walkDocument } from '../site/registry';
import { normalizeTheme } from '../site/theme';
import type { FormState, PageDocument, PageInfo, SiteInfo } from '../site/types';
import { FormTokens, RateLimiter, submitForm, Translate } from './forms';
import { MediaSigner } from './media';
import { findPageRecord, findRecords, type FileUrl } from './records';
import { escapeHtml, renderPage, SeoSettings, SiteSeo } from './render-page';

/** Loopback and private networks: where a reverse proxy in front of NocoBase connects from. */
function isProxyAddress(address: string) {
  const ip = address.replace(/^::ffff:/, '');
  return (
    ip === '::1' ||
    /^127\./.test(ip) ||
    /^10\./.test(ip) ||
    /^192\.168\./.test(ip) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
    /^f[cd][0-9a-f]{2}:/i.test(ip)
  );
}

/**
 * The visitor's address for rate limiting. X-Forwarded-For is only believed when the connection comes from a proxy on
 * this machine or a private network, and then only its last entry, the one that proxy added; earlier entries are
 * whatever the client sent.
 */
export function clientAddress(req: Pick<IncomingMessage, 'headers' | 'socket'>) {
  const peer = req.socket.remoteAddress ?? '';
  if (!isProxyAddress(peer)) {
    return peer;
  }
  const forwarded = String(req.headers['x-forwarded-for'] ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  return forwarded[forwarded.length - 1] || peer;
}

const MAX_BODY_BYTES = 64 * 1024;
/** Paths a custom domain still passes to NocoBase: API, uploaded files, plugin assets and websockets. */
const DOMAIN_PASSTHROUGH = /^\/(?:api|storage|static|files|ws|adapters|__umi)(?:\/|$)/;

const CSP = [
  "default-src 'self'",
  "script-src 'none'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  'img-src * data:',
  'frame-src https://www.youtube-nocookie.com https://player.vimeo.com',
  "form-action 'self'",
  "base-uri 'self'",
  "frame-ancestors 'self'",
  "object-src 'none'",
].join('; ');

interface SiteRow {
  id: number;
  title: string;
  slug: string;
  enabled: boolean;
  theme: unknown;
  header: PageDocument | null;
  footer: PageDocument | null;
  seo: SiteSeo | null;
  homePageId: number | null;
}

interface PageRow {
  id: number;
  title: string;
  path: string;
  status: string;
  recordCollection: string | null;
  seo: SeoSettings | null;
  showInSitemap: boolean;
}

interface Resolved {
  site: SiteRow;
  /** "" for a custom domain, "/site/<slug>" (with the app public path) in path mode. */
  basePath: string;
  /** Path inside the site, always starting with "/". */
  path: string;
  origin: string;
}

export interface SiteServerOptions {
  db: Database;
  registry: BlockRegistry;
  secret: string;
  /** The app's resource prefix ("/api"), for media URLs. */
  apiPrefix: string;
  translate: (language: string) => Translate;
  log: (message: string, meta?: Record<string, unknown>) => void;
}

function publicPath() {
  const value = process.env.APP_PUBLIC_PATH || '/';
  return value.endsWith('/') ? value : `${value}/`;
}

function hostName(req: IncomingMessage) {
  const host = String(req.headers.host ?? '').toLowerCase();
  return host.replace(/:\d+$/, '');
}

function origin(req: IncomingMessage) {
  const forwarded = String(req.headers['x-forwarded-proto'] ?? '')
    .split(',')[0]
    .trim();
  const protocol = forwarded === 'https' || forwarded === 'http' ? forwarded : 'http';
  return `${protocol}://${String(req.headers.host ?? 'localhost')}`;
}

function plain<T>(model: Model | null): T | null {
  return model ? (model.toJSON() as T) : null;
}

function splitPath(path: string) {
  return path.split('/').filter(Boolean);
}

/** Match a request path against a page path. Returns the `:param` values, or null when it does not match. */
export function matchPath(pattern: string, path: string): Record<string, string> | null {
  const expected = splitPath(pattern);
  const actual = splitPath(path);
  if (expected.length !== actual.length) {
    return null;
  }
  const params: Record<string, string> = {};
  for (let i = 0; i < expected.length; i++) {
    if (expected[i].startsWith(':')) {
      params[expected[i].slice(1)] = actual[i];
    } else if (expected[i] !== actual[i]) {
      return null;
    }
  }
  return params;
}

/** Pick the page for a path: static pages win over dynamic ones; fewer parameters win among dynamic ones. */
export function findPage<T extends { path: string }>(
  pages: T[],
  path: string,
): { page: T; params: Record<string, string> } | null {
  let best: { page: T; params: Record<string, string>; score: number } | null = null;
  for (const page of pages) {
    const params = matchPath(page.path, path);
    if (!params) {
      continue;
    }
    const score = Object.keys(params).length;
    if (!best || score < best.score) {
      best = { page, params, score };
    }
  }
  return best;
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** Serves published sites on `/site/<slug>/…` and on custom domains, through NocoBase's gateway. */
export class SiteServer {
  private domains: Map<string, number> | null = null;
  readonly tokens: FormTokens;
  readonly media: MediaSigner;
  /** Public URL of an image of a file collection. */
  readonly fileUrl: FileUrl;
  private readonly limiter = new RateLimiter();

  constructor(private readonly options: SiteServerOptions) {
    this.tokens = new FormTokens(options.secret);
    this.media = new MediaSigner(options.secret, options.apiPrefix);
    this.fileUrl = (collection, id) => this.media.url(id, collection);
  }

  /** Forget the domain → site map; it is rebuilt on the next request. */
  invalidate() {
    this.domains = null;
  }

  private get db() {
    return this.options.db;
  }

  private async domainMap() {
    if (!this.domains) {
      const sites = await this.db.getRepository(COLLECTION_SITES).find({ fields: ['id', 'domains', 'enabled'] });
      const map = new Map<string, number>();
      for (const site of sites) {
        if (!site.get('enabled')) {
          continue;
        }
        const domains = site.get('domains');
        for (const domain of Array.isArray(domains) ? domains : []) {
          if (typeof domain === 'string') {
            map.set(domain.toLowerCase(), site.get('id') as number);
          }
        }
      }
      this.domains = map;
    }
    return this.domains;
  }

  private async loadSite(filter: Record<string, unknown>) {
    const site = plain<SiteRow>(await this.db.getRepository(COLLECTION_SITES).findOne({ filter }));
    return site && site.enabled ? site : null;
  }

  /** Decide whether a request is for a site, and which one. */
  async resolve(req: IncomingMessage): Promise<Resolved | 'redirect-slash' | null> {
    const url = new URL(req.url ?? '/', 'http://localhost');
    let pathname: string;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return null;
    }
    const prefix = `${publicPath()}${SITE_PATH_PREFIX}/`;
    if (pathname.startsWith(prefix) || pathname === prefix.slice(0, -1)) {
      const [slug, ...rest] = pathname.slice(prefix.length).split('/');
      if (!slug) {
        return null;
      }
      const site = await this.loadSite({ slug });
      if (!site) {
        return null;
      }
      if (!rest.length) {
        return 'redirect-slash';
      }
      return { site, basePath: `${prefix}${slug}`, path: `/${rest.join('/')}`, origin: origin(req) };
    }
    const host = hostName(req);
    if (!host || DOMAIN_PASSTHROUGH.test(pathname)) {
      return null;
    }
    const siteId = (await this.domainMap()).get(host);
    if (!siteId) {
      return null;
    }
    const site = await this.loadSite({ id: siteId });
    return site ? { site, basePath: '', path: pathname || '/', origin: origin(req) } : null;
  }

  /** Gateway handler. Returns false for requests that are not for a site. */
  handle = async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    let resolved: Awaited<ReturnType<SiteServer['resolve']>>;
    try {
      resolved = await this.resolve(req);
    } catch (error) {
      this.options.log('website: could not resolve request', { error: String(error) });
      return false;
    }
    if (!resolved) {
      return false;
    }
    if (resolved === 'redirect-slash') {
      const url = new URL(req.url ?? '/', 'http://localhost');
      res.statusCode = 301;
      res.setHeader('Location', `${url.pathname}/${url.search}`);
      res.end();
      return true;
    }
    try {
      await this.serve(resolved, req, res);
    } catch (error) {
      this.options.log('website: failed to render page', {
        error: error instanceof Error ? error.stack : String(error),
      });
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      }
      res.end('Internal Server Error');
    }
    return true;
  };

  private sendHtml(res: ServerResponse, status: number, html: string, head = false) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cache-Control', 'no-cache');
    res.end(head ? undefined : html);
  }

  private async publishedPages(siteId: number): Promise<PageRow[]> {
    const rows = await this.db.getRepository(COLLECTION_PAGES).find({
      filter: { siteId, status: 'published' },
      fields: ['id', 'title', 'path', 'status', 'recordCollection', 'seo', 'showInSitemap'],
      sort: ['sort', 'id'],
    });
    return rows.map((row) => row.toJSON() as PageRow);
  }

  private async publishedDocument(pageId: number) {
    const row = await this.db.getRepository(COLLECTION_PAGES).findOne({ filterByTk: pageId, fields: ['published'] });
    return (row?.get('published') as PageDocument | null) ?? null;
  }

  private async serve(resolved: Resolved, req: IncomingMessage, res: ServerResponse) {
    const { site, path } = resolved;
    const method = req.method ?? 'GET';
    const pages = await this.publishedPages(site.id);

    if (method === 'GET' || method === 'HEAD') {
      if (path === '/sitemap.xml') {
        return this.sendSitemap(resolved, pages, res);
      }
      if (path === '/robots.txt' && resolved.basePath === '') {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        const noindex = Boolean(site.seo?.noindex);
        res.end(`User-agent: *\n${noindex ? 'Disallow: /' : 'Allow: /'}\nSitemap: ${resolved.origin}/sitemap.xml\n`);
        return;
      }
    }

    const normalized = path.length > 1 ? path.replace(/\/+$/, '') : path;
    const match = findPage(pages, normalized);
    let record: Record<string, unknown> | null = null;
    let page = match?.page ?? null;
    let body: PageDocument | null = null;
    if (page) {
      body = await this.publishedDocument(page.id);
      if (match && Object.keys(match.params).length) {
        record = page.recordCollection
          ? await findPageRecord(
              this.db,
              page.recordCollection,
              match.params,
              this.recordAssociations(body),
              this.fileUrl,
            )
          : null;
        if (!record) {
          page = null;
          body = null;
        }
      }
    }

    const query = Object.fromEntries(new URL(req.url ?? '/', 'http://localhost').searchParams.entries());

    if (!page || !body) {
      return this.sendNotFound(resolved, pages, query, res, method === 'HEAD');
    }

    let form: FormState | null = null;
    if (method === 'POST') {
      const outcome = await this.handlePost(resolved, page, pages, body, req, res);
      if (outcome === 'done') {
        return;
      }
      form = outcome;
    } else if (method !== 'GET' && method !== 'HEAD') {
      res.statusCode = 405;
      res.setHeader('Allow', 'GET, HEAD, POST');
      res.end();
      return;
    } else if (typeof query.submitted === 'string') {
      form = { blockId: query.submitted, status: 'ok' };
    }

    const html = await this.render(resolved, page, pages, body, record, query, form);
    this.sendHtml(res, form?.status === 'error' ? 422 : 200, html, method === 'HEAD');
  }

  /** Association fields shown by RecordField blocks, so the page record loads them. */
  private recordAssociations(document: PageDocument | null) {
    const names: string[] = [];
    walkDocument(document, (node) => {
      if (node.type === 'RecordField' && typeof node.props.field === 'string') {
        names.push(node.props.field);
      }
    });
    return names;
  }

  private siteInfo(site: SiteRow): SiteInfo {
    return { id: site.id, title: site.title, slug: site.slug, theme: normalizeTheme(site.theme) };
  }

  private pageInfos(pages: PageRow[]): PageInfo[] {
    return pages.map((page) => ({
      id: page.id,
      title: page.title,
      path: page.path,
      recordCollection: page.recordCollection,
    }));
  }

  private translator(site: SiteRow) {
    return this.options.translate(site.seo?.language || 'en-US');
  }

  private async render(
    resolved: Resolved,
    page: PageRow | null,
    pages: PageRow[],
    body: PageDocument | null,
    record: Record<string, unknown> | null,
    query: Record<string, string>,
    form: FormState | null,
  ) {
    const { registry } = this.options;
    const { site } = resolved;
    const requestPath = page ? resolved.path : '/';
    return renderPage({
      registry,
      site: this.siteInfo(site),
      siteSeo: site.seo ?? {},
      page: page ? { id: page.id, title: page.title, path: page.path, recordCollection: page.recordCollection } : null,
      pageSeo: page?.seo ?? { noindex: true },
      pages: this.pageInfos(pages),
      header: site.header ? registry.migrateDocument(site.header) : null,
      body: body ? registry.migrateDocument(body) : null,
      footer: site.footer ? registry.migrateDocument(site.footer) : null,
      record,
      query,
      basePath: resolved.basePath,
      canonicalUrl: `${resolved.origin}${pageHref(resolved.basePath, requestPath)}`,
      form,
      formToken: (blockId) => (page ? this.tokens.issue(page.id, blockId) : ''),
      findRecords: (options) => findRecords(this.db, options, this.fileUrl),
      t: this.translator(site),
      onBlockError: (error, block) =>
        this.options.log('website: block failed to load', {
          block,
          error: error instanceof Error ? error.message : String(error),
        }),
    });
  }

  private async sendNotFound(
    resolved: Resolved,
    pages: PageRow[],
    query: Record<string, string>,
    res: ServerResponse,
    head: boolean,
  ) {
    const t = this.translator(resolved.site);
    const custom = pages.find((page) => page.path === '/404');
    const body: PageDocument = custom
      ? (await this.publishedDocument(custom.id)) ?? { root: {}, content: [] }
      : {
          root: {},
          content: [
            {
              type: 'Section',
              props: {
                id: 'not-found',
                padding: 'xl',
                width: 'narrow',
                content: [
                  { type: 'Heading', props: { id: 'nf-h', text: t('Page not found'), level: 'h1', align: 'center' } },
                  {
                    type: 'Buttons',
                    props: {
                      id: 'nf-b',
                      align: 'center',
                      buttons: [
                        {
                          label: t('Go to the home page'),
                          link: { kind: 'url', url: pageHref(resolved.basePath, '/') },
                          style: 'primary',
                        },
                      ],
                    },
                  },
                ],
              },
            },
          ],
        };
    const html = await this.render(resolved, custom ?? null, pages, body, null, query, null);
    this.sendHtml(res, 404, html, head);
  }

  private async handlePost(
    resolved: Resolved,
    page: PageRow,
    pages: PageRow[],
    body: PageDocument,
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<FormState | 'done'> {
    const t = this.translator(resolved.site);
    const type = String(req.headers['content-type'] ?? '')
      .split(';')[0]
      .trim();
    if (type !== 'application/x-www-form-urlencoded') {
      res.statusCode = 415;
      res.end();
      return 'done';
    }
    let raw: string;
    try {
      raw = await readBody(req);
    } catch {
      res.statusCode = 413;
      res.end();
      return 'done';
    }
    const fields = Object.fromEntries(new URLSearchParams(raw).entries());
    const blockId = fields[FORM_BLOCK_FIELD] ?? '';
    const block = findBlock(body, blockId);
    if (!block || block.type !== 'Form') {
      res.statusCode = 400;
      res.end();
      return 'done';
    }
    const definition = this.options.registry.get('Form');
    const props = { ...(definition?.defaultProps ?? {}), ...block.props } as unknown as FormProps;

    const ip = clientAddress(req);
    if (!this.limiter.allow(`${ip}:${resolved.site.id}`)) {
      return { blockId, status: 'error', errors: { _form: t('Too many submissions. Please try again later.') } };
    }

    const result = await submitForm({
      db: this.db,
      props,
      body: fields,
      pageId: page.id,
      blockId,
      tokens: this.tokens,
      t,
    });
    if (!result.ok) {
      return { blockId, status: 'error', errors: result.errors, values: result.values };
    }

    const success = resolveLink(props.successPageId ? { kind: 'page', pageId: props.successPageId } : null, {
      basePath: resolved.basePath,
      pages: this.pageInfos(pages),
    });
    const anchor = `#form-${blockId.replace(/[^A-Za-z0-9_-]/g, '')}`;
    const here = new URL(req.url ?? '/', 'http://localhost');
    here.searchParams.set('submitted', blockId);
    res.statusCode = 303;
    res.setHeader('Location', success ? success.href : `${here.pathname}${here.search}${anchor}`);
    res.end();
    return 'done';
  }

  private sendSitemap(resolved: Resolved, pages: PageRow[], res: ServerResponse) {
    const urls = pages
      .filter(
        (page) =>
          page.showInSitemap !== false && !page.path.includes(':') && page.path !== '/404' && !page.seo?.noindex,
      )
      .map(
        (page) =>
          `  <url><loc>${escapeHtml(`${resolved.origin}${pageHref(resolved.basePath, page.path)}`)}</loc></url>`,
      );
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.end(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join(
        '\n',
      )}\n</urlset>\n`,
    );
  }
}
