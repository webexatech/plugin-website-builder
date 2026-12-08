import { TEMPLATE_FORMAT } from '../common/constants';
import { asNodes, BlockRegistry, normalizeDocument } from '../site/registry';
import type { BlockNode, FieldDef, PageDocument } from '../site/types';

export interface TemplatePage {
  /** Id in the exporting app; only used to rewire links between pages. */
  ref: number;
  title: string;
  path: string;
  seo: Record<string, unknown>;
  recordCollection: string | null;
  showInSitemap: boolean;
  document: PageDocument | null;
}

export interface SiteTemplate {
  format: typeof TEMPLATE_FORMAT;
  /** `{ blockType: version }` of the exporting app. */
  blocks: Record<string, number>;
  site: {
    title: string;
    theme: unknown;
    seo: Record<string, unknown>;
    header: PageDocument | null;
    footer: PageDocument | null;
    homePageRef: number | null;
  };
  pages: TemplatePage[];
}

export class TemplateError extends Error {}

type PageIdMap = (id: unknown) => number | null;

function remapValue(field: FieldDef, value: unknown, map: PageIdMap): unknown {
  switch (field.type) {
    case 'page':
      return map(value);
    case 'link':
      if (value && typeof value === 'object' && (value as { kind?: unknown }).kind === 'page') {
        return { ...(value as object), pageId: map((value as { pageId?: unknown }).pageId) };
      }
      return value;
    case 'array':
      return Array.isArray(value)
        ? value.map((item) =>
            item && typeof item === 'object'
              ? remapProps(field.arrayFields, item as Record<string, unknown>, map)
              : item,
          )
        : value;
    case 'object':
      return value && typeof value === 'object'
        ? remapProps(field.objectFields, value as Record<string, unknown>, map)
        : value;
    default:
      return value;
  }
}

function remapProps(fields: Record<string, FieldDef>, props: Record<string, unknown>, map: PageIdMap) {
  const next = { ...props };
  for (const [name, field] of Object.entries(fields)) {
    if (name in next && field.type !== 'slot') {
      next[name] = remapValue(field, next[name], map);
    }
  }
  return next;
}

/** Rewrite every page reference (page fields and page links, slots included) through `map`. */
export function remapPageRefs(document: PageDocument | null, registry: BlockRegistry, map: PageIdMap) {
  if (!document) {
    return null;
  }
  const doc = normalizeDocument(document);
  const visit = (node: BlockNode): BlockNode => {
    const definition = registry.get(node.type);
    if (!definition) {
      return node;
    }
    const props = remapProps(definition.fields, node.props, map);
    for (const [name, field] of Object.entries(definition.fields)) {
      if (field.type === 'slot') {
        props[name] = asNodes(props[name]).map(visit);
      }
    }
    return { type: node.type, props };
  };
  return { ...doc, content: doc.content.map(visit) };
}

export function validateTemplate(input: unknown, registry: BlockRegistry): SiteTemplate {
  if (!input || typeof input !== 'object' || (input as { format?: unknown }).format !== TEMPLATE_FORMAT) {
    throw new TemplateError('Not a website template');
  }
  const template = input as SiteTemplate;
  if (!template.site || !Array.isArray(template.pages)) {
    throw new TemplateError('Not a website template');
  }
  const missing = new Set<string>();
  for (const document of [template.site.header, template.site.footer, ...template.pages.map((page) => page.document)]) {
    for (const type of registry.usedTypes(document)) {
      if (!registry.has(type)) {
        missing.add(type);
      }
    }
  }
  if (missing.size) {
    throw new TemplateError(`The template needs blocks that are not installed: ${[...missing].join(', ')}`);
  }
  return template;
}
