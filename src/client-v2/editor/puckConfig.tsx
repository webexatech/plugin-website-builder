import type { ComponentConfig, Config, Field, Fields } from '@puckeditor/core';
import React from 'react';
import { BlockRegistry } from '../../site/registry';
import { BlockBoundary, DocumentView } from '../../site/render';
import type {
  BlockCategory,
  BlockDefinition,
  DocumentKind,
  FieldDef,
  LinkValue,
  PageDocument,
  PageInfo,
  SlotComponent,
} from '../../site/types';
import type { CollectionInfo, WebsiteApi } from '../admin/services';
import { ColorField, ImageField, LinkField, pageOptions } from './fields';

type Translate = (key: string) => string;

export interface PuckConfigOptions {
  registry: BlockRegistry;
  document: DocumentKind;
  t: Translate;
  api: WebsiteApi;
  collections: CollectionInfo[];
  pages: PageInfo[];
  /** Collection of the page being edited, for `$record` fields. */
  recordCollection: string | null;
  /** Published or draft header/footer shown around a page while editing it. */
  header: PageDocument | null;
  footer: PageDocument | null;
}

const CATEGORY_ORDER: BlockCategory[] = ['layout', 'content', 'marketing', 'navigation', 'data', 'forms'];
const CATEGORY_TITLES: Record<BlockCategory, string> = {
  layout: 'Layout',
  content: 'Content',
  marketing: 'Marketing sections',
  navigation: 'Navigation',
  data: 'Data',
  forms: 'Forms',
};

function fieldOptions(collection: CollectionInfo | undefined, t: Translate) {
  return [
    { label: t('None'), value: '' },
    ...(collection?.fields ?? []).map((field) => ({ label: `${t(field.title)} (${field.name})`, value: field.name })),
  ];
}

/** Convert one field definition into a Puck field. `props` are the block's current props (for dependent pickers). */
function toPuckField(def: FieldDef, props: Record<string, unknown>, options: PuckConfigOptions): Field {
  const { t } = options;
  const label = def.label ? t(def.label) : undefined;
  switch (def.type) {
    case 'text':
    case 'textarea':
      return { type: def.type, label, placeholder: def.placeholder ? t(def.placeholder) : undefined };
    case 'number':
      return { type: 'number', label, min: def.min, max: def.max, step: def.step };
    case 'select':
    case 'radio':
      return {
        type: def.type,
        label,
        options: def.options.map((option) => ({ label: t(option.label), value: option.value })),
      };
    case 'richtext':
      return { type: 'richtext', label };
    case 'slot':
      return { type: 'slot', label, allow: def.allow, disallow: def.disallow };
    case 'page':
      return { type: 'select', label, options: pageOptions(options.pages, t) };
    case 'collection':
      return {
        type: 'select',
        label,
        options: [
          { label: t('None'), value: '' },
          ...options.collections.map((collection) => ({
            label: `${t(collection.title)} (${collection.name})`,
            value: collection.name,
          })),
        ],
      };
    case 'collectionField': {
      const name = def.collectionProp === '$record' ? options.recordCollection : props[def.collectionProp];
      const collection = options.collections.find((item) => item.name === name);
      return { type: 'select', label, options: fieldOptions(collection, t) };
    }
    case 'link':
      return {
        type: 'custom',
        label,
        render: ({ value, onChange, readOnly }) => (
          <LinkField
            label={label ?? ''}
            value={(value as LinkValue | null) ?? null}
            onChange={onChange}
            readOnly={readOnly}
            pages={options.pages}
            t={t}
          />
        ),
      };
    case 'image':
      return {
        type: 'custom',
        label,
        render: ({ value, onChange, readOnly }) => (
          <ImageField
            label={label ?? ''}
            value={(value as string) ?? ''}
            onChange={onChange}
            readOnly={readOnly}
            api={options.api}
            t={t}
          />
        ),
      };
    case 'color':
      return {
        type: 'custom',
        label,
        render: ({ value, onChange, readOnly }) => (
          <ColorField
            label={label ?? ''}
            value={(value as string) ?? ''}
            onChange={onChange}
            readOnly={readOnly}
            t={t}
          />
        ),
      };
    case 'array': {
      const summaryProp = def.summaryProp;
      return {
        type: 'array',
        label,
        max: def.max,
        min: def.min,
        defaultItemProps: def.defaultItemProps,
        getItemSummary: (item: Record<string, unknown>, index?: number) => {
          const summary = summaryProp ? item?.[summaryProp] : undefined;
          return typeof summary === 'string' && summary ? summary : `${t('Item')} ${(index ?? 0) + 1}`;
        },
        arrayFields: toPuckFields(def.arrayFields, props, options),
      };
    }
    case 'object':
      return { type: 'object', label, objectFields: toPuckFields(def.objectFields, props, options) };
  }
}

function toPuckFields(
  defs: Record<string, FieldDef>,
  props: Record<string, unknown>,
  options: PuckConfigOptions,
): Fields {
  return Object.fromEntries(Object.entries(defs).map(([name, def]) => [name, toPuckField(def, props, options)]));
}

function toComponent(definition: BlockDefinition, options: PuckConfigOptions): ComponentConfig {
  const slotNames = Object.entries(definition.fields)
    .filter(([, field]) => field.type === 'slot')
    .map(([name]) => name);
  const Block = definition.render;
  return {
    label: options.t(definition.label),
    defaultProps: { ...definition.defaultProps, _v: definition.version },
    fields: toPuckFields(definition.fields, definition.defaultProps, options),
    resolveFields: (data) => toPuckFields(definition.fields, (data.props ?? {}) as Record<string, unknown>, options),
    render: (puckProps) => {
      const { puck: _puck, editMode: _editMode, ...props } = puckProps as Record<string, unknown>;
      const slots = Object.fromEntries(slotNames.map((name) => [name, props[name] as SlotComponent]));
      return (
        <BlockBoundary type={definition.type} resetKey={puckProps}>
          <Block id={String(props.id ?? '')} props={props} slots={slots} />
        </BlockBoundary>
      );
    },
  };
}

/** Build the Puck configuration for a page, header or footer from the block registry. */
export function buildPuckConfig(options: PuckConfigOptions): Config {
  const blocks = options.registry.list(options.document);
  const components: Record<string, ComponentConfig> = {};
  for (const block of blocks) {
    components[block.type] = toComponent(block, options);
  }
  const categories = Object.fromEntries(
    CATEGORY_ORDER.map((category) => [
      category,
      {
        title: options.t(CATEGORY_TITLES[category]),
        components: blocks.filter((block) => block.category === category).map((block) => block.type),
        defaultExpanded: category !== 'navigation',
      },
    ]).filter(([, category]) => (category as { components: string[] }).components.length),
  );
  const { header, footer, registry } = options;
  const isPage = options.document === 'page';
  return {
    components,
    categories,
    root: {
      // Page title and SEO live in the page settings dialog, not in Puck's root fields.
      fields: {},
      render: ({ children }: { children: React.ReactNode }) => (
        <div className="wb-site">
          {isPage && header && (
            <div className="wb-editor-frame-part" aria-hidden="true">
              <DocumentView document={header} registry={registry} mode="edit" />
            </div>
          )}
          <main>{children}</main>
          {isPage && footer && (
            <div className="wb-editor-frame-part" aria-hidden="true">
              <DocumentView document={footer} registry={registry} mode="edit" />
            </div>
          )}
        </div>
      ),
    },
  };
}
