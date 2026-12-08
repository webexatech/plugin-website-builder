import React from 'react';
import { safeImageUrl } from '../links';
import type { BlockDefinition, BlockRenderProps } from '../types';
import { classes, colsClass, padClass, paddingField, pick, toneClass, toneField } from './shared';

type SectionProps = {
  tone: string;
  padding: string;
  width: string;
  backgroundImage: string;
  overlay: string;
  anchor: string;
  content: unknown;
};

export const Section: BlockDefinition<SectionProps> = {
  type: 'Section',
  version: 1,
  label: 'Section',
  category: 'layout',
  documents: ['page', 'header', 'footer'],
  fields: {
    tone: toneField,
    padding: paddingField,
    width: {
      type: 'radio',
      label: 'Width',
      options: [
        { label: 'Contained', value: 'contained' },
        { label: 'Narrow', value: 'narrow' },
        { label: 'Full width', value: 'full' },
      ],
    },
    backgroundImage: { type: 'image', label: 'Background image' },
    overlay: {
      type: 'select',
      label: 'Image overlay',
      options: [
        { label: 'None', value: 'none' },
        { label: 'Light', value: 'light' },
        { label: 'Dark', value: 'dark' },
      ],
    },
    anchor: { type: 'text', label: 'Anchor id (for #links)' },
    content: { type: 'slot' },
  },
  defaultProps: {
    tone: 'default',
    padding: 'lg',
    width: 'contained',
    backgroundImage: '',
    overlay: 'none',
    anchor: '',
    content: [],
  },
  css: `
.wb-section{position:relative;background-size:cover;background-position:center}
.wb-section-overlay-dark::before,.wb-section-overlay-light::before{content:"";position:absolute;inset:0}
.wb-section-overlay-dark::before{background:rgba(0,0,0,.55)}
.wb-section-overlay-light::before{background:rgba(255,255,255,.7)}
.wb-section>.wb-section-inner{position:relative}
.wb-section-narrow{max-width:760px}
.wb-section-full{max-width:none;padding:0}
.wb-section-inner>*+*{margin-top:24px}
`,
  render: ({ props, slots }: BlockRenderProps<SectionProps>) => {
    const image = safeImageUrl(props.backgroundImage);
    const overlay = image ? pick(props.overlay, ['none', 'light', 'dark'], 'none') : 'none';
    const width = pick(props.width, ['contained', 'narrow', 'full'], 'contained');
    const anchor = /^[A-Za-z][A-Za-z0-9_-]*$/.test(props.anchor) ? props.anchor : undefined;
    const Content = slots.content;
    return (
      <section
        id={anchor}
        className={classes(
          'wb-section',
          toneClass(props.tone),
          padClass(props.padding),
          overlay !== 'none' && `wb-section-overlay-${overlay}`,
        )}
        style={image ? { backgroundImage: `url(${JSON.stringify(image)})` } : undefined}
      >
        <Content
          className={classes('wb-section-inner', width !== 'full' && 'wb-container', `wb-section-${width}`)}
          minEmptyHeight={80}
        />
      </section>
    );
  },
};

type ColumnsProps = {
  count: number;
  ratio: string;
  gap: string;
  valign: string;
  col1: unknown;
  col2: unknown;
  col3: unknown;
  col4: unknown;
};

const RATIOS: Record<string, string> = {
  equal: '',
  '2-1': '2fr 1fr',
  '1-2': '1fr 2fr',
  '3-2': '3fr 2fr',
  '2-3': '2fr 3fr',
};

export const Columns: BlockDefinition<ColumnsProps> = {
  type: 'Columns',
  version: 1,
  label: 'Columns',
  category: 'layout',
  documents: ['page', 'header', 'footer'],
  fields: {
    count: {
      type: 'select',
      label: 'Columns',
      options: [
        { label: '2', value: 2 },
        { label: '3', value: 3 },
        { label: '4', value: 4 },
      ],
    },
    ratio: {
      type: 'select',
      label: 'Widths (2 columns)',
      options: [
        { label: 'Equal', value: 'equal' },
        { label: 'Wide left (2:1)', value: '2-1' },
        { label: 'Wide right (1:2)', value: '1-2' },
        { label: 'Slightly wide left (3:2)', value: '3-2' },
        { label: 'Slightly wide right (2:3)', value: '2-3' },
      ],
    },
    gap: {
      type: 'select',
      label: 'Gap',
      options: [
        { label: 'Small', value: 'sm' },
        { label: 'Medium', value: 'md' },
        { label: 'Large', value: 'lg' },
      ],
    },
    valign: {
      type: 'radio',
      label: 'Vertical alignment',
      options: [
        { label: 'Top', value: 'start' },
        { label: 'Middle', value: 'center' },
        { label: 'Bottom', value: 'end' },
      ],
    },
    col1: { type: 'slot' },
    col2: { type: 'slot' },
    col3: { type: 'slot' },
    col4: { type: 'slot' },
  },
  defaultProps: { count: 2, ratio: 'equal', gap: 'md', valign: 'start', col1: [], col2: [], col3: [], col4: [] },
  css: `
.wb-columns{display:grid;gap:var(--wb-col-gap,32px)}
.wb-columns-gap-sm{--wb-col-gap:16px}
.wb-columns-gap-lg{--wb-col-gap:56px}
.wb-columns>*>*+*{margin-top:16px}
@media (max-width:800px){.wb-columns{grid-template-columns:1fr!important}}
`,
  render: ({ props, slots }: BlockRenderProps<ColumnsProps>) => {
    const count = Math.min(4, Math.max(2, Math.round(Number(props.count) || 2)));
    const ratio = count === 2 ? RATIOS[props.ratio] ?? '' : '';
    const columns = [slots.col1, slots.col2, slots.col3, slots.col4].slice(0, count);
    return (
      <div
        className={classes('wb-columns', `wb-columns-gap-${pick(props.gap, ['sm', 'md', 'lg'], 'md')}`)}
        style={{
          gridTemplateColumns: ratio || `repeat(${count}, minmax(0, 1fr))`,
          alignItems: pick(props.valign, ['start', 'center', 'end'], 'start'),
        }}
      >
        {columns.map((Column, index) => (
          <Column key={index} minEmptyHeight={60} />
        ))}
      </div>
    );
  },
};

type GridProps = { columns: number; items: unknown };

export const Grid: BlockDefinition<GridProps> = {
  type: 'Grid',
  version: 1,
  label: 'Grid',
  category: 'layout',
  fields: {
    columns: {
      type: 'select',
      label: 'Items per row',
      options: [
        { label: '2', value: 2 },
        { label: '3', value: 3 },
        { label: '4', value: 4 },
      ],
    },
    items: { type: 'slot' },
  },
  defaultProps: { columns: 3, items: [] },
  render: ({ props, slots }: BlockRenderProps<GridProps>) => {
    const Items = slots.items;
    return <Items className={classes('wb-grid', colsClass(props.columns))} minEmptyHeight={80} />;
  },
};

type SpacerProps = { size: string };

export const Spacer: BlockDefinition<SpacerProps> = {
  type: 'Spacer',
  version: 1,
  label: 'Spacer',
  category: 'layout',
  documents: ['page', 'header', 'footer'],
  fields: {
    size: {
      type: 'select',
      label: 'Height',
      options: [
        { label: 'Small (16px)', value: '16' },
        { label: 'Medium (32px)', value: '32' },
        { label: 'Large (64px)', value: '64' },
        { label: 'Extra large (96px)', value: '96' },
      ],
    },
  },
  defaultProps: { size: '32' },
  render: ({ props }: BlockRenderProps<SpacerProps>) => (
    <div aria-hidden="true" style={{ height: `${pick(props.size, ['16', '32', '64', '96'], '32')}px` }} />
  ),
};

type DividerProps = { spacing: string };

export const Divider: BlockDefinition<DividerProps> = {
  type: 'Divider',
  version: 1,
  label: 'Divider',
  category: 'layout',
  documents: ['page', 'header', 'footer'],
  fields: {
    spacing: {
      type: 'select',
      label: 'Spacing',
      options: [
        { label: 'Small', value: 'sm' },
        { label: 'Medium', value: 'md' },
        { label: 'Large', value: 'lg' },
      ],
    },
  },
  defaultProps: { spacing: 'md' },
  css: `.wb-divider{border:0;border-top:1px solid var(--wb-border);margin:24px 0}.wb-divider-sm{margin:12px 0}.wb-divider-lg{margin:48px 0}`,
  render: ({ props }: BlockRenderProps<DividerProps>) => (
    <hr className={`wb-divider wb-divider-${pick(props.spacing, ['sm', 'md', 'lg'], 'md')}`} />
  ),
};

export const layoutBlocks = [Section, Columns, Grid, Spacer, Divider];
