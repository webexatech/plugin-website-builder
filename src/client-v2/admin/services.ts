import type { PageDocument } from '../../site/types';

/** What the admin pages need from the host app; the v1 and v2 settings pages each provide it. */
export interface Services {
  request(config: {
    url: string;
    method?: 'get' | 'post';
    params?: Record<string, unknown>;
    data?: unknown;
    headers?: Record<string, string>;
  }): Promise<unknown>;
}

export interface SiteRecord {
  id: number;
  title: string;
  slug: string;
  domains: string[];
  enabled: boolean;
  theme: unknown;
  seo: {
    titleSuffix?: string;
    description?: string;
    ogImage?: string;
    favicon?: string;
    language?: string;
    noindex?: boolean;
  };
  headerDraft: PageDocument | null;
  footerDraft: PageDocument | null;
  header: PageDocument | null;
  footer: PageDocument | null;
}

export interface PageRecord {
  id: number;
  siteId: number;
  title: string;
  path: string;
  status: 'draft' | 'published';
  hasChanges?: boolean;
  publishedAt: string | null;
  updatedAt: string;
  draft: PageDocument | null;
  recordCollection: string | null;
  showInSitemap: boolean;
  seo: { title?: string; description?: string; ogImage?: string; noindex?: boolean };
}

export interface CollectionInfo {
  name: string;
  title: string;
  fields: { name: string; title: string; type: string; interface?: string; association: boolean; writable: boolean }[];
}

export interface BuilderInfo {
  sitePathPrefix: string;
  starters: string[];
  blocks: Record<string, number>;
}

export function unwrap<T>(response: unknown): T {
  return (response as { data?: { data?: T } })?.data?.data as T;
}

/** Field titles are often `{{t("Name")}}` templates; take the inner key so it can be translated. */
export function titleKey(title: unknown, fallback: string) {
  if (typeof title !== 'string' || !title.trim()) {
    return fallback;
  }
  const match = /^\{\{\s*t\(\s*["'](.+?)["']\s*(?:,[^)]*)?\)\s*\}\}$/.exec(title.trim());
  return match ? match[1] : title;
}

export function createApi(services: Services) {
  const call = async <T>(
    url: string,
    options: { method?: 'get' | 'post'; params?: Record<string, unknown>; data?: unknown } = {},
  ) =>
    unwrap<T>(
      await services.request({ url, method: options.method ?? 'post', params: options.params, data: options.data }),
    );
  return {
    info: () => call<BuilderInfo>('websiteBuilder:info', { method: 'get' }),
    collections: () => call<CollectionInfo[]>('websiteBuilder:collections', { method: 'get' }),
    listSites: () =>
      call<SiteRecord[]>('websiteSites:list', { method: 'get', params: { paginate: false, sort: ['id'] } }),
    getSite: (id: number) => call<SiteRecord>('websiteSites:get', { method: 'get', params: { filterByTk: id } }),
    updateSite: (id: number, values: Partial<SiteRecord>) =>
      call<SiteRecord>('websiteSites:update', { params: { filterByTk: id }, data: values }),
    destroySite: (id: number) => call('websiteSites:destroy', { params: { filterByTk: id } }),
    createSite: (values: { title: string; slug: string; starter: string; publish?: boolean }) =>
      call<{ id: number; slug: string }>('websiteBuilder:createSite', { data: values }),
    exportSite: (id: number) => call<unknown>('websiteBuilder:exportSite', { params: { filterByTk: id } }),
    importSite: (values: { template: unknown; title: string; slug: string }) =>
      call<{ id: number; slug: string }>('websiteBuilder:importSite', { data: values }),
    listPages: (siteId: number) =>
      call<PageRecord[]>('websitePages:list', {
        method: 'get',
        params: {
          paginate: false,
          filter: { siteId },
          sort: ['sort', 'id'],
          fields: [
            'id',
            'siteId',
            'title',
            'path',
            'status',
            'hasChanges',
            'publishedAt',
            'updatedAt',
            'recordCollection',
            'showInSitemap',
            'seo',
          ],
        },
      }),
    getPage: (id: number) => call<PageRecord>('websitePages:get', { method: 'get', params: { filterByTk: id } }),
    createPage: (values: Partial<PageRecord>) => call<PageRecord>('websitePages:create', { data: values }),
    updatePage: (id: number, values: Partial<PageRecord>) =>
      call<PageRecord>('websitePages:update', { params: { filterByTk: id }, data: values }),
    destroyPage: (id: number) => call('websitePages:destroy', { params: { filterByTk: id } }),
    publishPage: (pageId: number) => call('websiteBuilder:publish', { data: { pageId } }),
    publishPart: (siteId: number, part: 'header' | 'footer') =>
      call('websiteBuilder:publish', { data: { siteId, part } }),
    loadBlock: (values: {
      siteId: number;
      pageId: number | null;
      block: { id: string; type: string; props: Record<string, unknown> };
    }) => call<unknown>('websiteBuilder:loadBlock', { data: values }),
    upload: async (file: File) => {
      const form = new FormData();
      form.append('file', file);
      const stored = unwrap<{ id: number }>(
        await services.request({ url: 'attachments:create', method: 'post', data: form }),
      );
      // Stored files need a signed-in user; websites use a public URL signed by the server instead.
      return call<{ url: string }>('websiteBuilder:mediaUrl', { data: { attachmentId: stored.id } });
    },
  };
}

export type WebsiteApi = ReturnType<typeof createApi>;

/** Public URL of a page (or the site root when `path` is "/"). */
export function siteUrl(prefix: string, slug: string, path = '/') {
  return `${window.location.origin}${prefix}${slug}${path === '/' ? '/' : path}`;
}

export function errorMessage(error: unknown) {
  const data = (error as { response?: { data?: { errors?: { message?: string }[] } } })?.response?.data;
  return data?.errors?.[0]?.message || (error instanceof Error ? error.message : String(error));
}
