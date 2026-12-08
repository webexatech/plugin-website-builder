export const PLUGIN_PACKAGE = '@webexatech/plugin-website-builder';
export const NAMESPACE = PLUGIN_PACKAGE;
export const ACL_SNIPPET = 'pm.website-builder';
export const SETTINGS_KEY = 'website-builder';

export const COLLECTION_SITES = 'websiteSites';
export const COLLECTION_PAGES = 'websitePages';
export const RESOURCE_ADMIN = 'websiteBuilder';

/** Path prefix (after APP_PUBLIC_PATH) under which sites are served in path mode. */
export const SITE_PATH_PREFIX = 'site';

/** Hidden form field names used by the public form handler. */
export const FORM_BLOCK_FIELD = '__block';
export const FORM_HONEYPOT_FIELD = '__website';
export const FORM_STARTED_FIELD = '__started';

export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
export const DOMAIN_PATTERN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$|^localhost$/;
/** A page path: "/" or "/segment/:param/..." with lowercase segments. */
export const PAGE_PATH_PATTERN =
  /^\/(?:(?::[a-zA-Z][a-zA-Z0-9_]*|[a-z0-9][a-z0-9._-]*)(?:\/(?::[a-zA-Z][a-zA-Z0-9_]*|[a-z0-9][a-z0-9._-]*))*)?$/;

export const TEMPLATE_FORMAT = 'nb-website@1';
