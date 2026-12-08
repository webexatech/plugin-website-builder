import fs from 'fs';
import http from 'http';
import type { AddressInfo } from 'net';
import os from 'os';
import path from 'path';
import { deflateSync } from 'zlib';
import { createMockServer, MockServer } from '@nocobase/test';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import PluginWebsiteBuilderServer from '../plugin';

const PACKAGE = '@webexatech/plugin-website-builder';

/** A valid 1×1 PNG, built here so the repository needs no binary fixture. */
function tinyPng() {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    return c >>> 0;
  });
  const crc = (buffer: Buffer) => {
    let c = 0xffffffff;
    for (const byte of buffer) {
      c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0);
  header.writeUInt32BE(1, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.from([0, 37, 99, 235]))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

describe('website media', () => {
  let app: MockServer;
  let plugin: PluginWebsiteBuilderServer;
  let server: http.Server;
  let port: number;
  let folder: string;

  const getPage = (pagePath: string) =>
    new Promise<string>((resolve, reject) => {
      http
        .get({ host: '127.0.0.1', port, path: pagePath }, (res) => {
          let data = '';
          res.on('data', (chunk) => (data += chunk));
          res.on('end', () => resolve(data));
        })
        .on('error', reject);
    });

  const upload = async (agent: ReturnType<MockServer['agent']>, name: string, content: Buffer | string) => {
    const file = path.join(folder, name);
    fs.writeFileSync(file, content);
    const res = await agent.resource('attachments').create({ file });
    expect(res.status).toBe(200);
    return res.body.data as { id: number; url: string };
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
        'file-manager',
        'system-settings',
        PACKAGE,
      ],
    });
    plugin = app.pm.get(PACKAGE) as PluginWebsiteBuilderServer;
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-media-'));
    server = http.createServer(async (req, res) => {
      if (!(await plugin.siteServer.handle(req, res))) {
        res.statusCode = 599;
        res.end();
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;
  });

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    await app.destroy();
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it('gives editor uploads a public URL that anonymous visitors can open, and nothing else', async () => {
    const admin = await app.agent().login(1);
    const image = await upload(admin, 'logo.png', tinyPng());
    const text = await upload(admin, 'notes.txt', 'private');

    const signed = await admin.resource('websiteBuilder').mediaUrl({ values: { attachmentId: image.id } });
    expect(signed.status).toBe(200);
    const url: string = signed.body.data.url;
    expect(url).toMatch(new RegExp(`/websiteBuilder:media/${image.id}\\?s=`));

    const visitor = app.agent();
    const opened = await visitor.get(url);
    expect(opened.status).toBe(200);
    expect(opened.headers['content-type']).toBe('image/png');
    expect(opened.headers['content-security-policy']).toContain('sandbox');
    expect(opened.headers['x-content-type-options']).toBe('nosniff');

    expect((await visitor.get(url.replace(/s=./, 's=x'))).status).toBe(404);
    expect((await visitor.get(url.replace(`media/${image.id}`, `media/${text.id}`))).status).toBe(404);
    // The storage URL itself stays private.
    expect((await visitor.get(image.url)).status).not.toBe(200);

    const refused = await admin.resource('websiteBuilder').mediaUrl({ values: { attachmentId: text.id } });
    expect(refused.status).toBe(400);
  });

  it('signs only images the current user uploaded', async () => {
    const admin = await app.agent().login(1);
    const image = await upload(admin, 'photo.png', tinyPng());
    const user = await app.db.getRepository('users').create({ values: { username: 'editor', roles: ['admin'] } });
    const editor = await app.agent().login(user);
    const res = await editor.resource('websiteBuilder').mediaUrl({ values: { attachmentId: image.id } });
    expect(res.status).toBe(400);
  });

  it('shows image fields of records on public pages through signed URLs', async () => {
    app.db.collection({
      name: 'gallery',
      fields: [
        { type: 'string', name: 'title' },
        { type: 'belongsToMany', name: 'photos', target: 'attachments', through: 'galleryPhotos' },
      ],
    });
    await app.db.sync();
    const admin = await app.agent().login(1);
    const image = await upload(admin, 'part.png', tinyPng());
    const text = await upload(admin, 'secret.txt', 'private');
    await app.db.getRepository('gallery').create({ values: { title: 'Gear', photos: [image.id, text.id] } });

    const created = await admin
      .resource('websiteBuilder')
      .createSite({ values: { title: 'Shop', slug: 'shop', starter: 'blank', publish: true } });
    const page = await app.db
      .getRepository('websitePages')
      .findOne({ filter: { siteId: created.body.data.id, path: '/' } });
    await page.update({
      draft: {
        root: {},
        content: [
          {
            type: 'CollectionList',
            props: { id: 'CollectionList-1', collection: 'gallery', titleField: 'title', imageField: 'photos' },
          },
        ],
      },
    });
    await admin.resource('websiteBuilder').publish({ values: { pageId: page.get('id') } });

    const html = await getPage('/site/shop/');
    expect(html).toContain('Gear');
    const src = html.match(/<img src="([^"]+)"/)?.[1]?.replace(/&amp;/g, '&');
    expect(src).toMatch(new RegExp(`/websiteBuilder:media/${image.id}\\?s=`));
    expect(html).not.toContain('/files/');
    expect((await app.agent().get(src)).status).toBe(200);
  });
});
