import { ArrowLeftOutlined, EditOutlined, ExportOutlined, PlusOutlined } from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  ColorPicker,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DOMAIN_PATTERN, PAGE_PATH_PATTERN, SLUG_PATTERN } from '../../common/constants';
import type { BlockRegistry } from '../../site/registry';
import { DEFAULT_THEME, FONT_OPTIONS, normalizeTheme, themeCss } from '../../site/theme';
import type { PageInfo, Theme, ThemeColors } from '../../site/types';
import { Editor, EditorTarget } from '../editor/Editor';
import { useT } from '../locale';
import {
  BuilderInfo,
  CollectionInfo,
  errorMessage,
  PageRecord,
  siteUrl,
  SiteRecord,
  titleKey,
  WebsiteApi,
} from './services';

interface SiteDetailProps {
  api: WebsiteApi;
  registry: BlockRegistry;
  info: BuilderInfo;
  site: SiteRecord;
  onBack: () => void;
  onChanged: () => Promise<void>;
}

function PageDialog(props: {
  open: boolean;
  page: PageRecord | null;
  collections: CollectionInfo[];
  onCancel: () => void;
  onSubmit: (values: Partial<PageRecord>) => Promise<void>;
}) {
  const t = useT();
  const [form] = Form.useForm();
  const [busy, setBusy] = useState(false);
  const path = Form.useWatch('path', form) ?? '';
  const dynamic = typeof path === 'string' && path.includes(':');
  useEffect(() => {
    if (props.open) {
      form.setFieldsValue(props.page ?? { title: '', path: '/', recordCollection: null, showInSitemap: true, seo: {} });
    }
  }, [props.open, props.page, form]);
  return (
    <Modal
      open={props.open}
      title={props.page ? t('Page settings') : t('New page')}
      okText={props.page ? t('Save') : t('Create')}
      confirmLoading={busy}
      onCancel={props.onCancel}
      destroyOnClose
      onOk={async () => {
        const values = await form.validateFields();
        setBusy(true);
        try {
          await props.onSubmit(values);
        } finally {
          setBusy(false);
        }
      }}
    >
      <Form form={form} layout="vertical" preserve={false}>
        <Form.Item name="title" label={t('Page title')} rules={[{ required: true, message: t('Enter a page title') }]}>
          <Input autoFocus />
        </Form.Item>
        <Form.Item
          name="path"
          label={t('Path')}
          extra={t('For example /about. Use :name for pages that show a record, for example /products/:slug.')}
          rules={[
            { required: true, message: t('Enter a path') },
            {
              pattern: PAGE_PATH_PATTERN,
              message: t('A page path starts with / and uses lowercase letters, digits, hyphens and :parameters'),
            },
          ]}
        >
          <Input placeholder="/about" />
        </Form.Item>
        {dynamic && (
          <Form.Item
            name="recordCollection"
            label={t('Show records from')}
            extra={t('Each :name in the path must be a field of this collection.')}
            rules={[{ required: true, message: t('Choose a collection') }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              options={props.collections.map((collection) => ({
                label: `${t(titleKey(collection.title, collection.name))} (${collection.name})`,
                value: collection.name,
              }))}
            />
          </Form.Item>
        )}
        <Form.Item
          name={['seo', 'title']}
          label={t('Title for search engines')}
          extra={
            dynamic
              ? t('You can use {{a}} placeholders, for example {{b}}.', { a: '{{field}}', b: '{{title}}' })
              : undefined
          }
        >
          <Input />
        </Form.Item>
        <Form.Item name={['seo', 'description']} label={t('Description for search engines')}>
          <Input.TextArea rows={2} maxLength={300} showCount />
        </Form.Item>
        <Form.Item name={['seo', 'ogImage']} label={t('Social sharing image URL')}>
          <Input placeholder="https://…" />
        </Form.Item>
        <Space size="large">
          <Form.Item name="showInSitemap" valuePropName="checked" noStyle>
            <Checkbox>{t('List in sitemap')}</Checkbox>
          </Form.Item>
          <Form.Item name={['seo', 'noindex']} valuePropName="checked" noStyle>
            <Checkbox>{t('Hide from search engines')}</Checkbox>
          </Form.Item>
        </Space>
      </Form>
    </Modal>
  );
}

function PagesTab(props: {
  api: WebsiteApi;
  info: BuilderInfo;
  site: SiteRecord;
  pages: PageRecord[];
  loading: boolean;
  collections: CollectionInfo[];
  reload: () => Promise<void>;
  edit: (target: EditorTarget) => void;
}) {
  const t = useT();
  const { message, modal } = App.useApp();
  const [dialog, setDialog] = useState<{ page: PageRecord | null } | null>(null);
  const { api, site, info } = props;

  return (
    <>
      <Space style={{ marginBottom: 16 }} wrap>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setDialog({ page: null })}>
          {t('New page')}
        </Button>
        <Button icon={<EditOutlined />} onClick={() => props.edit({ kind: 'header' })}>
          {t('Edit header')}
        </Button>
        <Button icon={<EditOutlined />} onClick={() => props.edit({ kind: 'footer' })}>
          {t('Edit footer')}
        </Button>
      </Space>
      <Table<PageRecord>
        rowKey="id"
        loading={props.loading}
        dataSource={props.pages}
        pagination={false}
        columns={[
          { title: t('Page title'), dataIndex: 'title' },
          {
            title: t('Path'),
            dataIndex: 'path',
            render: (path: string, page) =>
              path.includes(':') || page.status !== 'published' ? (
                <Typography.Text code>{path}</Typography.Text>
              ) : (
                <a href={siteUrl(info.sitePathPrefix, site.slug, path)} target="_blank" rel="noopener noreferrer">
                  <Typography.Text code>{path}</Typography.Text> <ExportOutlined aria-hidden="true" />
                </a>
              ),
          },
          {
            title: t('Status'),
            dataIndex: 'status',
            render: (status: string, page) =>
              status !== 'published' ? (
                <Tag>{t('Draft')}</Tag>
              ) : page.hasChanges ? (
                <Tag color="orange">{t('Unpublished changes')}</Tag>
              ) : (
                <Tag color="green">{t('Published')}</Tag>
              ),
          },
          {
            title: t('Actions'),
            key: 'actions',
            render: (_, page) => (
              <Space wrap>
                <Button size="small" type="primary" onClick={() => props.edit({ kind: 'page', pageId: page.id })}>
                  {t('Edit content')}
                </Button>
                <Button size="small" onClick={() => setDialog({ page })}>
                  {t('Settings')}
                </Button>
                <Button
                  size="small"
                  onClick={async () => {
                    try {
                      await api.publishPage(page.id);
                      message.success(t('Published'));
                      await props.reload();
                    } catch (error) {
                      message.error(errorMessage(error));
                    }
                  }}
                >
                  {t('Publish')}
                </Button>
                <Button
                  size="small"
                  danger
                  onClick={() =>
                    modal.confirm({
                      title: t('Delete this page?'),
                      okButtonProps: { danger: true },
                      okText: t('Delete'),
                      onOk: async () => {
                        try {
                          await api.destroyPage(page.id);
                          await props.reload();
                        } catch (error) {
                          message.error(errorMessage(error));
                        }
                      },
                    })
                  }
                >
                  {t('Delete')}
                </Button>
              </Space>
            ),
          },
        ]}
      />
      <PageDialog
        open={dialog !== null}
        page={dialog?.page ?? null}
        collections={props.collections}
        onCancel={() => setDialog(null)}
        onSubmit={async (values) => {
          try {
            if (dialog?.page) {
              await api.updatePage(dialog.page.id, values);
            } else {
              await api.createPage({ ...values, siteId: site.id, draft: { root: { props: {} }, content: [] } });
            }
            setDialog(null);
            await props.reload();
          } catch (error) {
            message.error(errorMessage(error));
          }
        }}
      />
    </>
  );
}

function SettingsTab(props: { api: WebsiteApi; site: SiteRecord; onSaved: () => Promise<void> }) {
  const t = useT();
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    form.setFieldsValue({ ...props.site, seo: props.site.seo ?? {} });
  }, [props.site, form]);
  return (
    <Form
      form={form}
      layout="vertical"
      style={{ maxWidth: 640 }}
      onFinish={async (values) => {
        setBusy(true);
        try {
          await props.api.updateSite(props.site.id, values);
          message.success(t('Saved'));
          await props.onSaved();
        } catch (error) {
          message.error(errorMessage(error));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Form.Item name="title" label={t('Site name')} rules={[{ required: true, message: t('Enter a site name') }]}>
        <Input />
      </Form.Item>
      <Form.Item
        name="slug"
        label={t('URL name')}
        rules={[
          {
            required: true,
            pattern: SLUG_PATTERN,
            message: t('The URL name may contain lowercase letters, digits and hyphens'),
          },
        ]}
      >
        <Input />
      </Form.Item>
      <Form.Item name="enabled" label={t('Online')} valuePropName="checked">
        <Switch />
      </Form.Item>
      <Form.Item
        name="domains"
        label={t('Custom domains')}
        extra={t('Point these domains to this server; see the Hosting tab.')}
        rules={[
          {
            validator: async (_, value: string[] = []) => {
              const bad = value.find((domain) => !DOMAIN_PATTERN.test(domain.trim().toLowerCase()));
              if (bad) {
                throw new Error(t('Invalid domain: {{domain}}', { domain: bad }));
              }
            },
          },
        ]}
      >
        <Select mode="tags" tokenSeparators={[',', ' ']} placeholder="www.example.com" open={false} />
      </Form.Item>
      <Typography.Title level={5}>{t('Search engines and sharing')}</Typography.Title>
      <Form.Item
        name={['seo', 'titleSuffix']}
        label={t('Title suffix')}
        extra={t('Added after every page title, for example "| Acme".')}
      >
        <Input />
      </Form.Item>
      <Form.Item name={['seo', 'description']} label={t('Default description')}>
        <Input.TextArea rows={2} maxLength={300} showCount />
      </Form.Item>
      <Form.Item name={['seo', 'ogImage']} label={t('Default social sharing image URL')}>
        <Input placeholder="https://…" />
      </Form.Item>
      <Form.Item name={['seo', 'favicon']} label={t('Favicon URL')}>
        <Input placeholder="/storage/uploads/favicon.png" />
      </Form.Item>
      <Form.Item name={['seo', 'language']} label={t('Site language')} initialValue="en-US">
        <Select
          options={[
            { label: 'English', value: 'en-US' },
            { label: '简体中文', value: 'zh-CN' },
          ]}
        />
      </Form.Item>
      <Form.Item name={['seo', 'noindex']} valuePropName="checked">
        <Checkbox>{t('Hide the whole site from search engines')}</Checkbox>
      </Form.Item>
      <Button type="primary" htmlType="submit" loading={busy}>
        {t('Save')}
      </Button>
    </Form>
  );
}

const COLOR_LABELS: Record<keyof ThemeColors, string> = {
  primary: 'Primary',
  onPrimary: 'Text on primary',
  secondary: 'Secondary',
  background: 'Page background',
  surface: 'Light surface',
  text: 'Text',
  muted: 'Muted text',
  border: 'Borders',
  dark: 'Dark background',
  onDark: 'Text on dark',
};

function ThemeTab(props: { api: WebsiteApi; site: SiteRecord; onSaved: () => Promise<void> }) {
  const t = useT();
  const { message } = App.useApp();
  const [theme, setTheme] = useState<Theme>(() => normalizeTheme(props.site.theme));
  const [busy, setBusy] = useState(false);
  useEffect(() => setTheme(normalizeTheme(props.site.theme)), [props.site.theme]);
  const fonts = FONT_OPTIONS.map((font) => ({ label: font.label, value: font.value }));
  const previewCss = useMemo(() => themeCss(theme, '.wb-theme-preview'), [theme]);
  return (
    <Space align="start" size={32} wrap>
      <Space direction="vertical" size={16} style={{ minWidth: 320 }}>
        <Typography.Title level={5} style={{ margin: 0 }}>
          {t('Colours')}
        </Typography.Title>
        {(Object.keys(COLOR_LABELS) as (keyof ThemeColors)[]).map((key) => (
          <Space key={key} style={{ justifyContent: 'space-between', width: '100%' }}>
            <span id={`wb-color-${key}`}>{t(COLOR_LABELS[key])}</span>
            <ColorPicker
              aria-labelledby={`wb-color-${key}`}
              showText
              disabledAlpha
              value={theme.colors[key]}
              onChange={(color) => setTheme({ ...theme, colors: { ...theme.colors, [key]: color.toHexString() } })}
            />
          </Space>
        ))}
        <Typography.Title level={5} style={{ margin: 0 }}>
          {t('Typography and layout')}
        </Typography.Title>
        <Form layout="vertical">
          <Form.Item label={t('Heading font')}>
            <Select
              value={theme.headingFont}
              options={fonts}
              onChange={(headingFont) => setTheme({ ...theme, headingFont })}
            />
          </Form.Item>
          <Form.Item label={t('Body font')}>
            <Select value={theme.bodyFont} options={fonts} onChange={(bodyFont) => setTheme({ ...theme, bodyFont })} />
          </Form.Item>
          <Form.Item label={t('Corner radius (px)')}>
            <InputNumber
              min={0}
              max={40}
              value={theme.radius}
              onChange={(radius) => setTheme({ ...theme, radius: radius ?? 0 })}
            />
          </Form.Item>
          <Form.Item label={t('Content width (px)')}>
            <InputNumber
              min={720}
              max={1600}
              step={20}
              value={theme.containerWidth}
              onChange={(containerWidth) =>
                setTheme({ ...theme, containerWidth: containerWidth ?? DEFAULT_THEME.containerWidth })
              }
            />
          </Form.Item>
          <Form.Item label={t('Base font size (px)')}>
            <InputNumber
              min={14}
              max={20}
              value={theme.baseSize}
              onChange={(baseSize) => setTheme({ ...theme, baseSize: baseSize ?? 16 })}
            />
          </Form.Item>
        </Form>
        <Space>
          <Button
            type="primary"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await props.api.updateSite(props.site.id, { theme });
                message.success(t('Saved'));
                await props.onSaved();
              } catch (error) {
                message.error(errorMessage(error));
              } finally {
                setBusy(false);
              }
            }}
          >
            {t('Save theme')}
          </Button>
          <Button onClick={() => setTheme(DEFAULT_THEME)}>{t('Reset to default')}</Button>
        </Space>
      </Space>
      <div style={{ minWidth: 320, flex: 1 }}>
        <style>{previewCss}</style>
        <div
          className="wb-theme-preview"
          aria-label={t('Preview')}
          style={{
            background: 'var(--wb-bg)',
            color: 'var(--wb-text)',
            fontFamily: 'var(--wb-font-body)',
            fontSize: 'var(--wb-base)',
            border: '1px solid var(--wb-border)',
            borderRadius: 'var(--wb-radius)',
            overflow: 'hidden',
          }}
        >
          <div style={{ padding: 24 }}>
            <div
              style={{
                color: 'var(--wb-primary)',
                fontWeight: 700,
                fontSize: 12,
                letterSpacing: '.08em',
                textTransform: 'uppercase',
              }}
            >
              {t('Preview')}
            </div>
            <h2 style={{ fontFamily: 'var(--wb-font-heading)', margin: '8px 0' }}>{t('A heading in your theme')}</h2>
            <p style={{ color: 'var(--wb-muted)' }}>{t('Body text and muted text look like this.')}</p>
            <span
              style={{
                display: 'inline-block',
                padding: '10px 18px',
                borderRadius: 'var(--wb-radius)',
                background: 'var(--wb-primary)',
                color: 'var(--wb-on-primary)',
                fontWeight: 600,
              }}
            >
              {t('Button')}
            </span>
          </div>
          <div style={{ padding: 24, background: 'var(--wb-surface)' }}>{t('Light surface section')}</div>
          <div style={{ padding: 24, background: 'var(--wb-dark)', color: 'var(--wb-on-dark)' }}>
            {t('Dark section')}
          </div>
        </div>
      </div>
    </Space>
  );
}

function HostingTab(props: { info: BuilderInfo; site: SiteRecord }) {
  const t = useT();
  const prefix = props.info.sitePathPrefix;
  const pathSnippet = `location ^~ ${prefix} {
    proxy_pass http://127.0.0.1:13000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}`;
  const domains = props.site.domains?.length ? props.site.domains.join(' ') : 'www.example.com';
  const domainSnippet = `server {
    listen 80;
    server_name ${domains};
    location / {
        proxy_pass http://127.0.0.1:13000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}`;
  return (
    <Space direction="vertical" size={16} style={{ maxWidth: 820 }}>
      <Typography.Paragraph>
        {t('This site is served at')}{' '}
        <a href={siteUrl(prefix, props.site.slug)} target="_blank" rel="noopener noreferrer">
          {siteUrl(prefix, props.site.slug)}
        </a>
      </Typography.Paragraph>
      <Alert
        type="info"
        showIcon
        message={t('Behind nginx (for example the NocoBase Docker image)')}
        description={t(
          'nginx sends unknown paths to the admin app. Add this location to the server block that serves NocoBase so site pages reach the NocoBase server. Replace 13000 with your app port.',
        )}
      />
      <Typography.Paragraph copyable={{ text: pathSnippet }}>
        <pre style={{ margin: 0 }}>{pathSnippet}</pre>
      </Typography.Paragraph>
      <Typography.Title level={5}>{t('Custom domains')}</Typography.Title>
      <Typography.Paragraph>
        {t(
          'Point the domain (DNS A or CNAME record) to this server, add it in Settings, then give it its own server block:',
        )}
      </Typography.Paragraph>
      <Typography.Paragraph copyable={{ text: domainSnippet }}>
        <pre style={{ margin: 0 }}>{domainSnippet}</pre>
      </Typography.Paragraph>
      <Typography.Paragraph type="secondary">
        {t(
          'Add HTTPS with your usual tool (for example certbot or Caddy). Without a proxy, NocoBase serves custom domains directly.',
        )}
      </Typography.Paragraph>
    </Space>
  );
}

export function SiteDetail(props: SiteDetailProps) {
  const t = useT();
  const { message } = App.useApp();
  const { api, site, info } = props;
  const [pages, setPages] = useState<PageRecord[]>([]);
  const [collections, setCollections] = useState<CollectionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<EditorTarget | null>(null);
  const [fresh, setFresh] = useState<SiteRecord>(site);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [list, record] = await Promise.all([api.listPages(site.id), api.getSite(site.id)]);
      setPages(list);
      setFresh(record);
    } catch (error) {
      message.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [api, site.id, message]);

  useEffect(() => {
    reload();
    api
      .collections()
      .then(setCollections)
      .catch((error) => message.error(errorMessage(error)));
  }, [reload, api, message]);

  const pageInfos = useMemo<PageInfo[]>(
    () =>
      pages.map((page) => ({
        id: page.id,
        title: page.title,
        path: page.path,
        recordCollection: page.recordCollection,
      })),
    [pages],
  );
  const onSaved = async () => {
    await reload();
    await props.onChanged();
  };

  return (
    <Card
      variant="borderless"
      title={
        <Space>
          <Button type="text" icon={<ArrowLeftOutlined />} onClick={props.onBack} aria-label={t('Back to websites')} />
          {fresh.title}
          {fresh.enabled ? <Tag color="green">{t('Online')}</Tag> : <Tag>{t('Offline')}</Tag>}
        </Space>
      }
      extra={
        <Button
          icon={<ExportOutlined />}
          href={siteUrl(info.sitePathPrefix, fresh.slug)}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('View site')}
        </Button>
      }
    >
      <Tabs
        items={[
          {
            key: 'pages',
            label: t('Pages'),
            children: (
              <PagesTab
                api={api}
                info={info}
                site={fresh}
                pages={pages}
                loading={loading}
                collections={collections}
                reload={reload}
                edit={setEditing}
              />
            ),
          },
          { key: 'settings', label: t('Settings'), children: <SettingsTab api={api} site={fresh} onSaved={onSaved} /> },
          { key: 'theme', label: t('Theme'), children: <ThemeTab api={api} site={fresh} onSaved={onSaved} /> },
          { key: 'hosting', label: t('Hosting'), children: <HostingTab info={info} site={fresh} /> },
        ]}
      />
      {editing && (
        <Editor
          api={api}
          registry={props.registry}
          site={fresh}
          pages={pageInfos}
          target={editing}
          sitePathPrefix={info.sitePathPrefix}
          onClose={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </Card>
  );
}
