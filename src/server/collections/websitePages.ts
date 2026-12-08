import { defineCollection } from '@nocobase/database';

/** A page of a site. `draft` is what the editor saves; `published` is what visitors see. */
export default defineCollection({
  name: 'websitePages',
  dataCategory: 'system',
  migrationRules: ['overwrite', 'schema-only'],
  createdBy: true,
  updatedBy: true,
  sortable: true,
  indexes: [{ unique: true, fields: ['siteId', 'path'] }],
  fields: [
    { type: 'string', name: 'title' },
    /** "/", "/about" or a dynamic path such as "/products/:slug". */
    { type: 'string', name: 'path' },
    { type: 'json', name: 'draft' },
    { type: 'json', name: 'published' },
    { type: 'date', name: 'publishedAt' },
    /** "draft" (never published) or "published". */
    { type: 'string', name: 'status', defaultValue: 'draft' },
    /** True while the draft has edits that are not published yet. */
    { type: 'boolean', name: 'hasChanges', defaultValue: false },
    /** { title, description, ogImage, noindex }. Titles of dynamic pages may use {{field}} placeholders. */
    { type: 'json', name: 'seo', defaultValue: {} },
    /** Collection whose records a dynamic page shows; `:params` in the path match its fields. */
    { type: 'string', name: 'recordCollection' },
    { type: 'boolean', name: 'showInSitemap', defaultValue: true },
    {
      type: 'belongsTo',
      name: 'site',
      target: 'websiteSites',
      foreignKey: 'siteId',
      onDelete: 'CASCADE',
    },
  ],
});
