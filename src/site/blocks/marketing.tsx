import React from 'react';
import { SiteLink } from '../context';
import { safeImageUrl } from '../links';
import type { BlockDefinition, BlockRenderProps, LinkValue } from '../types';
import { Icon, ICON_OPTIONS } from './icons';
import {
  alignField,
  Buttons,
  buttonsField,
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

type HeroProps = {
  eyebrow: string;
  title: string;
  subtitle: string;
  buttons: unknown;
  layout: string;
  image: string;
  imageAlt: string;
  tone: string;
  padding: string;
};

export const Hero: BlockDefinition<HeroProps> = {
  type: 'Hero',
  version: 1,
  label: 'Hero',
  category: 'marketing',
  fields: {
    eyebrow: { type: 'text', label: 'Eyebrow' },
    title: { type: 'textarea', label: 'Title' },
    subtitle: { type: 'textarea', label: 'Subtitle' },
    buttons: buttonsField,
    layout: {
      type: 'select',
      label: 'Layout',
      options: [
        { label: 'Centred', value: 'center' },
        { label: 'Text left, image right', value: 'split' },
        { label: 'Image right, text left (reversed)', value: 'split-reverse' },
        { label: 'Text over background image', value: 'cover' },
      ],
    },
    image: { type: 'image', label: 'Image' },
    imageAlt: { type: 'text', label: 'Image description' },
    tone: toneField,
    padding: paddingField,
  },
  defaultProps: {
    eyebrow: '',
    title: 'A headline that says what you do',
    subtitle: 'One or two sentences on who you help and why they should choose you.',
    buttons: [
      { label: 'Get a quote', link: null, style: 'primary' },
      { label: 'Our services', link: null, style: 'outline' },
    ],
    layout: 'center',
    image: '',
    imageAlt: '',
    tone: 'surface',
    padding: 'xl',
  },
  css: `
.wb-hero-inner{display:grid;gap:48px;align-items:center}
.wb-hero-split .wb-hero-inner,.wb-hero-split-reverse .wb-hero-inner{grid-template-columns:1.1fr 1fr}
.wb-hero-split-reverse .wb-hero-media{order:-1}
.wb-hero-center .wb-hero-copy{max-width:780px;margin:0 auto;text-align:center}
.wb-hero-center .wb-btn-row{justify-content:center}
.wb-hero-copy p{font-size:1.15rem;margin-bottom:28px}
.wb-hero-media img{width:100%;border-radius:calc(var(--wb-radius) * 1.5);aspect-ratio:4/3;object-fit:cover}
.wb-hero-center .wb-hero-media{max-width:960px;margin:0 auto;width:100%}
.wb-hero-cover{background-size:cover;background-position:center;position:relative;color:#fff}
.wb-hero-cover::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.7),rgba(0,0,0,.25))}
.wb-hero-cover .wb-hero-inner{position:relative}
.wb-hero-cover .wb-hero-copy{max-width:640px}
.wb-hero-cover .wb-muted{color:inherit;opacity:.9}
@media (max-width:860px){.wb-hero-split .wb-hero-inner,.wb-hero-split-reverse .wb-hero-inner{grid-template-columns:1fr}.wb-hero-split-reverse .wb-hero-media{order:0}}
`,
  render: ({ props }: BlockRenderProps<HeroProps>) => {
    const layout = pick(props.layout, ['center', 'split', 'split-reverse', 'cover'], 'center');
    const image = safeImageUrl(props.image);
    const cover = layout === 'cover' && image;
    return (
      <section
        className={classes('wb-hero', `wb-hero-${layout}`, !cover && toneClass(props.tone), padClass(props.padding))}
        style={cover ? { backgroundImage: `url(${JSON.stringify(image)})` } : undefined}
      >
        <div className="wb-container wb-hero-inner">
          <div className="wb-hero-copy">
            {text(props.eyebrow) && <div className="wb-eyebrow">{props.eyebrow}</div>}
            <h1>{text(props.title)}</h1>
            {text(props.subtitle) && <p className="wb-muted">{props.subtitle}</p>}
            <Buttons items={props.buttons} align={layout === 'center' ? 'center' : 'left'} />
          </div>
          {image && layout !== 'cover' && (
            <div className="wb-hero-media">
              <img src={image} alt={text(props.imageAlt)} />
            </div>
          )}
        </div>
      </section>
    );
  },
};

type FeatureItem = { icon: string; title: string; body: string; link: LinkValue | null };
type FeatureGridProps = {
  eyebrow: string;
  title: string;
  intro: string;
  columns: number;
  style: string;
  items: unknown;
  tone: string;
  padding: string;
};

export const FeatureGrid: BlockDefinition<FeatureGridProps> = {
  type: 'FeatureGrid',
  version: 1,
  label: 'Features / services',
  category: 'marketing',
  fields: {
    ...sectionHeadFields,
    columns: {
      type: 'select',
      label: 'Columns',
      options: [
        { label: '2', value: 2 },
        { label: '3', value: 3 },
        { label: '4', value: 4 },
      ],
    },
    style: {
      type: 'radio',
      label: 'Style',
      options: [
        { label: 'Cards', value: 'cards' },
        { label: 'Plain', value: 'plain' },
      ],
    },
    items: {
      type: 'array',
      label: 'Items',
      summaryProp: 'title',
      defaultItemProps: { icon: 'check', title: 'Feature', body: 'Describe the benefit.', link: null },
      arrayFields: {
        icon: { type: 'select', label: 'Icon', options: ICON_OPTIONS },
        title: { type: 'text', label: 'Title' },
        body: { type: 'textarea', label: 'Text' },
        link: { type: 'link', label: 'Link' },
      },
    },
    tone: toneField,
    padding: paddingField,
  },
  defaultProps: {
    eyebrow: 'What we do',
    title: 'Services built around you',
    intro: '',
    columns: 3,
    style: 'cards',
    items: [
      { icon: 'bolt', title: 'Fast turnaround', body: 'Tell visitors what makes this service valuable.', link: null },
      { icon: 'shield', title: 'Quality assured', body: 'Back it up with a concrete promise.', link: null },
      { icon: 'users', title: 'Expert team', body: 'Explain who does the work and how.', link: null },
    ],
    tone: 'default',
    padding: 'lg',
  },
  css: `
.wb-feature{display:flex;flex-direction:column;gap:10px}
.wb-feature h3{margin:0}
.wb-feature p{margin:0}
.wb-feature-icon{width:48px;height:48px;border-radius:var(--wb-radius);display:grid;place-items:center;background:var(--wb-surface);color:var(--wb-primary)}
.wb-tone-surface .wb-feature-icon{background:var(--wb-bg)}
.wb-tone-primary .wb-feature-icon,.wb-tone-dark .wb-feature-icon{background:rgba(255,255,255,.12);color:inherit}
.wb-feature a{font-weight:600;text-decoration:none;margin-top:4px}
`,
  render: ({ props }: BlockRenderProps<FeatureGridProps>) => {
    const items = list<FeatureItem>(props.items);
    const cards = props.style !== 'plain';
    return (
      <section className={classes(toneClass(props.tone), padClass(props.padding))}>
        <div className="wb-container">
          <SectionHead eyebrow={props.eyebrow} title={props.title} intro={props.intro} />
          <div className={classes('wb-grid', colsClass(props.columns))}>
            {items.map((item, index) => (
              <div key={index} className={classes('wb-feature', cards && 'wb-card')}>
                {item.icon && (
                  <div className="wb-feature-icon">
                    <Icon name={item.icon} />
                  </div>
                )}
                {text(item.title) && <h3>{item.title}</h3>}
                {text(item.body) && <p className="wb-muted">{item.body}</p>}
                {item.link && (
                  <SiteLink link={item.link} fallback="none">
                    {text(item.title) ? `${item.title} →` : '→'}
                  </SiteLink>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  },
};

type Testimonial = { quote: string; name: string; role: string; photo: string };
type TestimonialsProps = {
  eyebrow: string;
  title: string;
  intro: string;
  items: unknown;
  tone: string;
  padding: string;
};

export const Testimonials: BlockDefinition<TestimonialsProps> = {
  type: 'Testimonials',
  version: 1,
  label: 'Testimonials',
  category: 'marketing',
  fields: {
    ...sectionHeadFields,
    items: {
      type: 'array',
      label: 'Testimonials',
      summaryProp: 'name',
      defaultItemProps: { quote: 'They did a great job.', name: 'Customer name', role: 'Company', photo: '' },
      arrayFields: {
        quote: { type: 'textarea', label: 'Quote' },
        name: { type: 'text', label: 'Name' },
        role: { type: 'text', label: 'Role / company' },
        photo: { type: 'image', label: 'Photo' },
      },
    },
    tone: toneField,
    padding: paddingField,
  },
  defaultProps: {
    eyebrow: 'Testimonials',
    title: 'What our customers say',
    intro: '',
    items: [
      { quote: 'Quick, professional and easy to work with.', name: 'Asha Rao', role: 'Operations lead', photo: '' },
      { quote: 'The best decision we made this year.', name: 'Daniel Kim', role: 'Founder', photo: '' },
      { quote: 'Reliable quality, every single order.', name: 'Maria Lopez', role: 'Purchasing manager', photo: '' },
    ],
    tone: 'surface',
    padding: 'lg',
  },
  css: `
.wb-testimonial{margin:0;display:flex;flex-direction:column;gap:16px}
.wb-testimonial blockquote{margin:0;font-size:1.05rem}
.wb-testimonial figcaption{display:flex;gap:12px;align-items:center}
.wb-testimonial img{width:44px;height:44px;border-radius:50%;object-fit:cover}
.wb-testimonial strong{display:block}
`,
  render: ({ props }: BlockRenderProps<TestimonialsProps>) => {
    const items = list<Testimonial>(props.items).filter((item) => text(item.quote));
    return (
      <section className={classes(toneClass(props.tone), padClass(props.padding))}>
        <div className="wb-container">
          <SectionHead eyebrow={props.eyebrow} title={props.title} intro={props.intro} />
          <div className={classes('wb-grid', colsClass(Math.min(3, items.length || 1)))}>
            {items.map((item, index) => {
              const photo = safeImageUrl(item.photo);
              return (
                <figure key={index} className="wb-card wb-testimonial">
                  <blockquote>“{item.quote}”</blockquote>
                  <figcaption>
                    {photo && <img src={photo} alt="" loading="lazy" />}
                    <span>
                      <strong>{text(item.name)}</strong>
                      {text(item.role) && <span className="wb-muted">{item.role}</span>}
                    </span>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </div>
      </section>
    );
  },
};

type Plan = {
  name: string;
  price: string;
  period: string;
  description: string;
  features: string;
  highlighted: boolean | string;
  buttonLabel: string;
  link: LinkValue | null;
};
type PricingProps = { eyebrow: string; title: string; intro: string; plans: unknown; tone: string; padding: string };

export const Pricing: BlockDefinition<PricingProps> = {
  type: 'Pricing',
  version: 1,
  label: 'Pricing table',
  category: 'marketing',
  fields: {
    ...sectionHeadFields,
    plans: {
      type: 'array',
      label: 'Plans',
      max: 4,
      summaryProp: 'name',
      defaultItemProps: {
        name: 'Plan',
        price: '$0',
        period: '/month',
        description: '',
        features: 'Feature one\nFeature two',
        highlighted: false,
        buttonLabel: 'Choose plan',
        link: null,
      },
      arrayFields: {
        name: { type: 'text', label: 'Name' },
        price: { type: 'text', label: 'Price' },
        period: { type: 'text', label: 'Period' },
        description: { type: 'textarea', label: 'Description' },
        features: { type: 'textarea', label: 'Features (one per line)' },
        highlighted: {
          type: 'radio',
          label: 'Highlight',
          options: [
            { label: 'Yes', value: true },
            { label: 'No', value: false },
          ],
        },
        buttonLabel: { type: 'text', label: 'Button label' },
        link: { type: 'link', label: 'Button link' },
      },
    },
    tone: toneField,
    padding: paddingField,
  },
  defaultProps: {
    eyebrow: 'Pricing',
    title: 'Simple, transparent pricing',
    intro: '',
    plans: [
      {
        name: 'Starter',
        price: '$19',
        period: '/month',
        description: 'For individuals.',
        features: '1 project\nEmail support',
        highlighted: false,
        buttonLabel: 'Start',
        link: null,
      },
      {
        name: 'Business',
        price: '$49',
        period: '/month',
        description: 'For growing teams.',
        features: '10 projects\nPriority support\nReports',
        highlighted: true,
        buttonLabel: 'Choose Business',
        link: null,
      },
      {
        name: 'Enterprise',
        price: 'Custom',
        period: '',
        description: 'For large organisations.',
        features: 'Unlimited projects\nDedicated manager',
        highlighted: false,
        buttonLabel: 'Contact sales',
        link: null,
      },
    ],
    tone: 'default',
    padding: 'lg',
  },
  css: `
.wb-plan{display:flex;flex-direction:column;gap:14px;position:relative}
.wb-plan-highlight{border:2px solid var(--wb-primary);box-shadow:0 12px 32px rgba(15,23,42,.08)}
.wb-plan h3{margin:0}
.wb-plan-price{font-size:2.2rem;font-weight:800;font-family:var(--wb-font-heading);line-height:1}
.wb-plan-price span{font-size:1rem;font-weight:500;color:var(--wb-muted)}
.wb-plan ul{list-style:none;margin:0;padding:0;display:grid;gap:8px;flex:1}
.wb-plan li{display:flex;gap:8px}
.wb-plan li svg{color:var(--wb-primary);flex:none;margin-top:3px}
.wb-plan .wb-btn{width:100%}
`,
  render: ({ props }: BlockRenderProps<PricingProps>) => {
    const plans = list<Plan>(props.plans);
    return (
      <section className={classes(toneClass(props.tone), padClass(props.padding))}>
        <div className="wb-container">
          <SectionHead eyebrow={props.eyebrow} title={props.title} intro={props.intro} />
          <div className={classes('wb-grid', colsClass(Math.min(4, plans.length || 1)))}>
            {plans.map((plan, index) => {
              const highlighted = plan.highlighted === true || plan.highlighted === 'true';
              const features = text(plan.features)
                .split('\n')
                .map((line) => line.trim())
                .filter(Boolean);
              return (
                <div key={index} className={classes('wb-card', 'wb-plan', highlighted && 'wb-plan-highlight')}>
                  <h3>{text(plan.name)}</h3>
                  <div className="wb-plan-price">
                    {text(plan.price)} {text(plan.period) && <span>{plan.period}</span>}
                  </div>
                  {text(plan.description) && <p className="wb-muted">{plan.description}</p>}
                  <ul>
                    {features.map((feature, i) => (
                      <li key={i}>
                        <Icon name="check" size={16} />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  {text(plan.buttonLabel) && (
                    <SiteLink
                      link={plan.link}
                      className={classes('wb-btn', highlighted ? 'wb-btn-primary' : 'wb-btn-outline')}
                    >
                      {plan.buttonLabel}
                    </SiteLink>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  },
};

type FaqProps = { eyebrow: string; title: string; intro: string; items: unknown; tone: string; padding: string };

export const Faq: BlockDefinition<FaqProps> = {
  type: 'Faq',
  version: 1,
  label: 'FAQ',
  category: 'marketing',
  fields: {
    ...sectionHeadFields,
    items: {
      type: 'array',
      label: 'Questions',
      summaryProp: 'question',
      defaultItemProps: { question: 'Question?', answer: 'Answer.' },
      arrayFields: {
        question: { type: 'text', label: 'Question' },
        answer: { type: 'textarea', label: 'Answer' },
      },
    },
    tone: toneField,
    padding: paddingField,
  },
  defaultProps: {
    eyebrow: 'FAQ',
    title: 'Frequently asked questions',
    intro: '',
    items: [
      { question: 'How long does delivery take?', answer: 'Usually 3–5 working days.' },
      { question: 'Do you offer custom orders?', answer: 'Yes. Send us an enquiry with your requirements.' },
    ],
    tone: 'default',
    padding: 'lg',
  },
  css: `
.wb-faq{max-width:820px;margin:0 auto;display:grid;gap:12px}
.wb-faq details{border:1px solid var(--wb-border);border-radius:var(--wb-radius);background:var(--wb-bg);color:var(--wb-text)}
.wb-faq summary{cursor:pointer;padding:18px 20px;font-weight:600;list-style:none;display:flex;justify-content:space-between;gap:16px}
.wb-faq summary::-webkit-details-marker{display:none}
.wb-faq summary::after{content:"+";font-size:1.3rem;line-height:1;color:var(--wb-primary)}
.wb-faq details[open] summary::after{content:"–"}
.wb-faq-answer{padding:0 20px 18px;white-space:pre-line}
`,
  render: ({ props }: BlockRenderProps<FaqProps>) => {
    const items = list<{ question: string; answer: string }>(props.items).filter((item) => text(item.question));
    return (
      <section className={classes(toneClass(props.tone), padClass(props.padding))}>
        <div className="wb-container">
          <SectionHead eyebrow={props.eyebrow} title={props.title} intro={props.intro} />
          <div className="wb-faq">
            {items.map((item, index) => (
              <details key={index}>
                <summary>{item.question}</summary>
                <div className="wb-faq-answer wb-muted">{text(item.answer)}</div>
              </details>
            ))}
          </div>
        </div>
      </section>
    );
  },
};

type CtaProps = { title: string; body: string; buttons: unknown; tone: string; padding: string; align: string };

export const CallToAction: BlockDefinition<CtaProps> = {
  type: 'CallToAction',
  version: 1,
  label: 'Call to action',
  category: 'marketing',
  fields: {
    title: { type: 'text', label: 'Title' },
    body: { type: 'textarea', label: 'Text' },
    buttons: buttonsField,
    align: alignField,
    tone: toneField,
    padding: paddingField,
  },
  defaultProps: {
    title: 'Ready to get started?',
    body: 'Tell us what you need and we will get back to you within one working day.',
    buttons: [{ label: 'Contact us', link: null, style: 'primary' }],
    align: 'center',
    tone: 'primary',
    padding: 'lg',
  },
  css: `.wb-cta{max-width:760px}.wb-cta.wb-align-center{margin:0 auto}.wb-cta p{font-size:1.1rem;margin-bottom:24px}`,
  render: ({ props }: BlockRenderProps<CtaProps>) => (
    <section className={classes(toneClass(props.tone), padClass(props.padding))}>
      <div className="wb-container">
        <div className={classes('wb-cta', `wb-align-${pick(props.align, ['left', 'center', 'right'], 'center')}`)}>
          {text(props.title) && <h2>{props.title}</h2>}
          {text(props.body) && <p className="wb-muted">{props.body}</p>}
          <Buttons items={props.buttons} align={props.align} />
        </div>
      </div>
    </section>
  ),
};

type LogoCloudProps = { title: string; logos: unknown; tone: string; padding: string; grayscale: boolean | string };

export const LogoCloud: BlockDefinition<LogoCloudProps> = {
  type: 'LogoCloud',
  version: 1,
  label: 'Logo cloud',
  category: 'marketing',
  fields: {
    title: { type: 'text', label: 'Title' },
    logos: {
      type: 'array',
      label: 'Logos',
      summaryProp: 'name',
      defaultItemProps: { name: 'Client', image: '', link: null },
      arrayFields: {
        name: { type: 'text', label: 'Name' },
        image: { type: 'image', label: 'Logo' },
        link: { type: 'link', label: 'Link' },
      },
    },
    grayscale: {
      type: 'radio',
      label: 'Greyscale',
      options: [
        { label: 'Yes', value: true },
        { label: 'No', value: false },
      ],
    },
    tone: toneField,
    padding: paddingField,
  },
  defaultProps: { title: 'Trusted by teams at', logos: [], grayscale: true, tone: 'default', padding: 'md' },
  css: `
.wb-logos-title{text-align:center;font-weight:600;margin-bottom:24px}
.wb-logos{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:32px 48px}
.wb-logos img{max-height:44px;width:auto;max-width:160px}
.wb-logos-gray img{filter:grayscale(1);opacity:.7}
.wb-logos-name{font-weight:700;font-size:1.1rem;opacity:.7}
`,
  render: ({ props }: BlockRenderProps<LogoCloudProps>) => {
    const logos = list<{ name: string; image: string; link: LinkValue | null }>(props.logos);
    return (
      <section className={classes(toneClass(props.tone), padClass(props.padding))}>
        <div className="wb-container">
          {text(props.title) && <p className="wb-logos-title wb-muted">{props.title}</p>}
          <div className={classes('wb-logos', props.grayscale !== false && 'wb-logos-gray')}>
            {logos.map((logo, index) => {
              const image = safeImageUrl(logo.image);
              const content = image ? (
                <img src={image} alt={text(logo.name)} loading="lazy" />
              ) : (
                <span className="wb-logos-name">{text(logo.name)}</span>
              );
              return logo.link ? (
                <SiteLink key={index} link={logo.link} fallback="span">
                  {content}
                </SiteLink>
              ) : (
                <span key={index}>{content}</span>
              );
            })}
          </div>
        </div>
      </section>
    );
  },
};

type StatsProps = { eyebrow: string; title: string; intro: string; items: unknown; tone: string; padding: string };

export const Stats: BlockDefinition<StatsProps> = {
  type: 'Stats',
  version: 1,
  label: 'Stats',
  category: 'marketing',
  fields: {
    ...sectionHeadFields,
    items: {
      type: 'array',
      label: 'Numbers',
      max: 6,
      summaryProp: 'label',
      defaultItemProps: { value: '100+', label: 'Label' },
      arrayFields: {
        value: { type: 'text', label: 'Number' },
        label: { type: 'text', label: 'Label' },
      },
    },
    tone: toneField,
    padding: paddingField,
  },
  defaultProps: {
    eyebrow: '',
    title: '',
    intro: '',
    items: [
      { value: '25+', label: 'Years of experience' },
      { value: '1,200', label: 'Projects delivered' },
      { value: '98%', label: 'Customer satisfaction' },
      { value: '24h', label: 'Response time' },
    ],
    tone: 'dark',
    padding: 'md',
  },
  css: `.wb-stat{text-align:center}.wb-stat strong{display:block;font-family:var(--wb-font-heading);font-size:clamp(2rem,4vw,2.8rem);line-height:1.1}`,
  render: ({ props }: BlockRenderProps<StatsProps>) => {
    const items = list<{ value: string; label: string }>(props.items);
    return (
      <section className={classes(toneClass(props.tone), padClass(props.padding))}>
        <div className="wb-container">
          <SectionHead eyebrow={props.eyebrow} title={props.title} intro={props.intro} />
          <div className={classes('wb-grid', colsClass(Math.min(4, items.length || 1)))}>
            {items.map((item, index) => (
              <div key={index} className="wb-stat">
                <strong>{text(item.value)}</strong>
                <span className="wb-muted">{text(item.label)}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  },
};

export const marketingBlocks = [Hero, FeatureGrid, Testimonials, Pricing, Faq, CallToAction, LogoCloud, Stats];
