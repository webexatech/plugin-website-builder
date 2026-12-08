import React from 'react';
import { useSite } from '../context';
import { fillPath, pageHref, safeImageUrl } from '../links';
import { sanitizeRichText } from '../sanitize';
import type {
  BlockDataState,
  BlockDefinition,
  BlockRenderProps,
  LoadContext,
  PageInfo,
  SiteRenderContext,
} from '../types';
import {
  alignClass,
  alignField,
  classes,
  colsClass,
  list,
  padClass,
  paddingField,
  pick,
  SectionHead,
  sectionHeadFields,
  text,
  toneClass,
  toneField,
} from './shared';

export type FilterRule = { field: string; operator: string; value: string };

export const FILTER_OPERATORS = ['eq', 'ne', 'includes', 'gt', 'lt', 'notEmpty', 'empty'] as const;

const MAX_PAGE_SIZE = 48;

/** Render a field value as plain text. */
export function displayValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (Array.isArray(value)) {
    return value.map(displayValue).filter(Boolean).join(', ');
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of ['title', 'name', 'label', 'nickname', 'filename']) {
      if (typeof record[key] === 'string' || typeof record[key] === 'number') {
        return String(record[key]);
      }
    }
    return '';
  }
  if (typeof value === 'boolean') {
    return value ? '✓' : '';
  }
  const textValue = String(value);
  return /^\d{4}-\d{2}-\d{2}T/.test(textValue) ? textValue.slice(0, 10) : textValue;
}

/** First image URL from an attachment field value or a URL string. */
export function imageFromValue(value: unknown): string | null {
  if (typeof value === 'string') {
    return safeImageUrl(value);
  }
  const first = Array.isArray(value) ? value[0] : value;
  if (first && typeof first === 'object') {
    const file = first as Record<string, unknown>;
    if (typeof file.mimetype === 'string' && !file.mimetype.startsWith('image/')) {
      return null;
    }
    return safeImageUrl(file.preview) ?? safeImageUrl(file.url);
  }
  return null;
}

/** Convert the editor's filter rules into a NocoBase filter. Unknown operators are dropped. */
export function buildFilter(rules: unknown): Record<string, unknown> | undefined {
  const conditions = list<FilterRule>(rules)
    .filter((rule) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(text(rule.field)))
    .map((rule) => {
      const value = text(rule.value);
      switch (rule.operator) {
        case 'eq':
          return { [rule.field]: { $eq: value } };
        case 'ne':
          return { [rule.field]: { $ne: value } };
        case 'includes':
          return { [rule.field]: { $includes: value } };
        case 'gt':
          return { [rule.field]: { $gt: value } };
        case 'lt':
          return { [rule.field]: { $lt: value } };
        case 'notEmpty':
          return { [rule.field]: { $notEmpty: true } };
        case 'empty':
          return { [rule.field]: { $empty: true } };
        default:
          return null;
      }
    })
    .filter(Boolean);
  return conditions.length ? { $and: conditions } : undefined;
}

function pathParams(path: string) {
  return [...path.matchAll(/:([a-zA-Z][a-zA-Z0-9_]*)/g)].map((match) => match[1]);
}

/** Query-string key for a list's page number, unique per block on a page. */
export function pageParam(blockId: string) {
  return `p_${blockId.replace(/[^A-Za-z0-9]/g, '').slice(-6) || 'list'}`;
}

type CollectionListProps = {
  collection: string;
  titleField: string;
  textField: string;
  imageField: string;
  metaField: string;
  detailPageId: number | null;
  linkLabel: string;
  filters: unknown;
  sortField: string;
  sortDirection: string;
  pageSize: number;
  pagination: boolean | string;
  layout: string;
  columns: number;
  emptyText: string;
  eyebrow: string;
  title: string;
  intro: string;
  tone: string;
  padding: string;
};

/** Named items/total, not rows/count: NocoBase rewrites a `{ rows, count }` response body into a list response. */
export interface CollectionListData {
  items: Record<string, unknown>[];
  total: number;
  page: number;
  pageSize: number;
}

function detailPage(props: { detailPageId: number | null }, pages: PageInfo[]) {
  const page = pages.find((item) => item.id === props.detailPageId);
  return page && page.path.includes(':') ? page : null;
}

/** The list itself, or what to show instead of it (a hint, the loading state, the empty text). */
function collectionListBody(
  id: string,
  props: CollectionListProps,
  site: SiteRenderContext,
  state: BlockDataState<CollectionListData | null>,
): React.ReactNode {
  if (!props.collection) {
    return site.mode === 'edit' ? <div className="wb-empty">{site.t('Choose a collection')}</div> : null;
  }
  if (state.loading) {
    return <div className="wb-empty">{site.t('Loading…')}</div>;
  }
  if (state.error) {
    return site.mode === 'edit' ? <div className="wb-missing">{state.error}</div> : null;
  }
  const data = state.data;
  if (!data || !Array.isArray(data.items) || !data.items.length) {
    return <div className="wb-empty">{text(props.emptyText)}</div>;
  }
  const detail = detailPage(props, site.pages);
  const layout = pick(props.layout, ['cards', 'list'], 'cards');
  const totalPages = Math.ceil(data.total / data.pageSize);
  const paginate = props.pagination !== false && props.pagination !== 'false' && totalPages > 1;
  const pageLink = (n: number) => {
    const query = new URLSearchParams(site.query);
    if (n <= 1) {
      query.delete(pageParam(id));
    } else {
      query.set(pageParam(id), String(n));
    }
    const qs = query.toString();
    return qs ? `?${qs}` : '?';
  };
  return (
    <div>
      <div
        className={classes(
          layout === 'cards' ? `wb-grid ${colsClass(props.columns)}` : 'wb-clist-list',
          `wb-clist-${layout}`,
        )}
      >
        {data.items.map((row, index) => {
          const image = props.imageField ? imageFromValue(row[props.imageField]) : null;
          const title = props.titleField ? displayValue(row[props.titleField]) : '';
          const filled = detail ? fillPath(detail.path, row) : null;
          const href = filled ? pageHref(site.basePath, filled) : null;
          return (
            <article key={index} className={classes('wb-card', 'wb-clist-item', !image && 'wb-clist-noimg')}>
              {image && <img src={image} alt="" loading="lazy" />}
              <div className="wb-clist-body">
                {title && <h3>{href ? <a href={href}>{title}</a> : title}</h3>}
                {props.metaField && displayValue(row[props.metaField]) && (
                  <div className="wb-clist-meta">{displayValue(row[props.metaField])}</div>
                )}
                {props.textField && displayValue(row[props.textField]) && (
                  <p className="wb-muted">{displayValue(row[props.textField]).slice(0, 240)}</p>
                )}
                {href && text(props.linkLabel) && (
                  <a className="wb-clist-more" href={href} aria-label={`${props.linkLabel}: ${title}`}>
                    {props.linkLabel} →
                  </a>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {paginate && (
        <nav className="wb-pager" aria-label={site.t('Pagination')}>
          {Array.from({ length: Math.min(totalPages, 20) }, (_, i) => i + 1).map((n) =>
            n === data.page ? (
              <span key={n} aria-current="page">
                {n}
              </span>
            ) : (
              <a key={n} href={pageLink(n)}>
                {n}
              </a>
            ),
          )}
        </nav>
      )}
    </div>
  );
}

export const CollectionList: BlockDefinition<CollectionListProps> = {
  type: 'CollectionList',
  version: 1,
  label: 'Collection list',
  category: 'data',
  fields: {
    ...sectionHeadFields,
    collection: { type: 'collection', label: 'Collection' },
    titleField: { type: 'collectionField', label: 'Title field', collectionProp: 'collection' },
    textField: { type: 'collectionField', label: 'Description field', collectionProp: 'collection' },
    imageField: { type: 'collectionField', label: 'Image field', collectionProp: 'collection' },
    metaField: { type: 'collectionField', label: 'Extra field (price, date…)', collectionProp: 'collection' },
    detailPageId: { type: 'page', label: 'Detail page (a page with :params in its path)' },
    linkLabel: { type: 'text', label: 'Link label' },
    filters: {
      type: 'array',
      label: 'Show only records where',
      summaryProp: 'field',
      defaultItemProps: { field: '', operator: 'eq', value: '' },
      arrayFields: {
        field: { type: 'collectionField', label: 'Field', collectionProp: 'collection' },
        operator: {
          type: 'select',
          label: 'Condition',
          options: [
            { label: 'is', value: 'eq' },
            { label: 'is not', value: 'ne' },
            { label: 'contains', value: 'includes' },
            { label: 'greater than', value: 'gt' },
            { label: 'less than', value: 'lt' },
            { label: 'is not empty', value: 'notEmpty' },
            { label: 'is empty', value: 'empty' },
          ],
        },
        value: { type: 'text', label: 'Value' },
      },
    },
    sortField: { type: 'collectionField', label: 'Sort by', collectionProp: 'collection' },
    sortDirection: {
      type: 'radio',
      label: 'Order',
      options: [
        { label: 'Ascending', value: 'asc' },
        { label: 'Descending', value: 'desc' },
      ],
    },
    pageSize: { type: 'number', label: 'Records per page', min: 1, max: MAX_PAGE_SIZE },
    pagination: {
      type: 'radio',
      label: 'Pagination',
      options: [
        { label: 'Yes', value: true },
        { label: 'No', value: false },
      ],
    },
    layout: {
      type: 'radio',
      label: 'Layout',
      options: [
        { label: 'Cards', value: 'cards' },
        { label: 'List', value: 'list' },
      ],
    },
    columns: {
      type: 'select',
      label: 'Cards per row',
      options: [
        { label: '2', value: 2 },
        { label: '3', value: 3 },
        { label: '4', value: 4 },
      ],
    },
    emptyText: { type: 'text', label: 'Text when there are no records' },
    tone: toneField,
    padding: paddingField,
  },
  defaultProps: {
    collection: '',
    titleField: '',
    textField: '',
    imageField: '',
    metaField: '',
    detailPageId: null,
    linkLabel: 'View details',
    filters: [],
    sortField: '',
    sortDirection: 'desc',
    pageSize: 9,
    pagination: true,
    layout: 'cards',
    columns: 3,
    emptyText: 'Nothing here yet.',
    eyebrow: '',
    title: '',
    intro: '',
    tone: 'default',
    padding: 'lg',
  },
  css: `
.wb-clist-cards .wb-clist-item{display:flex;flex-direction:column;padding:0;overflow:hidden}
.wb-clist-item img{width:100%;aspect-ratio:4/3;object-fit:cover}
.wb-clist-body{padding:20px;display:flex;flex-direction:column;gap:6px;flex:1}
.wb-clist-body h3{margin:0;font-size:1.15rem}
.wb-clist-body h3 a{color:inherit;text-decoration:none}
.wb-clist-body h3 a:hover{text-decoration:underline}
.wb-clist-body p{margin:0}
.wb-clist-meta{font-weight:700;color:var(--wb-primary)}
.wb-clist-more{margin-top:auto;padding-top:8px;font-weight:600;text-decoration:none}
.wb-clist-list{display:grid;gap:12px}
.wb-clist-list .wb-clist-item{display:grid;grid-template-columns:160px 1fr;padding:0;overflow:hidden}
.wb-clist-list .wb-clist-item img{height:100%;aspect-ratio:auto}
.wb-clist-list .wb-clist-item.wb-clist-noimg{grid-template-columns:1fr}
@media (max-width:600px){.wb-clist-list .wb-clist-item{grid-template-columns:1fr}}
.wb-pager{display:flex;gap:8px;justify-content:center;margin-top:32px;flex-wrap:wrap}
.wb-pager a,.wb-pager span{min-width:40px;padding:8px 12px;border:1px solid var(--wb-border);border-radius:var(--wb-radius);text-align:center;text-decoration:none;color:inherit}
.wb-pager [aria-current]{background:var(--wb-primary);color:var(--wb-on-primary);border-color:var(--wb-primary)}
`,
  async load(props: CollectionListProps, context: LoadContext): Promise<CollectionListData | null> {
    if (!props.collection) {
      return null;
    }
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.round(Number(props.pageSize) || 9)));
    const paginate = props.pagination !== false && props.pagination !== 'false';
    const requested = Number.parseInt(context.query[pageParam(context.blockId)] ?? '1', 10);
    const page = paginate && Number.isFinite(requested) && requested > 0 ? Math.min(requested, 10_000) : 1;
    const detail = detailPage(props, context.pages);
    const fields = [
      props.titleField,
      props.textField,
      props.imageField,
      props.metaField,
      ...(detail ? pathParams(detail.path) : []),
    ];
    const { rows, count } = await context.findRecords({
      collection: props.collection,
      fields: [...new Set(fields.filter(Boolean))],
      filter: buildFilter(props.filters),
      sort: props.sortField ? [`${props.sortDirection === 'asc' ? '' : '-'}${props.sortField}`] : undefined,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });
    return { items: rows, total: count, page, pageSize };
  },
  render: function CollectionListBlock({ id, props }: BlockRenderProps<CollectionListProps>) {
    const site = useSite();
    const state = site.useBlockData<CollectionListData | null>({ id, type: 'CollectionList', props });
    const body = collectionListBody(id, props, site, state);
    if (!body) {
      return null;
    }
    return (
      <section className={classes(toneClass(props.tone), padClass(props.padding))}>
        <div className="wb-container">
          <SectionHead eyebrow={props.eyebrow} title={props.title} intro={props.intro} />
          {body}
        </div>
      </section>
    );
  },
};

type RecordFieldProps = { field: string; display: string; align: string; label: string };

export const RecordField: BlockDefinition<RecordFieldProps> = {
  type: 'RecordField',
  version: 1,
  label: 'Record field',
  category: 'data',
  fields: {
    field: { type: 'collectionField', label: 'Field of the page record', collectionProp: '$record' },
    display: {
      type: 'select',
      label: 'Show as',
      options: [
        { label: 'Page title (H1)', value: 'h1' },
        { label: 'Heading (H2)', value: 'h2' },
        { label: 'Text', value: 'text' },
        { label: 'Rich text / HTML', value: 'html' },
        { label: 'Image', value: 'image' },
        { label: 'Label and value', value: 'pair' },
      ],
    },
    label: { type: 'text', label: 'Label (for "Label and value")' },
    align: alignField,
  },
  defaultProps: { field: '', display: 'text', align: 'left', label: '' },
  css: `.wb-recordfield-img{border-radius:var(--wb-radius);width:100%}.wb-recordfield-pair{display:flex;gap:12px}.wb-recordfield-pair dt{font-weight:600;min-width:140px}.wb-recordfield-pair dd{margin:0}`,
  render: function RecordFieldBlock({ props }: BlockRenderProps<RecordFieldProps>) {
    const site = useSite();
    if (!props.field) {
      return site.mode === 'edit' ? <div className="wb-empty">{site.t('Choose a field')}</div> : null;
    }
    const value = site.record ? site.record[props.field] : undefined;
    if (site.mode === 'edit' && !site.record) {
      return <div className="wb-empty">[{props.field}]</div>;
    }
    const display = pick(props.display, ['h1', 'h2', 'text', 'html', 'image', 'pair'], 'text');
    const align = alignClass(props.align);
    switch (display) {
      case 'h1':
        return <h1 className={align}>{displayValue(value)}</h1>;
      case 'h2':
        return <h2 className={align}>{displayValue(value)}</h2>;
      case 'html':
        return (
          <div
            className={classes('wb-prose', align)}
            dangerouslySetInnerHTML={{
              __html: sanitizeRichText(typeof value === 'string' ? value : displayValue(value)),
            }}
          />
        );
      case 'image': {
        const image = imageFromValue(value);
        return image ? <img className="wb-recordfield-img" src={image} alt="" /> : null;
      }
      case 'pair':
        return (
          <dl className="wb-recordfield-pair">
            <dt>{text(props.label) || props.field}</dt>
            <dd>{displayValue(value)}</dd>
          </dl>
        );
      default:
        return (
          <p className={classes(align, 'wb-record-text')} style={{ whiteSpace: 'pre-line' }}>
            {displayValue(value)}
          </p>
        );
    }
  },
};

export const dataBlocks = [CollectionList, RecordField];
