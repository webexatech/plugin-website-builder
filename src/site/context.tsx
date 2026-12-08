import React, { createContext, useContext } from 'react';
import { resolveLink } from './links';
import type { SiteRenderContext } from './types';

const SiteContext = createContext<SiteRenderContext | null>(null);

export const SiteContextProvider = SiteContext.Provider;

export function useSite(): SiteRenderContext {
  const context = useContext(SiteContext);
  if (!context) {
    throw new Error('Website blocks must be rendered inside SiteContextProvider');
  }
  return context;
}

/** Resolve a link field value to an href for the current site. */
export function useLink(link: unknown) {
  const site = useSite();
  return resolveLink(link, { basePath: site.basePath, pages: site.pages });
}

export function SiteLink(props: {
  link: unknown;
  className?: string;
  children: React.ReactNode;
  /** Rendered when the link is empty or unsafe. Defaults to a span with the same class. */
  fallback?: 'span' | 'none';
}) {
  const resolved = useLink(props.link);
  if (!resolved) {
    if (props.fallback === 'none') {
      return null;
    }
    return <span className={props.className}>{props.children}</span>;
  }
  return (
    <a
      className={props.className}
      href={resolved.href}
      target={resolved.newTab ? '_blank' : undefined}
      rel={resolved.newTab ? 'noopener noreferrer' : undefined}
    >
      {props.children}
    </a>
  );
}
