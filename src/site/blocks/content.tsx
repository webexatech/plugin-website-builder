import React from 'react';
import { SiteLink, useSite } from '../context';
import { safeImageUrl } from '../links';
import { sanitizeRichText } from '../sanitize';
import type { BlockDefinition, BlockRenderProps, LinkValue } from '../types';
import { Icon, ICON_OPTIONS } from './icons';
import { alignClass, alignField, Buttons, buttonsField, classes, list, pick, text } from './shared';

const ALL_DOCS: BlockDefinition['documents'] = ['page', 'header', 'footer'];

type HeadingProps = { text: string; level: string; align: string; eyebrow: string };

export const Heading: BlockDefinition<HeadingProps> = {
  type: 'Heading',
  version: 1,
  label: 'Heading',
  category: 'content',
  documents: ALL_DOCS,
  fields: {
    eyebrow: { type: 'text', label: 'Eyebrow' },
    text: { type: 'textarea', label: 'Text' },
    level: {
      type: 'select',
      label: 'Level',
      options: [
        { label: 'H1 – page title', value: 'h1' },
        { label: 'H2 – section', value: 'h2' },
        { label: 'H3', value: 'h3' },
        { label: 'H4', value: 'h4' },
      ],
    },
    align: alignField,
  },
  defaultProps: { text: 'Heading', level: 'h2', align: 'left', eyebrow: '' },
  render: ({ props }: BlockRenderProps<HeadingProps>) => {
    const Tag = pick(props.level, ['h1', 'h2', 'h3', 'h4'] as const, 'h2');
    return (
      <div className={alignClass(props.align)}>
        {text(props.eyebrow) && <div className="wb-eyebrow">{props.eyebrow}</div>}
        <Tag>{text(props.text)}</Tag>
      </div>
    );
  },
};

type RichTextProps = { content: string; align: string; width: string };

export const RichText: BlockDefinition<RichTextProps> = {
  type: 'RichText',
  version: 1,
  label: 'Text',
  category: 'content',
  documents: ALL_DOCS,
  fields: {
    content: { type: 'richtext', label: 'Text' },
    align: alignField,
    width: {
      type: 'radio',
      label: 'Width',
      options: [
        { label: 'Full', value: 'full' },
        { label: 'Readable', value: 'readable' },
      ],
    },
  },
  defaultProps: { content: '<p>Write something here.</p>', align: 'left', width: 'full' },
  css: `.wb-richtext-readable{max-width:70ch}.wb-align-center.wb-richtext-readable{margin-left:auto;margin-right:auto}`,
  render: ({ props }: BlockRenderProps<RichTextProps>) => {
    const html = sanitizeRichText(text(props.content));
    return (
      <div
        className={classes('wb-prose', alignClass(props.align), props.width === 'readable' && 'wb-richtext-readable')}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  },
};

type ImageProps = {
  src: string;
  alt: string;
  caption: string;
  link: LinkValue | null;
  rounded: boolean | string;
  aspect: string;
  maxWidth: string;
  align: string;
};

export const Image: BlockDefinition<ImageProps> = {
  type: 'Image',
  version: 1,
  label: 'Image',
  category: 'content',
  documents: ALL_DOCS,
  fields: {
    src: { type: 'image', label: 'Image' },
    alt: { type: 'text', label: 'Alternative text (describe the image)' },
    caption: { type: 'text', label: 'Caption' },
    link: { type: 'link', label: 'Link' },
    aspect: {
      type: 'select',
      label: 'Shape',
      options: [
        { label: 'Original', value: 'auto' },
        { label: 'Landscape 16:9', value: '16/9' },
        { label: 'Photo 4:3', value: '4/3' },
        { label: 'Square', value: '1/1' },
        { label: 'Portrait 3:4', value: '3/4' },
      ],
    },
    maxWidth: {
      type: 'select',
      label: 'Max width',
      options: [
        { label: 'Full', value: 'full' },
        { label: 'Large (720px)', value: '720' },
        { label: 'Medium (480px)', value: '480' },
        { label: 'Small (240px)', value: '240' },
        { label: 'Logo (160px)', value: '160' },
      ],
    },
    align: alignField,
    rounded: {
      type: 'radio',
      label: 'Rounded corners',
      options: [
        { label: 'Yes', value: true },
        { label: 'No', value: false },
      ],
    },
  },
  defaultProps: {
    src: '',
    alt: '',
    caption: '',
    link: null,
    rounded: true,
    aspect: 'auto',
    maxWidth: 'full',
    align: 'center',
  },
  css: `
.wb-image{margin:0}
.wb-image img{width:100%}
.wb-image-rounded img{border-radius:var(--wb-radius)}
.wb-image figcaption{margin-top:8px;font-size:.9rem;color:var(--wb-muted)}
.wb-image.wb-align-center{margin-left:auto;margin-right:auto}
.wb-image.wb-align-right{margin-left:auto}
`,
  render: function ImageBlock({ props }: BlockRenderProps<ImageProps>) {
    const { mode, t } = useSite();
    const src = safeImageUrl(props.src);
    if (!src) {
      return mode === 'edit' ? <div className="wb-empty">{t('Choose an image')}</div> : null;
    }
    const aspect = pick(props.aspect, ['auto', '16/9', '4/3', '1/1', '3/4'], 'auto');
    const maxWidth = pick(props.maxWidth, ['full', '720', '480', '240', '160'], 'full');
    const image = (
      <img
        src={src}
        alt={text(props.alt)}
        loading="lazy"
        style={aspect === 'auto' ? undefined : { aspectRatio: aspect, objectFit: 'cover' }}
      />
    );
    return (
      <figure
        className={classes('wb-image', alignClass(props.align), props.rounded !== false && 'wb-image-rounded')}
        style={maxWidth === 'full' ? undefined : { maxWidth: `${maxWidth}px` }}
      >
        {props.link ? (
          <SiteLink link={props.link} fallback="span">
            {image}
          </SiteLink>
        ) : (
          image
        )}
        {text(props.caption) && <figcaption>{props.caption}</figcaption>}
      </figure>
    );
  },
};

type ButtonsProps = { buttons: unknown; align: string };

export const ButtonGroup: BlockDefinition<ButtonsProps> = {
  type: 'Buttons',
  version: 1,
  label: 'Buttons',
  category: 'content',
  documents: ALL_DOCS,
  fields: { buttons: buttonsField, align: alignField },
  defaultProps: { buttons: [{ label: 'Get in touch', link: null, style: 'primary' }], align: 'left' },
  render: ({ props }: BlockRenderProps<ButtonsProps>) => (
    <div className={alignClass(props.align)}>
      <Buttons items={props.buttons} align={props.align} />
    </div>
  ),
};

type VideoProps = { provider: string; videoId: string; title: string };

const VIDEO_ID = /^[A-Za-z0-9_-]{6,20}$/;

export const Video: BlockDefinition<VideoProps> = {
  type: 'Video',
  version: 1,
  label: 'Video',
  category: 'content',
  fields: {
    provider: {
      type: 'radio',
      label: 'Provider',
      options: [
        { label: 'YouTube', value: 'youtube' },
        { label: 'Vimeo', value: 'vimeo' },
      ],
    },
    videoId: { type: 'text', label: 'Video ID (from the video URL)' },
    title: { type: 'text', label: 'Title (for screen readers)' },
  },
  defaultProps: { provider: 'youtube', videoId: '', title: 'Video' },
  css: `.wb-video{position:relative;aspect-ratio:16/9;border-radius:var(--wb-radius);overflow:hidden;background:#000}.wb-video iframe{position:absolute;inset:0;width:100%;height:100%;border:0}`,
  render: function VideoBlock({ props }: BlockRenderProps<VideoProps>) {
    const { mode, t } = useSite();
    const id = VIDEO_ID.test(text(props.videoId)) ? props.videoId : '';
    if (!id) {
      return mode === 'edit' ? <div className="wb-empty">{t('Enter a YouTube or Vimeo video ID')}</div> : null;
    }
    const src =
      props.provider === 'vimeo'
        ? `https://player.vimeo.com/video/${id}`
        : `https://www.youtube-nocookie.com/embed/${id}`;
    return (
      <div className="wb-video">
        <iframe
          src={src}
          title={text(props.title) || 'Video'}
          loading="lazy"
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
        />
      </div>
    );
  },
};

type IconListProps = { items: unknown; icon: string; columns: number };

export const IconList: BlockDefinition<IconListProps> = {
  type: 'IconList',
  version: 1,
  label: 'Icon list',
  category: 'content',
  documents: ALL_DOCS,
  fields: {
    icon: { type: 'select', label: 'Icon', options: ICON_OPTIONS.filter((option) => option.value) },
    columns: {
      type: 'select',
      label: 'Columns',
      options: [
        { label: '1', value: 1 },
        { label: '2', value: 2 },
        { label: '3', value: 3 },
      ],
    },
    items: {
      type: 'array',
      label: 'Items',
      summaryProp: 'text',
      defaultItemProps: { text: 'Item' },
      arrayFields: { text: { type: 'text', label: 'Text' } },
    },
  },
  defaultProps: {
    icon: 'check',
    columns: 1,
    items: [{ text: 'Fast delivery' }, { text: 'Friendly support' }, { text: 'Fair prices' }],
  },
  css: `.wb-iconlist{list-style:none;margin:0;padding:0;display:grid;gap:10px 24px}.wb-iconlist li{display:flex;gap:10px;align-items:flex-start}.wb-iconlist svg{flex:none;color:var(--wb-primary);margin-top:2px}.wb-tone-primary .wb-iconlist svg,.wb-tone-dark .wb-iconlist svg{color:inherit}`,
  render: ({ props }: BlockRenderProps<IconListProps>) => {
    const items = list<{ text: string }>(props.items).filter((item) => text(item.text));
    const columns = Math.min(3, Math.max(1, Math.round(Number(props.columns) || 1)));
    return (
      <ul className="wb-iconlist" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {items.map((item, index) => (
          <li key={index}>
            <Icon name={props.icon} size={20} />
            <span>{item.text}</span>
          </li>
        ))}
      </ul>
    );
  },
};

type CardProps = {
  image: string;
  icon: string;
  title: string;
  body: string;
  link: LinkValue | null;
  linkLabel: string;
};

export const Card: BlockDefinition<CardProps> = {
  type: 'Card',
  version: 1,
  label: 'Card',
  category: 'content',
  fields: {
    image: { type: 'image', label: 'Image' },
    icon: { type: 'select', label: 'Icon', options: ICON_OPTIONS },
    title: { type: 'text', label: 'Title' },
    body: { type: 'textarea', label: 'Text' },
    link: { type: 'link', label: 'Link' },
    linkLabel: { type: 'text', label: 'Link label' },
  },
  defaultProps: { image: '', icon: '', title: 'Card title', body: 'A short description.', link: null, linkLabel: '' },
  css: `
.wb-cardblock{display:flex;flex-direction:column;height:100%;overflow:hidden;padding:0}
.wb-cardblock img{aspect-ratio:16/10;object-fit:cover;width:100%}
.wb-cardblock-body{padding:22px;display:flex;flex-direction:column;gap:8px;flex:1}
.wb-cardblock-body h3{margin:0}
.wb-cardblock-body p{margin:0}
.wb-cardblock-icon{width:44px;height:44px;border-radius:var(--wb-radius);display:grid;place-items:center;background:var(--wb-surface);color:var(--wb-primary)}
.wb-cardblock-link{margin-top:auto;font-weight:600;text-decoration:none}
`,
  render: ({ props }: BlockRenderProps<CardProps>) => {
    const image = safeImageUrl(props.image);
    return (
      <article className="wb-card wb-cardblock">
        {image && <img src={image} alt="" loading="lazy" />}
        <div className="wb-cardblock-body">
          {props.icon && (
            <div className="wb-cardblock-icon">
              <Icon name={props.icon} />
            </div>
          )}
          {text(props.title) && <h3>{props.title}</h3>}
          {text(props.body) && <p className="wb-muted">{props.body}</p>}
          {props.link && text(props.linkLabel) && (
            <SiteLink link={props.link} className="wb-cardblock-link" fallback="none">
              {props.linkLabel} →
            </SiteLink>
          )}
        </div>
      </article>
    );
  },
};

export const contentBlocks = [Heading, RichText, Image, ButtonGroup, Video, IconList, Card];
