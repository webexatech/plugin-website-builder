import type { ComponentType, CSSProperties, ElementType, ReactNode } from 'react';

/** One block in a page document. Compatible with Puck's `ComponentData`. */
export interface BlockNode {
  type: string;
  props: BlockProps;
}

export type BlockProps = Record<string, unknown> & { id?: string; _v?: number };

/** A page, header or footer document. Compatible with Puck's `Data`. */
export interface PageDocument {
  root: { props?: Record<string, unknown> };
  content: BlockNode[];
  zones?: Record<string, BlockNode[]>;
}

export type DocumentKind = 'page' | 'header' | 'footer';

export type LinkValue =
  | { kind: 'page'; pageId: number | null; hash?: string; newTab?: boolean }
  | { kind: 'url'; url: string; newTab?: boolean };

export interface FieldOption {
  label: string;
  value: string | number | boolean;
}

/**
 * Field definitions understood by both the editor and the renderer. Most map one-to-one onto Puck fields; the extra
 * kinds (`link`, `image`, `color`, `collection`, `collectionField`, `page`) are turned into Puck custom fields by the
 * editor, so block code never imports Puck.
 */
export type FieldDef =
  | { type: 'text'; label?: string; placeholder?: string }
  | { type: 'textarea'; label?: string; placeholder?: string }
  | { type: 'number'; label?: string; min?: number; max?: number; step?: number }
  | { type: 'select' | 'radio'; label?: string; options: FieldOption[] }
  | { type: 'richtext'; label?: string }
  | { type: 'slot'; label?: string; allow?: string[]; disallow?: string[] }
  | { type: 'link'; label?: string }
  | { type: 'image'; label?: string }
  | { type: 'color'; label?: string }
  | { type: 'page'; label?: string }
  | {
      type: 'collection';
      label?: string;
      /**
       * What the block does with the collection: shows its records ("read", the default) or adds records ("write").
       * Only someone whose role may do the same can publish the block.
       */
      access?: 'read' | 'write';
    }
  /** A field of the collection named by another prop, or of the page's record collection when `collectionProp` is `$record`. */
  | { type: 'collectionField'; label?: string; collectionProp: string }
  | {
      type: 'array';
      label?: string;
      arrayFields: Record<string, FieldDef>;
      defaultItemProps?: Record<string, unknown>;
      summaryProp?: string;
      max?: number;
      min?: number;
    }
  | { type: 'object'; label?: string; objectFields: Record<string, FieldDef> };

export type BlockCategory = 'layout' | 'content' | 'marketing' | 'navigation' | 'data' | 'forms';

/** Puck-style slot component: renders the blocks stored in a slot prop. */
export type SlotComponent = (props?: {
  className?: string;
  style?: CSSProperties;
  as?: ElementType;
  minEmptyHeight?: number | string;
}) => ReactNode;

export interface BlockRenderProps<P> {
  id: string;
  props: P;
  /** Slot props, by name. */
  slots: Record<string, SlotComponent>;
}

export interface SiteInfo {
  id: number;
  title: string;
  slug: string;
  theme: Theme;
}

export interface PageInfo {
  id: number;
  title: string;
  path: string;
  /** Collection a dynamic page (path with `:params`) shows a record of. */
  recordCollection?: string | null;
}

/** Context available to blocks while rendering, in the editor and on the live site. */
export interface SiteRenderContext {
  mode: 'edit' | 'live';
  site: SiteInfo;
  page: PageInfo | null;
  pages: PageInfo[];
  /** The record a dynamic page (for example `/products/:slug`) is showing. */
  record: Record<string, unknown> | null;
  /** Query string of the current request (live mode). */
  query: Record<string, string>;
  /** Base URL of the site, without a trailing slash: "" for custom domains, "/site/acme" in path mode. */
  basePath: string;
  /** Data loaded by block `load` functions, by block id. */
  useBlockData: <T>(block: { id: string; type: string; props: Record<string, unknown> }) => BlockDataState<T>;
  /** State of the form a visitor just submitted (live mode). */
  form: FormState | null;
  /** Signed anti-spam token for forms (live mode); empty in the editor. */
  formToken: (blockId: string) => string;
  /** Translate editor-facing strings (live mode returns the key). */
  t: (key: string) => string;
}

export interface FormState {
  blockId: string;
  status: 'ok' | 'error';
  /** Error messages by field name; `_form` for errors not tied to a field. */
  errors?: Record<string, string>;
  /** Values the visitor entered, so the form can be shown again after an error. */
  values?: Record<string, string>;
}

export interface BlockDataState<T> {
  loading: boolean;
  data: T | undefined;
  error?: string;
}

export interface LoadContext {
  site: SiteInfo;
  page: PageInfo | null;
  pages: PageInfo[];
  record: Record<string, unknown> | null;
  query: Record<string, string>;
  blockId: string;
  /** Read records the block is configured for. Server only. */
  findRecords: (options: FindRecordsOptions) => Promise<{ rows: Record<string, unknown>[]; count: number }>;
}

export interface FindRecordsOptions {
  collection: string;
  fields: string[];
  filter?: Record<string, unknown>;
  sort?: string[];
  limit: number;
  offset: number;
}

export interface BlockDefinition<P extends Record<string, unknown> = Record<string, unknown>> {
  /** Unique type name. Third-party blocks should prefix it, for example `acme.PriceTable`. */
  type: string;
  /** Schema version of the props. Bump it and add `migrate` when props change shape. */
  version: number;
  label: string;
  category: BlockCategory;
  /** Which documents the block may be placed in. Defaults to pages only. */
  documents?: DocumentKind[];
  fields: Record<string, FieldDef>;
  defaultProps: P;
  /** CSS for this block, included once per page. Use theme variables (`var(--wb-primary)`). */
  css?: string;
  render: ComponentType<BlockRenderProps<P>>;
  /** Upgrade props saved by an older version. */
  migrate?: (props: Record<string, unknown>, fromVersion: number) => Record<string, unknown>;
  /** Load data on the server before rendering. The result reaches the block through `useBlockData`. */
  load?: (props: P, context: LoadContext) => Promise<unknown>;
}

export interface ThemeColors {
  primary: string;
  onPrimary: string;
  secondary: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  dark: string;
  onDark: string;
}

export interface Theme {
  colors: ThemeColors;
  headingFont: string;
  bodyFont: string;
  /** Corner radius in px. */
  radius: number;
  /** Max content width in px. */
  containerWidth: number;
  /** Base font size in px. */
  baseSize: number;
}
