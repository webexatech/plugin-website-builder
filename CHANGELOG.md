# Changelog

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
- Publishing checks the publisher's own permissions on the collections a page lists or a form writes to.
- English and Simplified Chinese.
