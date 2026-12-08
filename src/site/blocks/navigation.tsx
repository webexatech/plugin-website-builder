import React from 'react';
import { SiteLink, useLink, useSite } from '../context';
import { pageHref, safeImageUrl } from '../links';
import type { BlockDefinition, BlockRenderProps, LinkValue } from '../types';
import { classes, list, text, toneClass, toneField } from './shared';

type NavLink = { label: string; link: LinkValue | null };

type NavBarProps = {
  logo: string;
  logoAlt: string;
  brand: string;
  links: unknown;
  ctaLabel: string;
  ctaLink: LinkValue | null;
  sticky: boolean | string;
  tone: string;
};

const linkItemField = {
  type: 'array' as const,
  label: 'Links',
  summaryProp: 'label',
  defaultItemProps: { label: 'Link', link: null },
  arrayFields: {
    label: { type: 'text' as const, label: 'Label' },
    link: { type: 'link' as const, label: 'Link' },
  },
};

export const NavBar: BlockDefinition<NavBarProps> = {
  type: 'NavBar',
  version: 1,
  label: 'Navigation bar',
  category: 'navigation',
  documents: ['header'],
  fields: {
    logo: { type: 'image', label: 'Logo' },
    logoAlt: { type: 'text', label: 'Logo description' },
    brand: { type: 'text', label: 'Site name (shown next to the logo)' },
    links: linkItemField,
    ctaLabel: { type: 'text', label: 'Button label' },
    ctaLink: { type: 'link', label: 'Button link' },
    sticky: {
      type: 'radio',
      label: 'Stick to top when scrolling',
      options: [
        { label: 'Yes', value: true },
        { label: 'No', value: false },
      ],
    },
    tone: toneField,
  },
  defaultProps: {
    logo: '',
    logoAlt: '',
    brand: 'Your company',
    links: [],
    ctaLabel: 'Contact us',
    ctaLink: null,
    sticky: true,
    tone: 'default',
  },
  css: `
.wb-nav{border-bottom:1px solid var(--wb-border);z-index:50}
.wb-nav-sticky{position:sticky;top:0}
.wb-nav-inner{display:flex;align-items:center;gap:24px;min-height:68px}
.wb-nav-brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:1.15rem;text-decoration:none;color:inherit!important;font-family:var(--wb-font-heading);margin-right:auto}
.wb-nav-brand img{max-height:40px;width:auto}
.wb-nav-links{display:flex;align-items:center;gap:6px;list-style:none;margin:0;padding:0}
.wb-nav-links a{display:block;padding:8px 12px;border-radius:var(--wb-radius);text-decoration:none;color:inherit;font-weight:500}
.wb-nav-links a:hover{background:rgba(127,127,127,.12)}
.wb-nav-links a[aria-current="page"]{color:var(--wb-primary)}
.wb-tone-primary .wb-nav-links a[aria-current="page"],.wb-tone-dark .wb-nav-links a[aria-current="page"]{color:inherit;text-decoration:underline}
.wb-nav-mobile{display:none;position:relative}
.wb-nav-mobile summary{list-style:none;cursor:pointer;padding:8px 10px;border:1px solid var(--wb-border);border-radius:var(--wb-radius);font-weight:600}
.wb-nav-mobile summary::-webkit-details-marker{display:none}
.wb-nav-mobile-panel{position:absolute;right:0;top:calc(100% + 8px);min-width:240px;background:var(--wb-bg);color:var(--wb-text);border:1px solid var(--wb-border);border-radius:var(--wb-radius);box-shadow:0 16px 40px rgba(15,23,42,.14);padding:8px}
.wb-nav-mobile-panel .wb-nav-links{flex-direction:column;align-items:stretch}
.wb-nav-mobile-panel .wb-btn{width:100%;margin-top:8px}
@media (max-width:860px){.wb-nav-desktop{display:none!important}.wb-nav-mobile{display:block}}
`,
  render: function NavBarBlock({ props }: BlockRenderProps<NavBarProps>) {
    const site = useSite();
    const logo = safeImageUrl(props.logo);
    const links = list<NavLink>(props.links).filter((item) => text(item.label));
    const home = pageHref(site.basePath, '/');
    const currentId = site.page?.id;
    const renderLinks = () => (
      <ul className="wb-nav-links">
        {links.map((item, index) => (
          <li key={index}>
            <CurrentAwareLink link={item.link} currentId={currentId}>
              {item.label}
            </CurrentAwareLink>
          </li>
        ))}
      </ul>
    );
    const cta = text(props.ctaLabel) ? (
      <SiteLink link={props.ctaLink} className="wb-btn wb-btn-primary" fallback="none">
        {props.ctaLabel}
      </SiteLink>
    ) : null;
    return (
      <header
        className={classes(
          'wb-nav',
          toneClass(props.tone),
          props.sticky !== false && props.sticky !== 'false' && 'wb-nav-sticky',
        )}
      >
        <nav className="wb-container wb-nav-inner" aria-label={site.t('Main')}>
          <a className="wb-nav-brand" href={home}>
            {logo && <img src={logo} alt={text(props.logoAlt) || text(props.brand)} />}
            {text(props.brand) && <span>{props.brand}</span>}
          </a>
          <div className="wb-nav-desktop" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            {renderLinks()}
            {cta}
          </div>
          <details className="wb-nav-mobile">
            <summary>{site.t('Menu')}</summary>
            <div className="wb-nav-mobile-panel">
              {renderLinks()}
              {cta}
            </div>
          </details>
        </nav>
      </header>
    );
  },
};

function CurrentAwareLink(props: { link: LinkValue | null; currentId?: number; children: React.ReactNode }) {
  const resolved = useLink(props.link);
  if (!resolved) {
    return <span>{props.children}</span>;
  }
  const current = props.link?.kind === 'page' && props.currentId !== undefined && props.link.pageId === props.currentId;
  return (
    <a
      href={resolved.href}
      aria-current={current ? 'page' : undefined}
      target={resolved.newTab ? '_blank' : undefined}
      rel={resolved.newTab ? 'noopener noreferrer' : undefined}
    >
      {props.children}
    </a>
  );
}

type FooterColumn = { title: string; links: unknown };
type FooterProps = {
  brand: string;
  about: string;
  columns: unknown;
  bottomText: string;
  tone: string;
};

export const Footer: BlockDefinition<FooterProps> = {
  type: 'Footer',
  version: 1,
  label: 'Footer',
  category: 'navigation',
  documents: ['footer'],
  fields: {
    brand: { type: 'text', label: 'Site name' },
    about: { type: 'textarea', label: 'Short description' },
    columns: {
      type: 'array',
      label: 'Link columns',
      max: 4,
      summaryProp: 'title',
      defaultItemProps: { title: 'Company', links: [] },
      arrayFields: {
        title: { type: 'text', label: 'Title' },
        links: linkItemField,
      },
    },
    bottomText: { type: 'text', label: 'Bottom line ({year} becomes the current year)' },
    tone: toneField,
  },
  defaultProps: {
    brand: 'Your company',
    about: 'A short line about what you do and where you are.',
    columns: [],
    bottomText: '© {year} Your company. All rights reserved.',
    tone: 'dark',
  },
  css: `
.wb-footer{padding:56px 0 28px}
.wb-footer-top{display:grid;grid-template-columns:1.4fr repeat(var(--wb-footer-cols,3),1fr);gap:32px}
.wb-footer h2{font-size:1.2rem}
.wb-footer h3{font-size:.85rem;text-transform:uppercase;letter-spacing:.08em;opacity:.75}
.wb-footer ul{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.wb-footer a{text-decoration:none}
.wb-footer a:hover{text-decoration:underline}
.wb-footer-bottom{margin-top:40px;padding-top:20px;border-top:1px solid rgba(127,127,127,.25);font-size:.9rem}
@media (max-width:800px){.wb-footer-top{grid-template-columns:1fr 1fr}}
@media (max-width:520px){.wb-footer-top{grid-template-columns:1fr}}
`,
  render: ({ props }: BlockRenderProps<FooterProps>) => {
    const columns = list<FooterColumn>(props.columns);
    const bottom = text(props.bottomText).replace(/\{year\}/g, String(new Date().getFullYear()));
    return (
      <footer className={classes('wb-footer', toneClass(props.tone))}>
        <div className="wb-container">
          <div
            className="wb-footer-top"
            style={{ ['--wb-footer-cols' as string]: String(Math.max(1, columns.length)) }}
          >
            <div>
              {text(props.brand) && <h2>{props.brand}</h2>}
              {text(props.about) && <p className="wb-muted">{props.about}</p>}
            </div>
            {columns.map((column, index) => (
              <div key={index}>
                {text(column.title) && <h3>{column.title}</h3>}
                <ul>
                  {list<NavLink>(column.links)
                    .filter((item) => text(item.label))
                    .map((item, i) => (
                      <li key={i}>
                        <SiteLink link={item.link} fallback="span">
                          {item.label}
                        </SiteLink>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
          {bottom && <div className="wb-footer-bottom wb-muted">{bottom}</div>}
        </div>
      </footer>
    );
  },
};

export const navigationBlocks = [NavBar, Footer];
