import { randomBytes } from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Context, Next } from '@nocobase/actions';
import type { Model, Transaction } from '@nocobase/database';
import { Gateway, Plugin } from '@nocobase/server';
import {
  ACL_SNIPPET,
  COLLECTION_PAGES,
  COLLECTION_SITES,
  DOMAIN_PATTERN,
  NAMESPACE,
  PAGE_PATH_PATTERN,
  RESOURCE_ADMIN,
  SITE_PATH_PREFIX,
  SLUG_PATTERN,
  TEMPLATE_FORMAT,
} from '../common/constants';
import { registerCoreBlocks } from '../site/blocks';
import { blockRegistry, BlockRegistry, CollectionUse, collectionUses, contentKey } from '../site/registry';
import { normalizeTheme } from '../site/theme';
import type { PageDocument } from '../site/types';
import { isWritableType } from './forms';
import { DEFAULT_FILE_COLLECTION, FileStreamProvider, isImageType, openImage } from './media';
import { findRecords, readableCollection, readableField } from './records';
import { SiteServer } from './site-server';
import { starterTemplate, STARTERS } from './starters';
import { remapPageRefs, SiteTemplate, TemplateError, validateTemplate } from './templates';

const LANGUAGES = ['en-US', 'zh-CN'];

/** An error shown to the admin: the message is a translation key in this plugin's namespace. */
export class WebsiteError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly params: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

type PlainObject = Record<string, unknown>;

function isPlainObject(value: unknown): value is PlainObject {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** The request a write comes from (NocoBase actions pass it to repository calls as `context`). */
interface RequestContext {
  t?: (key: string, options?: PlainObject) => string;
  state?: { currentRoles?: string[] };
  host?: string;
}

interface HookOptions {
  transaction?: Transaction;
  context?: RequestContext;
}

/** Hosts a site may never claim: the admin's own, local names and IP addresses. */
function isReservedHost(domain: string, context?: RequestContext) {
  const own = [process.env.APP_URL, process.env.API_BASE_URL]
    .map((url) => {
      try {
        return url ? new URL(url).hostname.toLowerCase() : '';
      } catch {
        return '';
      }
    })
    .filter(Boolean);
  const current = String(context?.host ?? '')
    .replace(/:\d+$/, '')
    .toLowerCase();
  return (
    domain === 'localhost' ||
    domain.endsWith('.localhost') ||
    /^[0-9.]+$/.test(domain) ||
    domain.includes(':') ||
    domain === current ||
    own.includes(domain)
  );
}

interface CollectionFieldInfo {
  name: string;
  title: string;
  type: string;
  interface?: string;
  association: boolean;
  writable: boolean;
}

export class PluginWebsiteBuilderServer extends Plugin {
  /** Blocks available to sites. Other plugins call `registry.register()` in their own `load()`. */
  readonly registry: BlockRegistry = blockRegistry;
  siteServer: SiteServer;

  async load() {
    registerCoreBlocks(this.registry);
    this.loadTranslations();

    this.siteServer = new SiteServer({
      db: this.db,
      registry: this.registry,
      secret: process.env.APP_KEY || randomBytes(32).toString('hex'),
      apiPrefix: (this.app.resourceManager.options as { prefix?: string }).prefix ?? '',
      translate: (language) => (key) => this.app.i18n.t(key, { ns: NAMESPACE, lng: language }) as string,
      log: (message, meta) => this.log.warn(message, meta),
    });

    this.app.acl.registerSnippet({
      name: ACL_SNIPPET,
      actions: [`${COLLECTION_SITES}:*`, `${COLLECTION_PAGES}:*`, `${RESOURCE_ADMIN}:*`],
    });
    // Images on public pages: anyone may open a media URL, but only the server can issue one (see media.ts).
    this.app.acl.allow(RESOURCE_ADMIN, 'media', 'public');

    this.defineAdminResource();
    this.validateRecords();

    this.registerGateway();
    this.app.on('beforeStop', () => this.unregisterGateway());
  }

  async beforeDisable() {
    this.unregisterGateway();
  }

  async remove() {
    this.unregisterGateway();
  }

  private gatewayHandler: Parameters<typeof Gateway.registerRequestHandler>[0] | null = null;

  private registerGateway() {
    // Sub-apps share the gateway; only the main app serves sites in this version.
    if (this.app.name !== 'main') {
      return;
    }
    this.unregisterGateway();
    const handler = ((req, res) => this.siteServer.handle(req, res)) as unknown as Parameters<
      typeof Gateway.registerRequestHandler
    >[0];
    Gateway.registerRequestHandler(handler);
    this.gatewayHandler = handler;
  }

  private unregisterGateway() {
    if (this.gatewayHandler) {
      Gateway.unregisterRequestHandler(this.gatewayHandler);
      this.gatewayHandler = null;
    }
  }

  private loadTranslations() {
    for (const language of LANGUAGES) {
      const file = path.resolve(__dirname, '../locale', `${language}.json`);
      if (fs.existsSync(file)) {
        this.app.i18n.addResources(language, NAMESPACE, JSON.parse(fs.readFileSync(file, 'utf8')));
      }
    }
  }

  private wrap(handler: (ctx: Context) => Promise<void>) {
    return async (ctx: Context, next: Next) => {
      try {
        await handler(ctx);
      } catch (error) {
        if (error instanceof WebsiteError) {
          ctx.throw(error.status, ctx.t(error.message, { ns: NAMESPACE, ...error.params }));
        }
        if (error instanceof TemplateError) {
          ctx.throw(400, error.message);
        }
        throw error;
      }
      await next();
    };
  }

  private values(ctx: Context): PlainObject {
    const values = ctx.action.params.values;
    return isPlainObject(values) ? values : {};
  }

  private defineAdminResource() {
    this.app.resourceManager.define({
      name: RESOURCE_ADMIN,
      actions: {
        info: this.wrap(async (ctx) => {
          const publicPath = process.env.APP_PUBLIC_PATH || '/';
          ctx.body = {
            sitePathPrefix: `${publicPath.endsWith('/') ? publicPath : `${publicPath}/`}${SITE_PATH_PREFIX}/`,
            starters: STARTERS,
            blocks: this.registry.versions(),
          };
        }),
        collections: this.wrap(async (ctx) => {
          ctx.body = this.listCollections(ctx);
        }),
        loadBlock: this.wrap(async (ctx) => {
          ctx.body = await this.loadBlock(this.values(ctx), ctx);
        }),
        publish: this.wrap(async (ctx) => {
          ctx.body = await this.publish(this.values(ctx), ctx);
        }),
        createSite: this.wrap(async (ctx) => {
          const values = this.values(ctx);
          const template = starterTemplate(String(values.starter || 'blank'), this.registry);
          ctx.body = await this.importTemplate(template, values, ctx);
        }),
        exportSite: this.wrap(async (ctx) => {
          ctx.body = await this.exportSite(Number(ctx.action.params.filterByTk));
        }),
        mediaUrl: this.wrap(async (ctx) => {
          ctx.body = await this.mediaUrl(ctx);
        }),
        media: (ctx: Context, next: Next) => this.sendMedia(ctx, next),
        importSite: this.wrap(async (ctx) => {
          const values = this.values(ctx);
          const template = validateTemplate(values.template, this.registry);
          ctx.body = await this.importTemplate(template, values, ctx);
        }),
      },
    });
  }

  /** A public URL for an image the current user uploaded in the editor. */
  private async mediaUrl(ctx: Context) {
    const id = String(this.values(ctx).attachmentId ?? '');
    const userId = (ctx.state as { currentUser?: { id?: unknown } }).currentUser?.id;
    const file = /^[0-9]{1,18}$/.test(id)
      ? await this.db.getRepository(DEFAULT_FILE_COLLECTION).findOne({ filterByTk: id })
      : null;
    if (
      !file ||
      userId == null ||
      String(file.get('createdById')) !== String(userId) ||
      !isImageType(file.get('mimetype'))
    ) {
      throw new WebsiteError(400, 'Only images you uploaded can be used on a website');
    }
    return { url: this.siteServer.media.url(id) };
  }

  private async sendMedia(ctx: Context, next: Next) {
    const params = ctx.action.params as PlainObject;
    const id = String(params.filterByTk ?? '');
    const collection = typeof params.c === 'string' ? params.c : DEFAULT_FILE_COLLECTION;
    const files = this.app.pm.get('@nocobase/plugin-file-manager') as unknown as FileStreamProvider | undefined;
    const valid = this.siteServer.media.check(collection, id, typeof params.s === 'string' ? params.s : '');
    const file = valid && files ? await openImage(this.db, files, collection, id) : null;
    if (!file) {
      ctx.throw(404);
    }
    ctx.set('Content-Type', file.mimetype);
    ctx.set('Cache-Control', 'public, max-age=86400');
    ctx.set('X-Content-Type-Options', 'nosniff');
    // An SVG opened on its own must not run scripts.
    ctx.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    (ctx as Context & { withoutDataWrapping?: boolean }).withoutDataWrapping = true;
    ctx.body = file.stream;
    await next();
  }

  /** Collections and fields a site may show or write, for the editor's pickers. */
  /**
   * Throw unless the user's roles may perform each use (list records, create a record). Without roles the write comes
   * from the system (migrations, tests), not from a request, and is allowed.
   */
  private checkUses(
    context: RequestContext | undefined,
    uses: CollectionUse[],
    fail: (key: string, params: PlainObject) => never,
  ) {
    const roles = context?.state?.currentRoles;
    if (!roles) {
      return;
    }
    for (const use of uses) {
      if (!readableCollection(this.db, use.collection)) {
        fail('The collection {{collection}} cannot be used on a website', { collection: use.collection });
      }
      if (!this.roleAllows(roles, use.collection, use.action)) {
        fail(
          use.action === 'create'
            ? 'Your role cannot create records in {{collection}}, so you cannot use it for a website form'
            : 'Your role cannot read all records of {{collection}}, so you cannot show them on a website',
          { collection: use.collection },
        );
      }
    }
  }

  /**
   * Whether the roles may perform the action on every record and every field. A permission limited to some records (a
   * data scope such as "own records") or to some fields does not count: a public page would show or accept data outside
   * that limit.
   */
  private roleAllows(roles: string[], resource: string, action: string) {
    const result = this.app.acl.can({ roles: [...roles], resource, action });
    const params = result?.params as { filter?: unknown; fields?: unknown[]; whitelist?: unknown[] } | undefined;
    return !!result && !params?.filter && !params?.fields?.length && !params?.whitelist?.length;
  }

  private listCollections(ctx: Context) {
    const result: { name: string; title: string; fields: CollectionFieldInfo[] }[] = [];
    for (const collection of this.db.collections.values()) {
      const name = collection.name;
      if (!readableCollection(this.db, name) || name.startsWith('website')) {
        continue;
      }
      const roles = (ctx.state as RequestContext['state'])?.currentRoles ?? [];
      if (!this.roleAllows(roles, name, 'list')) {
        continue;
      }
      const options = collection.options as { title?: string; hidden?: boolean; dataCategory?: string };
      if (options.hidden || options.dataCategory === 'system') {
        continue;
      }
      const fields: CollectionFieldInfo[] = [];
      for (const field of collection.fields.values()) {
        const access = readableField(this.db, name, field.name);
        if (!access) {
          continue;
        }
        const fieldOptions = field.options as { interface?: string; uiSchema?: { title?: string } };
        fields.push({
          name: field.name,
          title: fieldOptions.uiSchema?.title || field.name,
          type: field.type,
          interface: fieldOptions.interface,
          association: access.association,
          writable: !access.association && isWritableType(field.type),
        });
      }
      result.push({ name, title: options.title || name, fields });
    }
    return result.sort((a, b) => a.name.localeCompare(b.name));
  }

  private async sitePages(siteId: number) {
    const pages = await this.db.getRepository(COLLECTION_PAGES).find({
      filter: { siteId },
      fields: ['id', 'title', 'path', 'recordCollection'],
      sort: ['sort', 'id'],
    });
    return pages.map(
      (page) => page.toJSON() as { id: number; title: string; path: string; recordCollection: string | null },
    );
  }

  /** Run a block's `load` for the editor preview. */
  private async loadBlock(values: PlainObject, ctx: Context) {
    const block = isPlainObject(values.block) ? values.block : {};
    const definition = this.registry.get(String(block.type || ''));
    if (!definition?.load) {
      return null;
    }
    const node = { type: definition.type, props: isPlainObject(block.props) ? block.props : {} };
    this.checkUses(
      ctx as unknown as RequestContext,
      collectionUses(this.registry, { root: {}, content: [node] }),
      (key, params) => {
        throw new WebsiteError(403, key, params);
      },
    );
    const site = await this.db.getRepository(COLLECTION_SITES).findOne({ filterByTk: Number(values.siteId) });
    if (!site) {
      throw new WebsiteError(404, 'Site not found');
    }
    const pages = await this.sitePages(site.get('id') as number);
    const page = pages.find((item) => item.id === Number(values.pageId)) ?? null;
    const props = { ...definition.defaultProps, ...(isPlainObject(block.props) ? block.props : {}) };
    try {
      return await definition.load(props, {
        site: {
          id: site.get('id') as number,
          title: site.get('title') as string,
          slug: site.get('slug') as string,
          theme: normalizeTheme(site.get('theme')),
        },
        page,
        pages,
        record: null,
        query: {},
        blockId: String(block.id || props.id || ''),
        findRecords: (options) => findRecords(this.db, options, this.siteServer.fileUrl),
      });
    } catch (error) {
      throw new WebsiteError(400, error instanceof Error ? error.message : String(error));
    }
  }

  private async publish(values: PlainObject, ctx: Context) {
    const context = { context: ctx };
    if (values.pageId !== undefined) {
      const repo = this.db.getRepository(COLLECTION_PAGES);
      const page = await repo.findOne({ filterByTk: Number(values.pageId) });
      if (!page) {
        throw new WebsiteError(404, 'Page not found');
      }
      const draft = this.registry.migrateDocument(page.get('draft') as PageDocument);
      await page.update({ published: draft, draft, status: 'published', publishedAt: new Date() }, context);
      return { ok: true };
    }
    const part = values.part === 'footer' ? 'footer' : values.part === 'header' ? 'header' : null;
    if (!part) {
      throw new WebsiteError(400, 'Nothing to publish');
    }
    const site = await this.db.getRepository(COLLECTION_SITES).findOne({ filterByTk: Number(values.siteId) });
    if (!site) {
      throw new WebsiteError(404, 'Site not found');
    }
    const draft = this.registry.migrateDocument(site.get(`${part}Draft`) as PageDocument);
    await site.update({ [part]: draft, [`${part}Draft`]: draft }, context);
    return { ok: true };
  }

  private async exportSite(siteId: number): Promise<SiteTemplate> {
    const site = await this.db.getRepository(COLLECTION_SITES).findOne({ filterByTk: siteId });
    if (!site) {
      throw new WebsiteError(404, 'Site not found');
    }
    const pages = await this.db.getRepository(COLLECTION_PAGES).find({ filter: { siteId }, sort: ['sort', 'id'] });
    return {
      format: TEMPLATE_FORMAT,
      blocks: this.registry.versions(),
      site: {
        title: site.get('title') as string,
        theme: site.get('theme'),
        seo: (site.get('seo') as PlainObject) ?? {},
        header: (site.get('headerDraft') as PageDocument) ?? (site.get('header') as PageDocument) ?? null,
        footer: (site.get('footerDraft') as PageDocument) ?? (site.get('footer') as PageDocument) ?? null,
        homePageRef: (site.get('homePageId') as number) ?? null,
      },
      pages: pages.map((page) => ({
        ref: page.get('id') as number,
        title: page.get('title') as string,
        path: page.get('path') as string,
        seo: (page.get('seo') as PlainObject) ?? {},
        recordCollection: (page.get('recordCollection') as string) ?? null,
        showInSitemap: page.get('showInSitemap') !== false,
        document: (page.get('draft') as PageDocument) ?? (page.get('published') as PageDocument) ?? null,
      })),
    };
  }

  /** Create a site from a template. Pages are created as drafts and links between them are rewired. */
  private async importTemplate(template: SiteTemplate, values: PlainObject, ctx: Context) {
    const title = String(values.title || template.site.title || '').trim();
    const slug = String(values.slug || '').trim();
    if (!title) {
      throw new WebsiteError(400, 'Enter a site name');
    }
    if (!SLUG_PATTERN.test(slug)) {
      throw new WebsiteError(400, 'The URL name may contain lowercase letters, digits and hyphens');
    }
    const publish = values.publish === true;
    return this.db.sequelize.transaction(async (transaction) => {
      // A variable, not a literal: Sequelize's option types do not declare `context`, which NocoBase hooks read.
      const options = { transaction, context: ctx };
      const sites = this.db.getRepository(COLLECTION_SITES);
      const pagesRepo = this.db.getRepository(COLLECTION_PAGES);
      const site = await sites.create({
        values: {
          title,
          slug,
          domains: [],
          enabled: true,
          theme: template.site.theme ?? {},
          seo: template.site.seo ?? {},
        },
        transaction,
        context: ctx,
      });
      const siteId = site.get('id') as number;
      const idMap = new Map<number, number>();
      const created: Model[] = [];
      for (const [index, page] of template.pages.entries()) {
        const row = await pagesRepo.create({
          values: {
            siteId,
            title: page.title,
            path: page.path,
            seo: page.seo ?? {},
            recordCollection: page.recordCollection,
            showInSitemap: page.showInSitemap !== false,
            sort: index + 1,
          },
          transaction,
          context: ctx,
        });
        idMap.set(page.ref, row.get('id') as number);
        created.push(row);
      }
      const map = (id: unknown) => idMap.get(Number(id)) ?? null;
      for (const [index, page] of template.pages.entries()) {
        const document = this.registry.migrateDocument(remapPageRefs(page.document, this.registry, map));
        await created[index].update(
          publish
            ? { draft: document, published: document, status: 'published', publishedAt: new Date() }
            : { draft: document },
          options,
        );
      }
      const header = this.registry.migrateDocument(remapPageRefs(template.site.header, this.registry, map));
      const footer = this.registry.migrateDocument(remapPageRefs(template.site.footer, this.registry, map));
      await site.update(
        {
          headerDraft: header,
          footerDraft: footer,
          ...(publish ? { header, footer } : {}),
          homePageId: map(template.site.homePageRef),
        },
        options,
      );
      return { id: siteId, slug };
    });
  }

  private validateRecords() {
    const translate = (options: HookOptions, key: string, params: PlainObject = {}) =>
      options.context?.t ? options.context.t(key, { ns: NAMESPACE, ...params }) : key;
    const fail = (options: HookOptions, key: string, params: PlainObject = {}, status = 400): never => {
      const error = new Error(translate(options, key, params)) as Error & { status: number };
      error.status = status;
      throw error;
    };

    this.db.on(`${COLLECTION_SITES}.beforeSave`, async (site: Model, options: HookOptions) => {
      if (site.changed('slug') && !SLUG_PATTERN.test(String(site.get('slug') ?? ''))) {
        fail(options, 'The URL name may contain lowercase letters, digits and hyphens');
      }
      if (site.changed('domains')) {
        const raw = site.get('domains');
        const domains = [
          ...new Set((Array.isArray(raw) ? raw : []).map((item) => String(item).trim().toLowerCase()).filter(Boolean)),
        ];
        for (const domain of domains) {
          if (!DOMAIN_PATTERN.test(domain)) {
            fail(options, 'Invalid domain: {{domain}}', { domain });
          }
          if (isReservedHost(domain, options.context)) {
            fail(options, 'The domain {{domain}} belongs to this app and cannot be used for a site', { domain });
          }
        }
        const others = await this.db.getRepository(COLLECTION_SITES).find({
          filter: site.get('id') ? { id: { $ne: site.get('id') } } : {},
          fields: ['id', 'domains'],
          transaction: options.transaction,
        });
        for (const other of others) {
          const taken = other.get('domains');
          const clash = domains.find((domain) => Array.isArray(taken) && taken.includes(domain));
          if (clash) {
            fail(options, 'The domain {{domain}} is already used by another site', { domain: clash });
          }
        }
        site.set('domains', domains);
      }
      if (site.changed('header') || site.changed('footer')) {
        const uses = [
          ...collectionUses(this.registry, site.get('header') as PageDocument | null),
          ...collectionUses(this.registry, site.get('footer') as PageDocument | null),
        ];
        this.checkUses(options.context, uses, (key, params) => fail(options, key, params, 403));
      }
    });
    const invalidate = () => this.siteServer?.invalidate();
    this.db.on(`${COLLECTION_SITES}.afterSave`, invalidate);
    this.db.on(`${COLLECTION_SITES}.afterDestroy`, invalidate);

    this.db.on(`${COLLECTION_PAGES}.beforeSave`, async (page: Model, options: HookOptions) => {
      if (page.changed('published') || page.changed('recordCollection')) {
        const recordCollection = String(page.get('recordCollection') ?? '');
        const uses: CollectionUse[] = [
          ...collectionUses(this.registry, page.get('published') as PageDocument | null),
          ...(recordCollection ? [{ collection: recordCollection, action: 'list' as const }] : []),
        ];
        this.checkUses(options.context, uses, (key, params) => fail(options, key, params, 403));
      }
      if (page.changed('published') || page.changed('draft')) {
        const published = page.get('status') === 'published';
        const draft = page.get('draft') as PageDocument | null;
        page.set(
          'hasChanges',
          published && contentKey(draft) !== contentKey(page.get('published') as PageDocument | null),
        );
      }
      const pagePath = String(page.get('path') ?? '');
      if (page.changed('path') && !PAGE_PATH_PATTERN.test(pagePath)) {
        fail(options, 'A page path starts with / and uses lowercase letters, digits, hyphens and :parameters');
      }
      if (page.changed('path') || page.changed('recordCollection')) {
        const dynamic = pagePath.includes(':');
        const collection = String(page.get('recordCollection') ?? '');
        if (dynamic && !readableCollection(this.db, collection)) {
          fail(options, 'A page with :parameters in its path needs a collection to show records from');
        }
        if (dynamic) {
          for (const param of pagePath.match(/:[a-zA-Z][a-zA-Z0-9_]*/g) ?? []) {
            const field = readableField(this.db, collection, param.slice(1));
            if (!field || field.association) {
              fail(options, 'The collection has no field named {{field}}', { field: param.slice(1) });
            }
          }
        }
        if (!dynamic && collection) {
          page.set('recordCollection', null);
        }
      }
    });
  }
}

export default PluginWebsiteBuilderServer;
