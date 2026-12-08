import { UploadOutlined } from '@ant-design/icons';
import { FieldLabel } from '@puckeditor/core';
import { App, Button, Checkbox, ColorPicker, Input, Segmented, Select, Space, Upload } from 'antd';
import React, { useState } from 'react';
import { safeImageUrl } from '../../site/links';
import type { LinkValue, PageInfo } from '../../site/types';
import { errorMessage, WebsiteApi } from '../admin/services';

type Translate = (key: string) => string;

interface FieldProps<V> {
  label: string;
  value: V;
  onChange: (value: V) => void;
  readOnly?: boolean;
  t: Translate;
}

export function pageOptions(pages: PageInfo[], t: Translate) {
  return [
    { label: t('None'), value: null },
    ...pages.map((page) => ({ label: `${page.title} (${page.path})`, value: page.id })),
  ];
}

export function LinkField(props: FieldProps<LinkValue | null> & { pages: PageInfo[] }) {
  const { value, onChange, t } = props;
  const kind = value?.kind ?? 'none';
  const staticPages = props.pages.filter((page) => !page.path.includes(':'));
  return (
    <FieldLabel label={props.label} el="div" readOnly={props.readOnly}>
      <Space direction="vertical" style={{ width: '100%' }} size={6}>
        <Segmented
          block
          size="small"
          value={kind}
          disabled={props.readOnly}
          options={[
            { label: t('None'), value: 'none' },
            { label: t('Page'), value: 'page' },
            { label: t('URL'), value: 'url' },
          ]}
          onChange={(next) => {
            if (next === 'none') {
              onChange(null);
            } else if (next === 'page') {
              onChange({ kind: 'page', pageId: staticPages[0]?.id ?? null, newTab: value?.newTab });
            } else {
              onChange({ kind: 'url', url: '', newTab: value?.newTab });
            }
          }}
        />
        {value?.kind === 'page' && (
          <>
            <Select
              size="small"
              aria-label={t('Page')}
              value={value.pageId}
              options={pageOptions(staticPages, t).filter((option) => option.value !== null)}
              onChange={(pageId: number) => onChange({ ...value, pageId })}
              disabled={props.readOnly}
            />
            <Input
              size="small"
              aria-label={t('Section anchor (optional)')}
              placeholder={t('Section anchor (optional)')}
              value={value.hash ?? ''}
              onChange={(event) => onChange({ ...value, hash: event.target.value.replace(/[^A-Za-z0-9_-]/g, '') })}
              disabled={props.readOnly}
            />
          </>
        )}
        {value?.kind === 'url' && (
          <Input
            size="small"
            aria-label={t('URL')}
            placeholder="https://… , mailto:… , tel:…"
            value={value.url}
            onChange={(event) => onChange({ ...value, url: event.target.value })}
            status={value.url && !/^(?:https?:|mailto:|tel:|\/|#)/i.test(value.url.trim()) ? 'error' : undefined}
            disabled={props.readOnly}
          />
        )}
        {value && (
          <Checkbox
            checked={Boolean(value.newTab)}
            onChange={(event) => onChange({ ...value, newTab: event.target.checked })}
            disabled={props.readOnly}
          >
            {t('Open in a new tab')}
          </Checkbox>
        )}
      </Space>
    </FieldLabel>
  );
}

export function ImageField(props: FieldProps<string> & { api: WebsiteApi }) {
  const { message } = App.useApp();
  const [uploading, setUploading] = useState(false);
  const preview = safeImageUrl(props.value);
  const { t } = props;
  return (
    <FieldLabel label={props.label} el="div" readOnly={props.readOnly}>
      <Space direction="vertical" style={{ width: '100%' }} size={6}>
        {preview && (
          <img
            src={preview}
            alt=""
            style={{ width: '100%', maxHeight: 120, objectFit: 'contain', background: '#f5f5f5', borderRadius: 6 }}
          />
        )}
        <Input
          size="small"
          aria-label={t('Image URL')}
          placeholder={t('Image URL')}
          value={props.value ?? ''}
          onChange={(event) => props.onChange(event.target.value)}
          disabled={props.readOnly}
          allowClear
        />
        <Upload
          accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
          showUploadList={false}
          disabled={props.readOnly || uploading}
          customRequest={async ({ file }) => {
            setUploading(true);
            try {
              const result = await props.api.upload(file as File);
              props.onChange(result.url);
            } catch (error) {
              message.error(errorMessage(error));
            } finally {
              setUploading(false);
            }
          }}
        >
          <Button size="small" icon={<UploadOutlined />} loading={uploading}>
            {t('Upload image')}
          </Button>
        </Upload>
      </Space>
    </FieldLabel>
  );
}

export function ColorField(props: FieldProps<string>) {
  return (
    <FieldLabel label={props.label} el="div" readOnly={props.readOnly}>
      <ColorPicker
        showText
        disabledAlpha
        value={props.value || undefined}
        onChange={(color) => props.onChange(color.toHexString())}
        disabled={props.readOnly}
      />
    </FieldLabel>
  );
}
