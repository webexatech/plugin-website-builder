import sanitize from 'sanitize-html';

const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p'];
const TEXT_ALIGN = [/^(?:left|right|center|justify)$/];

/**
 * Clean rich text HTML with a fixed allowlist of tags, attributes and URL schemes. Runs in the editor and on the
 * server, so imported or API-written content can never inject script into an admin's browser or a public page.
 */
export function sanitizeRichText(html: string) {
  return sanitize(html, {
    allowedTags: [
      ...HEADINGS,
      'a',
      'b',
      'strong',
      'i',
      'em',
      'u',
      's',
      'strike',
      'code',
      'pre',
      'blockquote',
      'ul',
      'ol',
      'li',
      'br',
      'hr',
      'span',
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      ...Object.fromEntries(HEADINGS.map((tag) => [tag, ['style']])),
    },
    allowedStyles: Object.fromEntries(HEADINGS.map((tag) => [tag, { 'text-align': TEXT_ALIGN }])),
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => {
        const next: Record<string, string> = { href: attribs.href ?? '' };
        if (attribs.target === '_blank') {
          next.target = '_blank';
          next.rel = 'noopener noreferrer';
        }
        return { tagName, attribs: next };
      },
    },
  });
}
