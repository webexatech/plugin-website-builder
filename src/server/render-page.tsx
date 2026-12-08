import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BASE_CSS } from '../site/css';
import { SiteContextProvider } from '../site/context';
import { safeImageUrl } from '../site/links';
import { BlockRegistry, walkDocument } from '../site/registry';
import { DocumentView } from '../site/render';
import { googleFontsUrl, themeCss } from '../site/theme';
import type {
  BlockDataState,
  FindRecordsOptions,
  FormState,
  PageDocument,
  PageInfo,
  SiteInfo,
  SiteRenderContext,
} from '../site/types';

export interface SeoSettings {
  title?: string;
  description?: string;
  ogImage?: string;
  noindex?: boolean;
}

export interface SiteSeo extends SeoSettings {
  titleSuffix?: string;
  favicon?: string;
  language?: string;
}

export interface RenderPageInput {
  registry: BlockRegistry;
  site: SiteInfo;
  siteSeo: SiteSeo;
  page: PageInfo | null;
  pageSeo: SeoSettings;
  pages: PageInfo[];
  header: PageDocument | null;
  body: PageDocument | null;
  footer: PageDocument | null;
  record: Record<string, unknown> | null;
  query: Record<string, string>;
  basePath: string;
  /** Absolute URL of this page, for the canonical link and Open Graph. */
  canonicalUrl: string;
  form: FormState | null;
  formToken: (blockId: string) => string;
  findRecords: (options: FindRecordsOptions) => Promise<{ rows: Record<string, unknown>[]; count: number }>;
  t: (key: string) => string;
  onBlockError?: (error: unknown, block: { id: string; type: string }) => void;
}

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

/** Replace {{field}} placeholders with values of the page record (plain text only). */
export function fillTemplate(template: string, record: Record<string, unknown> | null) {
  return template.replace(/\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g, (_match, name: string) => {
    const value = record?.[name];
    return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  });
}

/** Run every block's `load` (page, header and footer) and collect the results by block id. */
async function loadBlockData(input: RenderPageInput) {
  const results = new Map<string, BlockDataState<unknown>>();
  const jobs: Promise<void>[] = [];
  for (const document of [input.header, input.body, input.footer]) {
    walkDocument(document, (node) => {
      const definition = input.registry.get(node.type);
      const id = typeof node.props.id === 'string' ? node.props.id : '';
      if (!definition?.load || !id) {
        return;
      }
      const props = { ...definition.defaultProps, ...node.props };
      jobs.push(
        definition
          .load(props, {
            site: input.site,
            page: input.page,
            pages: input.pages,
            record: input.record,
            query: input.query,
            blockId: id,
            findRecords: input.findRecords,
          })
          .then((data) => {
            results.set(id, { loading: false, data });
          })
          .catch((error: unknown) => {
            input.onBlockError?.(error, { id, type: node.type });
            results.set(id, { loading: false, data: undefined, error: 'Could not load data' });
          }),
      );
    });
  }
  await Promise.all(jobs);
  return results;
}

function collectCss(input: RenderPageInput) {
  const types = new Set<string>();
  for (const document of [input.header, input.body, input.footer]) {
    for (const type of input.registry.usedTypes(document)) {
      types.add(type);
    }
  }
  const blockCss = [...types]
    .map((type) => input.registry.get(type)?.css)
    .filter(Boolean)
    .join('\n');
  return `${themeCss(input.site.theme)}\n${BASE_CSS}\n${blockCss}`.replace(/<\/style/gi, '<\\/style');
}

/** Render a full HTML document for a page. Documents must already be migrated. */
export async function renderPage(input: RenderPageInput): Promise<string> {
  const data = await loadBlockData(input);
  const context: SiteRenderContext = {
    mode: 'live',
    site: input.site,
    page: input.page,
    pages: input.pages,
    record: input.record,
    query: input.query,
    basePath: input.basePath,
    form: input.form,
    formToken: input.formToken,
    t: input.t,
    useBlockData: <T,>(block: { id: string }) =>
      (data.get(block.id) as BlockDataState<T> | undefined) ?? { loading: false, data: undefined },
  };
  const markup = renderToStaticMarkup(
    <SiteContextProvider value={context}>
      <div className="wb-site">
        <a className="wb-skip" href="#main">
          {input.t('Skip to content')}
        </a>
        {input.header && <DocumentView document={input.header} registry={input.registry} mode="live" />}
        <main id="main">
          {input.body && <DocumentView document={input.body} registry={input.registry} mode="live" />}
        </main>
        {input.footer && <DocumentView document={input.footer} registry={input.registry} mode="live" />}
      </div>
    </SiteContextProvider>,
  );

  const pageTitle = fillTemplate(input.pageSeo.title || input.page?.title || '', input.record).trim();
  const suffix = input.siteSeo.titleSuffix?.trim();
  const title = [pageTitle || input.site.title, suffix].filter(Boolean).join(' ');
  const description = fillTemplate(input.pageSeo.description || input.siteSeo.description || '', input.record).trim();
  const ogImage = safeImageUrl(input.pageSeo.ogImage) ?? safeImageUrl(input.siteSeo.ogImage);
  const favicon = safeImageUrl(input.siteSeo.favicon);
  const fonts = googleFontsUrl(input.site.theme);
  const noindex = input.pageSeo.noindex || input.siteSeo.noindex;
  const language = /^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})?$/.test(input.siteSeo.language ?? '')
    ? input.siteSeo.language
    : 'en';

  const head = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)}</title>`,
    description && `<meta name="description" content="${escapeHtml(description)}">`,
    noindex && '<meta name="robots" content="noindex">',
    `<link rel="canonical" href="${escapeHtml(input.canonicalUrl)}">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    description && `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:url" content="${escapeHtml(input.canonicalUrl)}">`,
    '<meta property="og:type" content="website">',
    ogImage && `<meta property="og:image" content="${escapeHtml(ogImage)}">`,
    `<meta name="twitter:card" content="${ogImage ? 'summary_large_image' : 'summary'}">`,
    favicon && `<link rel="icon" href="${escapeHtml(favicon)}">`,
    fonts && '<link rel="preconnect" href="https://fonts.googleapis.com">',
    fonts && '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
    fonts && `<link rel="stylesheet" href="${escapeHtml(fonts)}">`,
    `<style>${collectCss(input)}</style>`,
  ]
    .filter(Boolean)
    .join('\n');

  return `<!DOCTYPE html>\n<html lang="${escapeHtml(
    language,
  )}">\n<head>\n${head}\n</head>\n<body>\n${markup}\n</body>\n</html>`;
}
