import { TEMPLATE_FORMAT } from '../common/constants';
import type { BlockRegistry } from '../site/registry';
import type { BlockNode, PageDocument } from '../site/types';
import type { SiteTemplate, TemplatePage } from './templates';

export const STARTERS = ['blank', 'business'] as const;
export type StarterName = (typeof STARTERS)[number];

/** Builds documents with stable, unique block ids. */
function builder(registry: BlockRegistry) {
  let counter = 0;
  const node = (type: string, props: Record<string, unknown> = {}): BlockNode => {
    counter += 1;
    const definition = registry.get(type);
    return {
      type,
      props: {
        ...(definition?.defaultProps ?? {}),
        ...props,
        id: `${type}-starter-${counter}`,
        _v: definition?.version ?? 1,
      },
    };
  };
  const doc = (...content: BlockNode[]): PageDocument => ({ root: { props: {} }, content });
  return { node, doc };
}

const pageLink = (pageId: number) => ({ kind: 'page', pageId });

/** Starter sites offered when creating a site. Page refs are local to the template and remapped on import. */
export function starterTemplate(name: string, registry: BlockRegistry): SiteTemplate {
  const { node, doc } = builder(registry);
  const pages: TemplatePage[] = [];
  const page = (ref: number, title: string, path: string, document: PageDocument) =>
    pages.push({ ref, title, path, seo: {}, recordCollection: null, showInSitemap: true, document });

  if (name === 'business') {
    const HOME = 1;
    const ABOUT = 2;
    const SERVICES = 3;
    const CONTACT = 4;
    const contactButton = { label: 'Get a quote', link: pageLink(CONTACT), style: 'primary' };
    page(
      HOME,
      'Home',
      '/',
      doc(
        node('Hero', {
          layout: 'split',
          eyebrow: 'Trusted since 1998',
          buttons: [contactButton, { label: 'Our services', link: pageLink(SERVICES), style: 'outline' }],
        }),
        node('LogoCloud', {
          logos: [{ name: 'Northwind' }, { name: 'Contoso' }, { name: 'Fabrikam' }, { name: 'Initech' }],
        }),
        node('FeatureGrid', {}),
        node('Stats', {}),
        node('Testimonials', {}),
        node('CallToAction', { buttons: [contactButton] }),
      ),
    );
    page(
      ABOUT,
      'About us',
      '/about',
      doc(
        node('Hero', {
          title: 'About us',
          subtitle: 'Who we are, what we believe in and how we work.',
          buttons: [],
          padding: 'lg',
        }),
        node('Section', {
          content: [
            node('Columns', {
              valign: 'center',
              col1: [
                node('Heading', { text: 'Our story', level: 'h2' }),
                node('RichText', {
                  content:
                    '<p>Tell visitors how the business started, what problem you solve and what makes your team different.</p>',
                }),
              ],
              col2: [
                node('IconList', {
                  items: [{ text: 'Family owned' }, { text: 'Certified experts' }, { text: 'Local and fast' }],
                }),
              ],
            }),
          ],
        }),
        node('CallToAction', { buttons: [contactButton] }),
      ),
    );
    page(
      SERVICES,
      'Services',
      '/services',
      doc(
        node('Hero', {
          title: 'Our services',
          subtitle: 'Everything we offer, explained simply.',
          buttons: [],
          padding: 'lg',
        }),
        node('FeatureGrid', { eyebrow: '', title: '', columns: 3 }),
        node('Pricing', {}),
        node('Faq', {}),
      ),
    );
    page(
      CONTACT,
      'Contact',
      '/contact',
      doc(
        node('Hero', {
          title: 'Contact us',
          subtitle: 'Send us a message and we will reply within one working day.',
          buttons: [],
          padding: 'lg',
        }),
        node('Form', {}),
      ),
    );
    return {
      format: TEMPLATE_FORMAT,
      blocks: registry.versions(),
      site: {
        title: 'Business',
        theme: {},
        seo: {},
        homePageRef: HOME,
        header: doc(
          node('NavBar', {
            links: [
              { label: 'About', link: pageLink(ABOUT) },
              { label: 'Services', link: pageLink(SERVICES) },
              { label: 'Contact', link: pageLink(CONTACT) },
            ],
            ctaLink: pageLink(CONTACT),
          }),
        ),
        footer: doc(
          node('Footer', {
            columns: [
              {
                title: 'Company',
                links: [
                  { label: 'About', link: pageLink(ABOUT) },
                  { label: 'Services', link: pageLink(SERVICES) },
                ],
              },
              { title: 'Get in touch', links: [{ label: 'Contact', link: pageLink(CONTACT) }] },
            ],
          }),
        ),
      },
      pages,
    };
  }

  page(1, 'Home', '/', doc(node('Hero', { buttons: [] })));
  return {
    format: TEMPLATE_FORMAT,
    blocks: registry.versions(),
    site: {
      title: 'Website',
      theme: {},
      seo: {},
      homePageRef: 1,
      header: doc(node('NavBar', { links: [], ctaLabel: '' })),
      footer: doc(node('Footer', {})),
    },
    pages,
  };
}
