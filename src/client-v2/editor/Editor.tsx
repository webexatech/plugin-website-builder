import { CloseOutlined, ExportOutlined } from '@ant-design/icons';
import { Puck, type Data } from '@puckeditor/core';
import '@puckeditor/core/no-external.css';
import { App, Button, Space, Tag, Tooltip } from 'antd';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SiteContextProvider } from '../../site/context';
import { BASE_CSS } from '../../site/css';
import { BlockRegistry, contentKey, normalizeDocument } from '../../site/registry';
import { normalizeTheme, themeCss } from '../../site/theme';
import type { BlockDataState, PageDocument, PageInfo, SiteRenderContext } from '../../site/types';
import { useT } from '../locale';
import { CollectionInfo, errorMessage, siteUrl, SiteRecord, titleKey, WebsiteApi } from '../admin/services';
import { buildPuckConfig } from './puckConfig';

export type EditorTarget = { kind: 'page'; pageId: number } | { kind: 'header' } | { kind: 'footer' };

export interface EditorProps {
  api: WebsiteApi;
  registry: BlockRegistry;
  site: SiteRecord;
  pages: PageInfo[];
  target: EditorTarget;
  sitePathPrefix: string;
  onClose: () => void;
}

const AUTOSAVE_MS = 1500;
const EDITOR_CSS = `.wb-editor-frame-part{pointer-events:none;opacity:.55}`;

/** Load data for blocks with a server `load` while editing, cached by block props. */
function useEditorBlockData(api: WebsiteApi, siteId: number, pageId: number | null) {
  const cache = useRef(new Map<string, BlockDataState<unknown>>());
  return useCallback(
    function useBlockData<T>(block: { id: string; type: string; props: Record<string, unknown> }): BlockDataState<T> {
      const { id: _id, ...rest } = block.props;
      const key = JSON.stringify([block.type, rest]);
      const [state, setState] = useState<BlockDataState<unknown>>(
        () => cache.current.get(key) ?? { loading: true, data: undefined },
      );
      useEffect(() => {
        const cached = cache.current.get(key);
        if (cached) {
          setState(cached);
          return undefined;
        }
        setState({ loading: true, data: undefined });
        let cancelled = false;
        const timer = setTimeout(async () => {
          try {
            const data = await api.loadBlock({
              siteId,
              pageId,
              block: { id: block.id, type: block.type, props: block.props },
            });
            const next = { loading: false, data };
            cache.current.set(key, next);
            if (!cancelled) {
              setState(next);
            }
          } catch (error) {
            if (!cancelled) {
              setState({ loading: false, data: undefined, error: errorMessage(error) });
            }
          }
        }, 400);
        return () => {
          cancelled = true;
          clearTimeout(timer);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [key]);
      return state as BlockDataState<T>;
    },
    [api, siteId, pageId],
  );
}

/** Puts the site's styles into Puck's preview iframe. */
function IframeStyles(props: { css: string; document?: Document; children: React.ReactNode }) {
  useEffect(() => {
    const doc = props.document;
    if (!doc) {
      return undefined;
    }
    const style = doc.createElement('style');
    style.setAttribute('data-website-builder', '');
    style.textContent = props.css;
    doc.head.appendChild(style);
    return () => style.remove();
  }, [props.document, props.css]);
  return <>{props.children}</>;
}

export function Editor(props: EditorProps) {
  const t = useT();
  const { message } = App.useApp();
  const { api, registry, site, target } = props;
  const [data, setData] = useState<PageDocument | null>(null);
  const [page, setPage] = useState<PageInfo | null>(null);
  const [collections, setCollections] = useState<CollectionInfo[]>([]);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const latest = useRef<PageDocument | null>(null);
  /** What is stored now; the editor reports changes that alter nothing (selection, normalising), which are not saved. */
  const stored = useRef('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [list, loaded] = await Promise.all([
          api.collections(),
          target.kind === 'page' ? api.getPage(target.pageId) : api.getSite(site.id),
        ]);
        if (cancelled) {
          return;
        }
        setCollections(list);
        let document: PageDocument | null;
        if (target.kind === 'page') {
          const record = loaded as Awaited<ReturnType<WebsiteApi['getPage']>>;
          setPage({ id: record.id, title: record.title, path: record.path, recordCollection: record.recordCollection });
          document = record.draft;
        } else {
          const record = loaded as SiteRecord;
          document = target.kind === 'header' ? record.headerDraft : record.footerDraft;
        }
        const migrated = registry.migrateDocument(normalizeDocument(document));
        latest.current = migrated;
        stored.current = contentKey(migrated);
        setData(migrated);
      } catch (error) {
        message.error(errorMessage(error));
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [api, registry, site.id, target, message]);

  const save = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const document = latest.current;
    if (!document) {
      return;
    }
    setSaving(true);
    try {
      if (target.kind === 'page') {
        await api.updatePage(target.pageId, { draft: document });
      } else {
        await api.updateSite(site.id, target.kind === 'header' ? { headerDraft: document } : { footerDraft: document });
      }
      stored.current = contentKey(document);
      setDirty(false);
    } catch (error) {
      message.error(errorMessage(error));
      throw error;
    } finally {
      setSaving(false);
    }
  }, [api, site.id, target, message]);

  const onChange = useCallback(
    (next: Data) => {
      latest.current = next as unknown as PageDocument;
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      if (contentKey(latest.current) === stored.current) {
        setDirty(false);
        return;
      }
      setDirty(true);
      timer.current = setTimeout(() => {
        save().catch(() => undefined);
      }, AUTOSAVE_MS);
    },
    [save],
  );

  const publish = useCallback(async () => {
    try {
      await save();
      if (target.kind === 'page') {
        await api.publishPage(target.pageId);
      } else {
        await api.publishPart(site.id, target.kind);
      }
      message.success(t('Published'));
    } catch (error) {
      message.error(errorMessage(error));
    }
  }, [api, save, site.id, target, message, t]);

  const close = useCallback(async () => {
    if (dirty) {
      try {
        await save();
      } catch {
        return;
      }
    }
    props.onClose();
  }, [dirty, save, props]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 's' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        save().catch(() => undefined);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save]);

  const theme = useMemo(() => normalizeTheme(site.theme), [site.theme]);
  const translatedCollections = useMemo(
    () =>
      collections.map((collection) => ({
        ...collection,
        title: titleKey(collection.title, collection.name),
        fields: collection.fields.map((field) => ({ ...field, title: titleKey(field.title, field.name) })),
      })),
    [collections],
  );
  const config = useMemo(
    () =>
      buildPuckConfig({
        registry,
        document: target.kind,
        t,
        api,
        collections: translatedCollections,
        pages: props.pages,
        recordCollection: page?.recordCollection ?? null,
        header: site.headerDraft ? registry.migrateDocument(site.headerDraft) : null,
        footer: site.footerDraft ? registry.migrateDocument(site.footerDraft) : null,
      }),
    [registry, target.kind, t, api, translatedCollections, props.pages, page, site.headerDraft, site.footerDraft],
  );
  const css = useMemo(() => {
    const blockCss = registry
      .list()
      .map((block) => block.css)
      .filter(Boolean)
      .join('\n');
    return `${themeCss(theme)}\n${BASE_CSS}\n${blockCss}\n${EDITOR_CSS}\nbody{margin:0}`;
  }, [registry, theme]);

  const useBlockData = useEditorBlockData(api, site.id, target.kind === 'page' ? target.pageId : null);
  const context = useMemo<SiteRenderContext>(
    () => ({
      mode: 'edit',
      site: { id: site.id, title: site.title, slug: site.slug, theme },
      page,
      pages: props.pages,
      record: null,
      query: {},
      basePath: `${props.sitePathPrefix}${site.slug}`,
      useBlockData,
      form: null,
      formToken: () => '',
      t,
    }),
    [site, theme, page, props.pages, props.sitePathPrefix, useBlockData, t],
  );

  const title =
    target.kind === 'page'
      ? `${site.title} · ${page?.title ?? ''}`
      : `${site.title} · ${target.kind === 'header' ? t('Header') : t('Footer')}`;
  const viewUrl = siteUrl(props.sitePathPrefix, site.slug, page?.path && !page.path.includes(':') ? page.path : '/');

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: '#fff',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Block names overflow by a pixel; the app's always-visible scrollbars would draw a bar beside each. */}
      <style>{'[data-puck-drawer-item] *{scrollbar-width:none}'}</style>
      {data ? (
        <SiteContextProvider value={context}>
          <Puck
            config={config}
            data={data as unknown as Data}
            onChange={onChange}
            onPublish={() => publish()}
            headerTitle={title}
            iframe={{ enabled: true }}
            height="100%"
            overrides={{
              iframe: ({ children, document }) => (
                <IframeStyles css={css} document={document}>
                  {children}
                </IframeStyles>
              ),
              headerActions: () => (
                <Space>
                  <Tag color={saving ? 'processing' : dirty ? 'warning' : 'success'}>
                    {saving ? t('Saving…') : dirty ? t('Unsaved changes') : t('Draft saved')}
                  </Tag>
                  <Tooltip title={t('Open the published site in a new tab')}>
                    <Button icon={<ExportOutlined />} href={viewUrl} target="_blank" rel="noopener noreferrer">
                      {t('View site')}
                    </Button>
                  </Tooltip>
                  <Button type="primary" onClick={() => publish()}>
                    {t('Publish')}
                  </Button>
                  <Button icon={<CloseOutlined />} onClick={() => close()} aria-label={t('Close editor')}>
                    {t('Close')}
                  </Button>
                </Space>
              ),
            }}
          />
        </SiteContextProvider>
      ) : (
        <div style={{ margin: 'auto' }} role="status" aria-busy="true">
          {t('Loading…')}
        </div>
      )}
    </div>,
    window.document.body,
  );
}
