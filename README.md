# Website builder for NocoBase

Build public websites inside NocoBase with a drag-and-drop editor (built on [Puck](https://github.com/puckeditor/puck), MIT). One app can run several sites, each on its own path (`/site/<name>/`) and on any number of custom domains. Pages are rendered on the server as plain HTML with no JavaScript, so they load fast and search engines can read them. Pages can list records from your collections, show one record per URL, and use forms that save into a collection.

![A public site built with the plugin](https://raw.githubusercontent.com/webexatech/plugin-website-builder/main/docs/screenshots/site-home.png)

![The editor](https://raw.githubusercontent.com/webexatech/plugin-website-builder/main/docs/screenshots/editor.png)

## Features

- **Several sites per app.** Each site has its own pages, header, footer, theme, SEO settings and domains.
- **Visual editor** in the v1 and the v2 admin. Drag blocks in, edit them in the side panel, and preview on phone, tablet and desktop widths. Changes are saved as a draft as you type; visitors see nothing until you click **Publish**. The pages list shows which published pages have unpublished changes.
- **Blocks**
  - Layout: Section (with background image and overlay), Columns, Grid, Spacer, Divider
  - Content: Heading, Text (rich text), Image, Buttons, Video (YouTube or Vimeo), Icon list, Card
  - Marketing sections: Hero, Features / services, Testimonials, Pricing table, FAQ, Call to action, Logo cloud, Stats
  - Navigation (header and footer only): Navigation bar with a mobile menu, Footer
  - Data: Collection list (filter, sort, pagination, link to a detail page) and Record field
  - Forms: Form that saves submissions into a collection you choose
- **Collection-driven pages.** A page path such as `/products/:slug` shows one record of a collection per URL. Its title and description may use `{{field}}` placeholders.
- **Images that work for visitors.** Images uploaded in the editor and image (attachment) fields of your records are served to anonymous visitors through signed links, while the rest of your files stay private.
- **Forms without JavaScript.** Submissions are posted to the server, checked (required fields, types, allowed fields only), saved, and answered with a redirect. Spam protection: a signed token, a minimum fill time, a hidden honeypot field and a rate limit per visitor.
- **Themes.** Colours, fonts (a fixed list of Google Fonts), corner radius, page width and base text size, with a live preview.
- **SEO.** Title, description, canonical URL, Open Graph and Twitter tags, `noindex`, `sitemap.xml`, and `robots.txt` on custom domains.
- **Starters, export and import.** Start from a blank site or a four-page business site. Export a site as a JSON template and import it as a new site; links between pages are rewired.
- **Extensible.** Other plugins can add blocks to the shared block registry (see below).
- English and Simplified Chinese.

## Requirements

- NocoBase 2.x.

## Install

```bash
yarn pm add @webexatech/plugin-website-builder
yarn pm enable @webexatech/plugin-website-builder
```

Then open **Settings → Websites**. Before visitors can reach a site, set up your reverse proxy as described under [Hosting](#hosting).

## Guides

### 1. Create your first site

1. Open **Settings → Websites** and click **New site**.
2. Enter a site name. The URL name is filled in for you (`acme` gives `/site/acme/`).
3. Choose **Business website** to start with Home, About, Services and Contact pages, or **Blank site**.
4. Click **Create**. The starter pages are published straight away, so **View site** works at once.

![The list of sites](https://raw.githubusercontent.com/webexatech/plugin-website-builder/main/docs/screenshots/admin-sites.png)

Click a site to manage it. The **Pages** tab lists its pages and their status: *Draft* (never published), *Published*, or *Unpublished changes*.

![A site's pages](https://raw.githubusercontent.com/webexatech/plugin-website-builder/main/docs/screenshots/admin-pages.png)

### 2. Edit and publish a page

1. On the **Pages** tab, click **Edit content**.
2. Drag blocks from the left panel onto the page, or click a block on the page to change it in the right panel. Use the icons above the page to preview phone, tablet and desktop widths.
3. Your changes are saved as a draft as you type (the tag at the top says *Draft saved*). Press Ctrl+S (⌘S on a Mac) to save at once.
4. Click **Publish** when the page is ready. Visitors only ever see the published version.

The header and footer are shared by every page of a site. Edit them with **Edit header** and **Edit footer**, and publish them the same way.

### 3. Set the look: theme, fonts and SEO

- **Theme** tab: colours, heading and body fonts, corner radius, page width and text size. The preview on the right updates as you change them, and the whole site follows.
- **Settings** tab: the site's custom domains, its search engine and sharing details, the site language, and *Hide the whole site from search engines* (`noindex`).
- **Settings** on a page row: the page's title and path, its title and description for search engines, and *Hide from search engines*.

![The theme settings](https://raw.githubusercontent.com/webexatech/plugin-website-builder/main/docs/screenshots/admin-theme.png)

### 4. Add a contact or enquiry form

1. Create a collection for the submissions under **Data sources**, for example *Enquiries* with the fields name, email, phone and message.
2. Open the contact page in the editor and drag a **Form** block onto it.
3. In **Save submissions to collection**, choose *Enquiries*.
4. Under **Fields**, add one entry per input. For each, pick the collection field it fills, then set its label, input type (text, email, phone, long text, number, date, dropdown or checkbox), whether it is required, and its width.
5. Set the button label and the message shown after sending, then publish.

![Setting up a form](https://raw.githubusercontent.com/webexatech/plugin-website-builder/main/docs/screenshots/editor-form.png)

Submissions appear as records in your collection, so you can show them in a table, assign them, or start a workflow (for example, an email to your sales team) when a record is created. A form only writes the fields you added to it.

![The published form](https://raw.githubusercontent.com/webexatech/plugin-website-builder/main/docs/screenshots/site-contact-form.png)

### 5. Show records: a product catalogue with detail pages

1. Make sure your collection has a field that can identify a record in a URL, such as *slug*, and an image field if you want pictures.
2. **Detail page.** Click **New page**, give it the path `/products/:slug`, and choose your collection under **Show records from**. `:slug` is matched against the record's `slug` field. In the editor, add **Record field** blocks for the image, title, price and description. Set the page's title to `{{title}} | Your company` so every product gets its own title.
3. **List page.** Create a page `/products` and add a **Collection list** block. Choose the collection, the title, description, image and extra fields (for example the price), the detail page from step 2, and optionally filters and a sort order.
4. Publish both pages. New records appear on the site as soon as they are added to the collection; you do not need to publish again.

![Setting up a collection list](https://raw.githubusercontent.com/webexatech/plugin-website-builder/main/docs/screenshots/editor-collection-list.png)

| List page | Detail page |
| --- | --- |
| ![Products list](https://raw.githubusercontent.com/webexatech/plugin-website-builder/main/docs/screenshots/site-products.png) | ![Product detail](https://raw.githubusercontent.com/webexatech/plugin-website-builder/main/docs/screenshots/site-product-detail.png) |

Pages work on phones without any extra setup:

<img src="https://raw.githubusercontent.com/webexatech/plugin-website-builder/main/docs/screenshots/site-mobile.png" alt="The products page on a phone" width="320">

### 6. Use your own domain

1. Point the domain's DNS (an A or CNAME record) at your NocoBase server.
2. Add the domain on the site's **Settings** tab, for example `www.example.com`.
3. Add a server block for it to your reverse proxy. The **Hosting** tab shows the exact snippet with your domains filled in (see [Hosting](#hosting)).
4. Add HTTPS the way you do for your other sites, for example with Certbot.

The same site stays available on `/site/<name>/` too.

![The hosting tab](https://raw.githubusercontent.com/webexatech/plugin-website-builder/main/docs/screenshots/admin-hosting.png)

### 7. Copy a site to another app

Click **Export** next to a site to download it as a JSON file. In another app (or the same one), click **Import**, choose the file, and give the copy a name and URL name. Pages, header, footer, theme and SEO settings are copied, and links between pages are rewired. Records and uploaded files are not included.

## Hosting

The NocoBase server answers site requests itself. Your reverse proxy has to send them to it.

**Path mode (`/site/<name>/`).** The NocoBase Docker image's nginx sends unknown paths to the admin app. Add this to the server block that serves NocoBase (replace `13000` with your app port):

```nginx
location ^~ /site/ {
    proxy_pass http://127.0.0.1:13000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

**Custom domains.** Add a server block per site:

```nginx
server {
    listen 80;
    server_name www.example.com example.com;
    location / {
        proxy_pass http://127.0.0.1:13000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

On a custom domain, `/api` and the other NocoBase paths still go to NocoBase, so images keep working.

In development, the client dev server (port 13000) only forwards `/api`, so open sites on the API port instead, for example `http://localhost:13001/site/<name>/`.

## Data and security

- Pages can read any collection **except** the plugin's own, `users`, `roles`, file collections, hidden collections and other system collections. Password fields, fields whose names look sensitive (token, secret, password and the like) and hidden fields are never sent. Linked records are reduced to their title fields.
- Images reach visitors through links signed with the app key (`APP_KEY`): images uploaded in the editor (only by the person who uploaded them) and image fields of records a page shows. Other files cannot be opened by guessing links. If you change `APP_KEY`, upload the editor's images again.
- Only the fields a published Form block lists are written; anything else in the request is ignored.
- Rich text is sanitized on the server with a fixed allowlist. Links and image URLs must be `http(s)`, `mailto`, `tel` or site-relative.
- Pages are served with a strict Content Security Policy (`script-src 'none'`).
- Admin actions use the ACL snippet `pm.website-builder`. Give it to the roles that may manage websites.
- Publishing makes data public, so it follows the publisher's own permissions: a page, header or footer that lists records of a collection can only be published by a role that may view all its records and fields (no data scope such as "own records", no field limits), and a form only by a role that may create records in its collection with no field limits. The editor only offers collections the user may view.
- Custom domains cannot be `localhost`, an IP address, or the app's own host name (the admin's address, `APP_URL` or `API_BASE_URL`).
- Form rate limits use the visitor's address. `X-Forwarded-For` is only trusted when the request comes from a proxy on the same machine or a private network, and only its last entry is used, so put NocoBase behind exactly one proxy that appends that header.

## Adding blocks from another plugin

A block is one definition shared by the server (which renders the public page) and the editor. Put it in a module that both sides import, and register it in both `load()` methods:

```tsx
import { blockRegistry, type BlockDefinition } from '@webexatech/plugin-website-builder/client-v2';

export const Banner: BlockDefinition<{ text: string }> = {
  type: 'acme.Banner', // "<namespace>.<Name>" for third-party blocks
  version: 1,
  label: 'Banner',
  category: 'marketing',
  fields: { text: { type: 'text', label: 'Text' } },
  defaultProps: { text: 'Hello' },
  css: '.acme-banner{padding:24px;text-align:center}',
  render: ({ props }) => <div className="acme-banner">{props.text}</div>,
};

blockRegistry.register(Banner);
```

On the server, import `blockRegistry` from `@webexatech/plugin-website-builder` instead. Blocks render on the server, so they must not use browser APIs or antd. When a block's props change shape, raise `version` and add `migrate`; saved pages are upgraded when they are opened or rendered. A block can load data on the server with `load` and read it with `useSite().useBlockData()`.

## Limitations

- Sites are served by the main app only, not by sub-apps of the multi-app manager.
- Records of collection-driven pages are not listed in `sitemap.xml`.
- The editor's own interface (Puck) is in English.

## License

Apache-2.0. Copyright Webexa Technologies LLP.
