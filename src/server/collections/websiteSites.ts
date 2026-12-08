import { defineCollection } from '@nocobase/database';

/** One website. Pages belong to a site; the site holds theme, header, footer and domain settings. */
export default defineCollection({
  name: 'websiteSites',
  dataCategory: 'system',
  migrationRules: ['overwrite', 'schema-only'],
  createdBy: true,
  updatedBy: true,
  fields: [
    { type: 'string', name: 'title' },
    /** URL segment in path mode: /site/<slug>/... */
    { type: 'string', name: 'slug', unique: true },
    /** Host names (lowercase) that serve this site at their root. */
    { type: 'json', name: 'domains', defaultValue: [] },
    { type: 'boolean', name: 'enabled', defaultValue: true },
    { type: 'json', name: 'theme', defaultValue: {} },
    /** Header and footer documents: draft (edited) and published (served). */
    { type: 'json', name: 'headerDraft' },
    { type: 'json', name: 'header' },
    { type: 'json', name: 'footerDraft' },
    { type: 'json', name: 'footer' },
    /** { titleSuffix, description, ogImage, favicon, language, noindex } */
    { type: 'json', name: 'seo', defaultValue: {} },
    { type: 'bigInt', name: 'homePageId' },
    {
      type: 'hasMany',
      name: 'pages',
      target: 'websitePages',
      foreignKey: 'siteId',
      onDelete: 'CASCADE',
    },
  ],
});
