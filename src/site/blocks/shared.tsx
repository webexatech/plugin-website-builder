import React from 'react';
import { SiteLink } from '../context';
import type { FieldDef, LinkValue } from '../types';

export type Tone = 'default' | 'surface' | 'primary' | 'dark';
export type Padding = 'none' | 'sm' | 'md' | 'lg' | 'xl';
export type Align = 'left' | 'center' | 'right';
export type ButtonStyle = 'primary' | 'secondary' | 'outline' | 'ghost';

export interface ButtonItem {
  label: string;
  link: LinkValue | null;
  style: ButtonStyle;
}

export const toneField: FieldDef = {
  type: 'select',
  label: 'Background',
  options: [
    { label: 'Page', value: 'default' },
    { label: 'Light surface', value: 'surface' },
    { label: 'Primary colour', value: 'primary' },
    { label: 'Dark', value: 'dark' },
  ],
};

export const paddingField: FieldDef = {
  type: 'select',
  label: 'Vertical spacing',
  options: [
    { label: 'None', value: 'none' },
    { label: 'Small', value: 'sm' },
    { label: 'Medium', value: 'md' },
    { label: 'Large', value: 'lg' },
    { label: 'Extra large', value: 'xl' },
  ],
};

export const alignField: FieldDef = {
  type: 'radio',
  label: 'Alignment',
  options: [
    { label: 'Left', value: 'left' },
    { label: 'Centre', value: 'center' },
    { label: 'Right', value: 'right' },
  ],
};

export const columnsField = (max = 4): FieldDef => ({
  type: 'select',
  label: 'Columns',
  options: Array.from({ length: max }, (_, i) => ({ label: String(i + 1), value: i + 1 })),
});

export const buttonsField: FieldDef = {
  type: 'array',
  label: 'Buttons',
  max: 3,
  summaryProp: 'label',
  defaultItemProps: { label: 'Learn more', link: null, style: 'primary' },
  arrayFields: {
    label: { type: 'text', label: 'Label' },
    link: { type: 'link', label: 'Link' },
    style: {
      type: 'select',
      label: 'Style',
      options: [
        { label: 'Primary', value: 'primary' },
        { label: 'Secondary', value: 'secondary' },
        { label: 'Outline', value: 'outline' },
        { label: 'Text link', value: 'ghost' },
      ],
    },
  },
};

const TONES: Tone[] = ['default', 'surface', 'primary', 'dark'];
const PADDINGS: Padding[] = ['none', 'sm', 'md', 'lg', 'xl'];
const ALIGNS: Align[] = ['left', 'center', 'right'];
const BUTTON_STYLES: ButtonStyle[] = ['primary', 'secondary', 'outline', 'ghost'];

export function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function toneClass(value: unknown) {
  return `wb-tone-${pick(value, TONES, 'default')}`;
}

export function padClass(value: unknown) {
  return `wb-pad-${pick(value, PADDINGS, 'md')}`;
}

export function alignClass(value: unknown) {
  return `wb-align-${pick(value, ALIGNS, 'left')}`;
}

export function colsClass(value: unknown, max = 4) {
  const n = Math.min(max, Math.max(1, Math.round(Number(value) || 1)));
  return `wb-cols-${n}`;
}

export function text(value: unknown) {
  return typeof value === 'string' ? value : '';
}

export function list<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value.filter((item) => item && typeof item === 'object') as T[]) : [];
}

export function classes(...names: (string | false | null | undefined)[]) {
  return names.filter(Boolean).join(' ');
}

export function Buttons({ items, align }: { items: unknown; align?: unknown }) {
  const buttons = list<ButtonItem>(items).filter((item) => text(item.label));
  if (!buttons.length) {
    return null;
  }
  return (
    <div className={classes('wb-btn-row', align === 'center' && 'wb-align-center')}>
      {buttons.map((button, index) => (
        <SiteLink
          key={index}
          link={button.link}
          className={`wb-btn wb-btn-${pick(button.style, BUTTON_STYLES, 'primary')}`}
        >
          {button.label}
        </SiteLink>
      ))}
    </div>
  );
}

/** Heading with an optional eyebrow and intro, used at the top of most marketing sections. */
export function SectionHead(props: {
  eyebrow?: unknown;
  title?: unknown;
  intro?: unknown;
  align?: unknown;
  level?: 1 | 2;
}) {
  const title = text(props.title);
  const eyebrow = text(props.eyebrow);
  const intro = text(props.intro);
  if (!title && !eyebrow && !intro) {
    return null;
  }
  const Heading = props.level === 1 ? 'h1' : 'h2';
  return (
    <div className={classes('wb-section-head', alignClass(props.align ?? 'center'))}>
      {eyebrow && <div className="wb-eyebrow">{eyebrow}</div>}
      {title && <Heading>{title}</Heading>}
      {intro && <p className="wb-muted">{intro}</p>}
    </div>
  );
}

export const sectionHeadFields: Record<string, FieldDef> = {
  eyebrow: { type: 'text', label: 'Eyebrow' },
  title: { type: 'text', label: 'Title' },
  intro: { type: 'textarea', label: 'Intro' },
};
