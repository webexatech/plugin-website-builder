import { DownloadOutlined, ExportOutlined, PlusOutlined, UploadOutlined } from '@ant-design/icons';
import { App, Button, Card, Empty, Form, Input, Modal, Radio, Space, Table, Tag, Upload } from 'antd';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { SLUG_PATTERN } from '../../common/constants';
import { blockRegistry } from '../../site/registry';
import { useT } from '../locale';
import { BuilderInfo, createApi, errorMessage, Services, siteUrl, SiteRecord } from './services';
import { SiteDetail } from './SiteDetail';

/** Suggest a URL name from a title: "My Shop!" → "my-shop". */
export function slugify(title: string) {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function SiteForm(props: { mode: 'create' | 'import'; info: BuilderInfo | null }) {
  const t = useT();
  const form = Form.useFormInstance();
  return (
    <>
      <Form.Item name="title" label={t('Site name')} rules={[{ required: true, message: t('Enter a site name') }]}>
        <Input
          autoFocus
          onChange={(event) => {
            if (!form.isFieldTouched('slug')) {
              form.setFieldValue('slug', slugify(event.target.value));
            }
          }}
        />
      </Form.Item>
      <Form.Item
        name="slug"
        label={t('URL name')}
        extra={props.info ? `${window.location.origin}${props.info.sitePathPrefix}<${t('URL name')}>/` : undefined}
        rules={[
          { required: true, message: t('Enter a URL name') },
          { pattern: SLUG_PATTERN, message: t('The URL name may contain lowercase letters, digits and hyphens') },
        ]}
      >
        <Input />
      </Form.Item>
      {props.mode === 'create' && (
        <Form.Item name="starter" label={t('Start from')} initialValue="business">
          <Radio.Group
            options={[
              { label: t('Business website (home, about, services, contact)'), value: 'business' },
              { label: t('Blank site'), value: 'blank' },
            ]}
          />
        </Form.Item>
      )}
    </>
  );
}

/** The plugin's settings page. Runtime-agnostic: the v1 and v2 clients pass their own `services`. */
export const WebsiteSettings: React.FC<{ services: Services }> = ({ services }) => (
  <App>
    <WebsiteSettingsInner services={services} />
  </App>
);

const WebsiteSettingsInner: React.FC<{ services: Services }> = ({ services }) => {
  const t = useT();
  const { message, modal } = App.useApp();
  const api = useMemo(() => createApi(services), [services]);
  const [info, setInfo] = useState<BuilderInfo | null>(null);
  const [sites, setSites] = useState<SiteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [openSiteId, setOpenSiteId] = useState<number | null>(null);
  const [dialog, setDialog] = useState<'create' | 'import' | null>(null);
  const [template, setTemplate] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [form] = Form.useForm();

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [nextInfo, list] = await Promise.all([api.info(), api.listSites()]);
      setInfo(nextInfo);
      setSites(list);
    } catch (error) {
      message.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [api, message]);

  useEffect(() => {
    reload();
  }, [reload]);

  const submit = async () => {
    const values = await form.validateFields();
    setBusy(true);
    try {
      const created =
        dialog === 'import'
          ? await api.importSite({ template, title: values.title, slug: values.slug })
          : await api.createSite({ ...values, publish: true });
      setDialog(null);
      form.resetFields();
      await reload();
      setOpenSiteId(created.id);
    } catch (error) {
      message.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const exportSite = async (site: SiteRecord) => {
    try {
      const data = await api.exportSite(site.id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${site.slug}.website.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      message.error(errorMessage(error));
    }
  };

  const openSite = sites.find((site) => site.id === openSiteId);
  if (openSite && info) {
    return (
      <SiteDetail
        api={api}
        registry={blockRegistry}
        info={info}
        site={openSite}
        onBack={() => setOpenSiteId(null)}
        onChanged={reload}
      />
    );
  }

  return (
    <Card
      variant="borderless"
      title={t('Websites')}
      extra={
        <Space>
          <Upload
            accept="application/json,.json"
            showUploadList={false}
            beforeUpload={async (file) => {
              try {
                const parsed = JSON.parse(await file.text());
                setTemplate(parsed);
                form.setFieldsValue({ title: parsed?.site?.title ?? '', slug: slugify(parsed?.site?.title ?? '') });
                setDialog('import');
              } catch {
                message.error(t('This file is not a website template'));
              }
              return false;
            }}
          >
            <Button icon={<UploadOutlined />}>{t('Import')}</Button>
          </Upload>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              form.resetFields();
              setDialog('create');
            }}
          >
            {t('New site')}
          </Button>
        </Space>
      }
    >
      <Table<SiteRecord>
        rowKey="id"
        loading={loading}
        dataSource={sites}
        pagination={false}
        locale={{ emptyText: <Empty description={t('No websites yet. Create your first site.')} /> }}
        columns={[
          {
            title: t('Site name'),
            dataIndex: 'title',
            render: (title: string, site) => (
              <Button type="link" style={{ padding: 0 }} onClick={() => setOpenSiteId(site.id)}>
                {title}
              </Button>
            ),
          },
          {
            title: t('Address'),
            key: 'address',
            render: (_, site) =>
              info ? (
                <Space direction="vertical" size={0}>
                  <a href={siteUrl(info.sitePathPrefix, site.slug)} target="_blank" rel="noopener noreferrer">
                    {info.sitePathPrefix}
                    {site.slug}/ <ExportOutlined aria-hidden="true" />
                  </a>
                  {(site.domains ?? []).map((domain) => (
                    <span key={domain} className="ant-typography ant-typography-secondary">
                      {domain}
                    </span>
                  ))}
                </Space>
              ) : null,
          },
          {
            title: t('Status'),
            dataIndex: 'enabled',
            render: (enabled: boolean) =>
              enabled ? <Tag color="green">{t('Online')}</Tag> : <Tag>{t('Offline')}</Tag>,
          },
          {
            title: t('Actions'),
            key: 'actions',
            render: (_, site) => (
              <Space>
                <Button size="small" onClick={() => setOpenSiteId(site.id)}>
                  {t('Open')}
                </Button>
                <Button size="small" icon={<DownloadOutlined />} onClick={() => exportSite(site)}>
                  {t('Export')}
                </Button>
                <Button
                  size="small"
                  danger
                  onClick={() =>
                    modal.confirm({
                      title: t('Delete this site?'),
                      content: t('All its pages are deleted too. This cannot be undone.'),
                      okButtonProps: { danger: true },
                      okText: t('Delete'),
                      onOk: async () => {
                        try {
                          await api.destroySite(site.id);
                          await reload();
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
      <Modal
        open={dialog !== null}
        title={dialog === 'import' ? t('Import website') : t('New site')}
        okText={dialog === 'import' ? t('Import') : t('Create')}
        onOk={submit}
        confirmLoading={busy}
        onCancel={() => setDialog(null)}
        destroyOnClose
      >
        <Form form={form} layout="vertical" preserve={false}>
          <SiteForm mode={dialog ?? 'create'} info={info} />
        </Form>
      </Modal>
    </Card>
  );
};
