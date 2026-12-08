import http from 'http';
import type { AddressInfo } from 'net';
import { createMockServer, MockServer } from '@nocobase/test';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PageDocument } from '../../site/types';
import PluginWebsiteBuilderServer from '../plugin';

const PACKAGE = '@webexatech/plugin-website-builder';

interface Reply {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: string;
}

describe('website server', () => {
  let app: MockServer;
  let plugin: PluginWebsiteBuilderServer;
  let server: http.Server;
  let port: number;
  let siteId: number;

  const request = (path: string, options: { method?: string; host?: string; form?: Record<string, string> } = {}) =>
    new Promise<Reply>((resolve, reject) => {
      const body = options.form ? new URLSearchParams(options.form).toString() : undefined;
      const req = http.request(
        {
          host: '127.0.0.1',
          port,
          path,
          method: options.method ?? (body ? 'POST' : 'GET'),
          headers: {
            host: options.host ?? `127.0.0.1:${port}`,
            ...(body
              ? { 'content-type': 'application/x-www-form-urlencoded', 'content-length': Buffer.byteLength(body) }
              : {}),
          },
        },
        (res) => {
          let data = '';
          res.on('data', (chunk) => (data += chunk));
          res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: data }));
        },
      );
      req.on('error', reject);
      req.end(body);
    });

  let adminAgent: Awaited<ReturnType<ReturnType<MockServer['agent']>['login']>>;
  const admin = () => adminAgent;

  const pageByPath = async (path: string) => app.db.getRepository('websitePages').findOne({ filter: { siteId, path } });

  const setDraft = async (path: string, draft: PageDocument) => {
    const page = await pageByPath(path);
    await page.update({ draft });
    await admin()
      .resource('websiteBuilder')
      .publish({ values: { pageId: page.get('id') } });
    return page.get('id') as number;
  };

  beforeEach(async () => {
    app = await createMockServer({
      acl: true,
      plugins: [
        'error-handler',
        'field-sort',
        'auth',
        'users',
        'acl',
        'data-source-manager',
        'data-source-main',
        'system-settings',
        PACKAGE,
      ],
    });
    plugin = app.pm.get(PACKAGE) as PluginWebsiteBuilderServer;
    server = http.createServer(async (req, res) => {
      const handled = await plugin.siteServer.handle(req, res);
      if (!handled) {
        res.statusCode = 599;
        res.end('not a site');
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;

    app.db.collection({
      name: 'products',
      fields: [
        { type: 'string', name: 'title' },
        { type: 'string', name: 'slug' },
        { type: 'text', name: 'description' },
        { type: 'string', name: 'secretNote' },
        { type: 'string', name: 'status' },
        { type: 'double', name: 'price' },
      ],
    });
    app.db.collection({
      name: 'enquiries',
      fields: [
        { type: 'string', name: 'name' },
        { type: 'string', name: 'email' },
        { type: 'text', name: 'message' },
        { type: 'boolean', name: 'consent' },
        { type: 'string', name: 'internalStatus' },
      ],
    });
    await app.db.sync();
    // Collections made in the UI are registered with the ACL's role strategies; these test collections are not.
    app.acl.appendStrategyResource('products');
    app.acl.appendStrategyResource('enquiries');
    adminAgent = await app.agent().login(1);

    const res = await admin()
      .resource('websiteBuilder')
      .createSite({ values: { title: 'Acme', slug: 'acme', starter: 'business', publish: true } });
    expect(res.status).toBe(200);
    siteId = res.body.data.id;
  });

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    await app.destroy();
  });

  it('serves the published home page with header, footer, SEO tags and a strict CSP', async () => {
    const reply = await request('/site/acme/');
    expect(reply.status).toBe(200);
    expect(reply.headers['content-type']).toContain('text/html');
    expect(reply.headers['content-security-policy']).toContain("script-src 'none'");
    expect(reply.body).toContain('<title>Home</title>');
    expect(reply.body).toContain('A headline that says what you do');
    expect(reply.body).toMatch(/href="\/site\/acme\/about"/);
    expect(reply.body).toContain('rel="canonical"');
    expect(reply.body).not.toContain('<script');
  });

  it('redirects the bare site path, returns 404 for unknown pages and ignores other paths', async () => {
    expect((await request('/site/acme')).status).toBe(301);
    const missing = await request('/site/acme/nope');
    expect(missing.status).toBe(404);
    expect(missing.body).toContain('href="/site/acme/"');
    expect((await request('/site/unknown/')).status).toBe(599);
    expect((await request('/admin')).status).toBe(599);
  });

  it('flags draft edits as unpublished changes until the page is published again', async () => {
    const page = await pageByPath('/about');
    expect(page.get('hasChanges')).toBe(false);
    // The editor saves what it was given, normalised (root props, zones): that is not a change.
    const same = page.get('published') as PageDocument;
    await page.update({ draft: { root: { props: {} }, zones: {}, content: same.content } });
    expect(page.get('hasChanges')).toBe(false);
    await page.update({ draft: { root: {}, content: [{ type: 'Heading', props: { id: 'Heading-1', text: 'New' } }] } });
    expect(page.get('hasChanges')).toBe(true);
    expect((await request('/site/acme/about')).body).not.toContain('>New<');
    await admin()
      .resource('websiteBuilder')
      .publish({ values: { pageId: page.get('id') } });
    await page.reload();
    expect(page.get('hasChanges')).toBe(false);
    expect((await request('/site/acme/about')).body).toContain('>New<');
  });

  it('leaves an unconfigured form off the public page', async () => {
    await setDraft('/contact', {
      root: {},
      content: [{ type: 'Form', props: { id: 'Form-1', collection: '', fields: [] } }],
    });
    const page = await request('/site/acme/contact');
    expect(page.status).toBe(200);
    expect(page.body).not.toContain('<form');
  });

  it('hides draft-only pages and disabled sites', async () => {
    await app.db.getRepository('websitePages').create({ values: { siteId, title: 'Draft', path: '/draft' } });
    expect((await request('/site/acme/draft')).status).toBe(404);
    await app.db.getRepository('websiteSites').update({ filterByTk: siteId, values: { enabled: false } });
    expect((await request('/site/acme/')).status).toBe(599);
  });

  it('serves a site on its custom domain, with robots.txt and a sitemap', async () => {
    await admin()
      .resource('websiteSites')
      .update({ filterByTk: siteId, values: { domains: ['WWW.Acme.Test'] } });
    const home = await request('/', { host: 'www.acme.test' });
    expect(home.status).toBe(200);
    expect(home.body).toMatch(/href="\/about"/);
    expect((await request('/api/app:getInfo', { host: 'www.acme.test' })).status).toBe(599);
    expect((await request('/robots.txt', { host: 'www.acme.test' })).body).toContain(
      'Sitemap: http://www.acme.test/sitemap.xml',
    );
    const sitemap = await request('/sitemap.xml', { host: 'www.acme.test' });
    expect(sitemap.body).toContain('<loc>http://www.acme.test/about</loc>');
  });

  it('validates slugs, domains and page paths', async () => {
    const bad = await admin()
      .resource('websiteSites')
      .create({ values: { title: 'X', slug: 'Bad Slug' } });
    expect(bad.status).toBe(400);
    await admin()
      .resource('websiteSites')
      .update({ filterByTk: siteId, values: { domains: ['shop.test'] } });
    const other = await admin()
      .resource('websiteBuilder')
      .createSite({ values: { title: 'Other', slug: 'other' } });
    const clash = await admin()
      .resource('websiteSites')
      .update({ filterByTk: other.body.data.id, values: { domains: ['shop.test'] } });
    expect(clash.status).toBe(400);
    const dynamic = await admin()
      .resource('websitePages')
      .create({ values: { siteId, title: 'P', path: '/p/:slug' } });
    expect(dynamic.status).toBe(400);
    const badPath = await admin()
      .resource('websitePages')
      .create({ values: { siteId, title: 'P', path: 'no-slash' } });
    expect(badPath.status).toBe(400);
  });

  it('refuses domains that belong to the app itself', async () => {
    const saved = process.env.APP_URL;
    process.env.APP_URL = 'https://admin.example.com';
    try {
      for (const domain of ['localhost', 'admin.example.com']) {
        const res = await admin()
          .resource('websiteSites')
          .update({ filterByTk: siteId, values: { domains: [domain] } });
        expect(res.status).toBe(400);
      }
    } finally {
      process.env.APP_URL = saved;
    }
  });

  describe('collection access of the publisher', () => {
    const productList = { type: 'CollectionList', props: { id: 'l', collection: 'products', titleField: 'title' } };
    let editor: typeof adminAgent;
    let pageId: number;

    beforeEach(async () => {
      await app.db.getRepository('roles').create({
        values: { name: 'siteEditor', snippets: ['pm.website-builder'], strategy: { actions: [] } },
      });
      const user = await app.db
        .getRepository('users')
        .create({ values: { username: 'site-editor', roles: ['siteEditor'] } });
      editor = await app.agent().login(user, 'siteEditor');
      const page = await pageByPath('/services');
      pageId = page.get('id') as number;
      await page.update({ draft: { root: {}, content: [productList] } });
    });

    it('refuses to publish records the role cannot read', async () => {
      const publish = await editor.resource('websiteBuilder').publish({ values: { pageId } });
      expect(publish.status).toBe(403);
      const direct = await editor.resource('websitePages').update({
        filterByTk: pageId,
        values: { published: { root: {}, content: [productList] } },
      });
      expect(direct.status).toBe(403);
      const preview = await editor.resource('websiteBuilder').loadBlock({ values: { pageId, block: productList } });
      expect(preview.status).toBe(403);
      const collections = await editor.resource('websiteBuilder').collections();
      expect(collections.body.data.map((c: { name: string }) => c.name)).not.toContain('products');
    });

    it('refuses forms that save into a collection the role cannot write', async () => {
      const page = await pageByPath('/services');
      await page.update({
        draft: { root: {}, content: [{ type: 'Form', props: { id: 'f', collection: 'enquiries', fields: [] } }] },
      });
      const publish = await editor.resource('websiteBuilder').publish({ values: { pageId } });
      expect(publish.status).toBe(403);
    });

    it('publishes once the role may read the collection', async () => {
      await app.db
        .getRepository('roles')
        .update({ filterByTk: 'siteEditor', values: { strategy: { actions: ['view'] } } });
      const publish = await editor.resource('websiteBuilder').publish({ values: { pageId } });
      expect(publish.status).toBe(200);
      const collections = await editor.resource('websiteBuilder').collections();
      expect(collections.body.data.map((c: { name: string }) => c.name)).toContain('products');
    });
  });

  it('keeps admin actions away from anonymous visitors', async () => {
    const page = await pageByPath('/');
    const res = await app
      .agent()
      .resource('websiteBuilder')
      .publish({ values: { pageId: page.get('id') } });
    expect([401, 403]).toContain(res.status);
  });

  it('lists collection records and renders dynamic detail pages without leaking other fields', async () => {
    await app.db.getRepository('products').create({
      values: [
        {
          title: 'Blue cup',
          slug: 'blue-cup',
          description: 'A cup.',
          secretNote: 'cost 2',
          status: 'active',
          price: 10,
        },
        { title: 'Old cup', slug: 'old-cup', description: 'Gone.', secretNote: 'x', status: 'archived', price: 5 },
      ],
    });
    const detail = await admin()
      .resource('websitePages')
      .create({ values: { siteId, title: 'Product', path: '/products/:slug', recordCollection: 'products' } });
    expect(detail.status).toBe(200);
    const detailId = detail.body.data.id;
    await setDraft('/products/:slug', {
      root: {},
      content: [
        { type: 'RecordField', props: { id: 'rf1', field: 'title', display: 'h1' } },
        { type: 'RecordField', props: { id: 'rf2', field: 'price', display: 'pair', label: 'Price' } },
      ],
    });
    await setDraft('/services', {
      root: {},
      content: [
        {
          type: 'CollectionList',
          props: {
            id: 'list1',
            collection: 'products',
            titleField: 'title',
            textField: 'description',
            detailPageId: detailId,
            filters: [{ field: 'status', operator: 'eq', value: 'active' }],
          },
        },
      ],
    });
    const list = await request('/site/acme/services');
    expect(list.status).toBe(200);
    expect(list.body).toContain('Blue cup');
    expect(list.body).not.toContain('Old cup');
    expect(list.body).not.toContain('cost 2');
    expect(list.body).toContain('href="/site/acme/products/blue-cup"');

    const page = await request('/site/acme/products/blue-cup');
    expect(page.status).toBe(200);
    expect(page.body).toContain('<h1 class="wb-align-left">Blue cup</h1>');
    expect(page.body).toContain('<dd>10</dd>');
    expect((await request('/site/acme/products/nothing')).status).toBe(404);
  });

  it('gives the editor the same block data the public page uses', async () => {
    await app.db.getRepository('products').create({ values: [{ title: 'Bolt' }, { title: 'Nut' }] });
    const page = await pageByPath('/');
    const res = await admin()
      .resource('websiteBuilder')
      .loadBlock({
        values: {
          siteId,
          pageId: page.get('id'),
          block: {
            id: 'CollectionList-1',
            type: 'CollectionList',
            props: { collection: 'products', titleField: 'title' },
          },
        },
      });
    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(2);
    expect(res.body.data.items.map((item: { title: string }) => item.title).sort()).toEqual(['Bolt', 'Nut']);
  });

  it('refuses to list blocked collections', async () => {
    await setDraft('/services', {
      root: {},
      content: [{ type: 'CollectionList', props: { id: 'l', collection: 'users', titleField: 'email' } }],
    });
    const reply = await request('/site/acme/services');
    expect(reply.status).toBe(200);
    const root = await app.db.getRepository('users').findOne({ filterByTk: 1 });
    expect(root.get('email')).toBeTruthy();
    expect(reply.body).not.toContain(root.get('email'));
  });

  describe('forms', () => {
    let pageId: number;
    const formBlock = {
      type: 'Form',
      props: {
        id: 'Form-1',
        collection: 'enquiries',
        fields: [
          { name: 'name', label: 'Name', kind: 'text', required: true },
          { name: 'email', label: 'Email', kind: 'email', required: true },
          { name: 'message', label: 'Message', kind: 'textarea', required: false },
          { name: 'consent', label: 'I agree', kind: 'checkbox', required: true },
        ],
        successMessage: 'Thanks, got it.',
      },
    };
    const token = () => plugin.siteServer.tokens.issue(pageId, 'Form-1', Date.now() - 5000);

    beforeEach(async () => {
      pageId = await setDraft('/contact', { root: {}, content: [formBlock] });
    });

    it('renders the form with a token and stores valid submissions, ignoring extra fields', async () => {
      const page = await request('/site/acme/contact');
      expect(page.body).toContain('name="__block" value="Form-1"');
      expect(page.body).toMatch(/name="__started" value="\d+\.[\w-]+"/);

      const reply = await request('/site/acme/contact', {
        form: {
          __block: 'Form-1',
          __started: token(),
          name: 'Ann',
          email: 'ann@example.com',
          message: 'Hello',
          consent: '1',
          internalStatus: 'approved',
        },
      });
      expect(reply.status).toBe(303);
      expect(reply.headers.location).toBe('/site/acme/contact?submitted=Form-1#form-Form-1');
      const rows = await app.db.getRepository('enquiries').find();
      expect(rows).toHaveLength(1);
      expect(rows[0].get('name')).toBe('Ann');
      expect(rows[0].get('consent')).toBe(true);
      expect(rows[0].get('internalStatus')).toBeNull();

      const thanks = await request(reply.headers.location as string);
      expect(thanks.body).toContain('Thanks, got it.');
    });

    it('shows errors for missing and invalid values and keeps what was typed', async () => {
      const reply = await request('/site/acme/contact', {
        form: { __block: 'Form-1', __started: token(), name: 'Ann <b>', email: 'nope' },
      });
      expect(reply.status).toBe(422);
      expect(reply.body).toContain('aria-invalid="true"');
      expect(reply.body).toContain('value="Ann &lt;b&gt;"');
      expect(await app.db.getRepository('enquiries').count()).toBe(0);
    });

    it('drops spam silently and rejects forged tokens and unknown blocks', async () => {
      const honeypot = await request('/site/acme/contact', {
        form: {
          __block: 'Form-1',
          __started: token(),
          __website: 'http://spam',
          name: 'a',
          email: 'a@b.co',
          consent: '1',
        },
      });
      expect(honeypot.status).toBe(303);
      const fast = await request('/site/acme/contact', {
        form: {
          __block: 'Form-1',
          __started: plugin.siteServer.tokens.issue(pageId, 'Form-1'),
          name: 'a',
          email: 'a@b.co',
          consent: '1',
        },
      });
      expect(fast.status).toBe(303);
      const forged = await request('/site/acme/contact', {
        form: { __block: 'Form-1', __started: '1.forged', name: 'a', email: 'a@b.co', consent: '1' },
      });
      expect(forged.status).toBe(422);
      const unknown = await request('/site/acme/contact', { form: { __block: 'Nope', __started: token() } });
      expect(unknown.status).toBe(400);
      expect(await app.db.getRepository('enquiries').count()).toBe(0);
    });

    it('rate-limits a visitor', async () => {
      let last: Reply | null = null;
      for (let i = 0; i < 11; i++) {
        last = await request('/site/acme/contact', {
          form: { __block: 'Form-1', __started: token(), name: `n${i}`, email: 'a@b.co', consent: '1' },
        });
      }
      expect(last?.status).toBe(422);
      expect(await app.db.getRepository('enquiries').count()).toBe(10);
    });
  });

  it('exports a site and imports it as a copy with page links rewired', async () => {
    const exported = await admin().resource('websiteBuilder').exportSite({ filterByTk: siteId });
    expect(exported.body.data.format).toBe('nb-website@1');
    const imported = await admin()
      .resource('websiteBuilder')
      .importSite({ values: { template: exported.body.data, title: 'Copy', slug: 'copy', publish: true } });
    expect(imported.status).toBe(200);
    const reply = await request('/site/copy/');
    expect(reply.status).toBe(200);
    expect(reply.body).toMatch(/href="\/site\/copy\/about"/);

    const broken = await admin()
      .resource('websiteBuilder')
      .importSite({
        values: {
          template: {
            ...exported.body.data,
            pages: [
              { ref: 1, title: 'x', path: '/', document: { root: {}, content: [{ type: 'acme.Nope', props: {} }] } },
            ],
          },
          title: 'Broken',
          slug: 'broken',
        },
      });
    expect(broken.status).toBe(400);
  });
});
