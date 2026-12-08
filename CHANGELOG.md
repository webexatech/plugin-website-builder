# Changelog

## 0.1.1

Security fixes.

- Publishing follows the publisher's own permissions: listing records needs view access to all records and fields of the collection, and a form needs unrestricted create access. This also covers direct record updates, the editor's block preview and its collection picker.
- Pages can no longer read file, hidden or system collections.
- Form rate limits only trust `X-Forwarded-For` from a proxy on the same machine or a private network, and use its last entry.
- Sites cannot claim `localhost`, IP addresses or the app's own host name as a custom domain.

## 0.1.0

First release.

- Several sites per app, each on `/site/<name>/` and on custom domains.
- Drag-and-drop editor (Puck) in the v1 and v2 admin, with draft autosave, publish, and a "unpublished changes" status per page.
- Layout, content, marketing, navigation, data and form blocks.
- Pages rendered on the server with no JavaScript; strict Content Security Policy.
- Collection-driven pages (`/products/:slug`) and collection lists with filters, sorting and pagination.
- Images for anonymous visitors through signed links (editor uploads and attachment fields of records), while other files stay private.
- Forms that save into a collection, with signed tokens, honeypot, minimum fill time and rate limiting.
- Themes, SEO tags, `sitemap.xml` and `robots.txt`.
- Blank and business starters; site export and import.
- English and Simplified Chinese.
