import React from 'react';
import { FORM_BLOCK_FIELD, FORM_HONEYPOT_FIELD, FORM_STARTED_FIELD } from '../../common/constants';
import { useSite } from '../context';
import type { BlockDefinition, BlockRenderProps } from '../types';
import {
  classes,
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

export const FORM_FIELD_KINDS = ['text', 'email', 'tel', 'textarea', 'number', 'date', 'select', 'checkbox'] as const;
export type FormFieldKind = (typeof FORM_FIELD_KINDS)[number];

export interface FormFieldConfig {
  name: string;
  label: string;
  kind: FormFieldKind;
  required: boolean | string;
  placeholder: string;
  /** Choices for "select", one per line. */
  options: string;
  width: 'full' | 'half';
}

export type FormProps = {
  eyebrow: string;
  title: string;
  intro: string;
  collection: string;
  fields: unknown;
  submitLabel: string;
  successMessage: string;
  successPageId: number | null;
  tone: string;
  padding: string;
};

export function formFields(value: unknown): FormFieldConfig[] {
  return list<FormFieldConfig>(value)
    .filter((field) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(text(field.name)))
    .map((field) => ({
      name: field.name,
      label: text(field.label) || field.name,
      kind: pick(field.kind, FORM_FIELD_KINDS, 'text'),
      required: field.required === true || field.required === 'true',
      placeholder: text(field.placeholder),
      options: text(field.options),
      width: field.width === 'half' ? 'half' : 'full',
    }));
}

export function optionList(options: string) {
  return options
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 100);
}

function Control(props: { field: FormFieldConfig; id: string; value: string; error?: string }) {
  const { field, id, value, error } = props;
  const describedBy = error ? `${id}-error` : undefined;
  const common = {
    id,
    name: field.name,
    required: Boolean(field.required),
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy,
  };
  switch (field.kind) {
    case 'textarea':
      return (
        <textarea
          {...common}
          rows={5}
          defaultValue={value}
          placeholder={field.placeholder || undefined}
          maxLength={5000}
        />
      );
    case 'select':
      return (
        <select {...common} defaultValue={value}>
          <option value="">{field.placeholder || '—'}</option>
          {optionList(field.options).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      );
    case 'checkbox':
      return <input {...common} type="checkbox" value="1" defaultChecked={value === '1'} />;
    default:
      return (
        <input
          {...common}
          type={field.kind}
          defaultValue={value}
          placeholder={field.placeholder || undefined}
          maxLength={field.kind === 'number' || field.kind === 'date' ? undefined : 500}
          autoComplete={field.kind === 'email' ? 'email' : field.kind === 'tel' ? 'tel' : undefined}
        />
      );
  }
}

export const Form: BlockDefinition<FormProps> = {
  type: 'Form',
  version: 1,
  label: 'Form',
  category: 'forms',
  fields: {
    ...sectionHeadFields,
    collection: { type: 'collection', label: 'Save submissions to collection', access: 'write' },
    fields: {
      type: 'array',
      label: 'Fields',
      summaryProp: 'label',
      defaultItemProps: {
        name: '',
        label: 'Field',
        kind: 'text',
        required: false,
        placeholder: '',
        options: '',
        width: 'full',
      },
      arrayFields: {
        name: { type: 'collectionField', label: 'Collection field', collectionProp: 'collection' },
        label: { type: 'text', label: 'Label' },
        kind: {
          type: 'select',
          label: 'Input type',
          options: [
            { label: 'Text', value: 'text' },
            { label: 'Email', value: 'email' },
            { label: 'Phone', value: 'tel' },
            { label: 'Long text', value: 'textarea' },
            { label: 'Number', value: 'number' },
            { label: 'Date', value: 'date' },
            { label: 'Dropdown', value: 'select' },
            { label: 'Checkbox (consent, opt-in)', value: 'checkbox' },
          ],
        },
        required: {
          type: 'radio',
          label: 'Required',
          options: [
            { label: 'Yes', value: true },
            { label: 'No', value: false },
          ],
        },
        placeholder: { type: 'text', label: 'Placeholder' },
        options: { type: 'textarea', label: 'Dropdown choices (one per line)' },
        width: {
          type: 'radio',
          label: 'Width',
          options: [
            { label: 'Full', value: 'full' },
            { label: 'Half', value: 'half' },
          ],
        },
      },
    },
    submitLabel: { type: 'text', label: 'Button label' },
    successMessage: { type: 'textarea', label: 'Message after sending' },
    successPageId: { type: 'page', label: 'Or go to this page after sending' },
    tone: toneField,
    padding: paddingField,
  },
  defaultProps: {
    eyebrow: '',
    title: 'Send us an enquiry',
    intro: 'We usually reply within one working day.',
    collection: '',
    fields: [],
    submitLabel: 'Send',
    successMessage: 'Thank you! We have received your message.',
    successPageId: null,
    tone: 'default',
    padding: 'lg',
  },
  css: `
.wb-form{max-width:720px;margin:0 auto;display:grid;grid-template-columns:1fr 1fr;gap:18px}
.wb-form-field{grid-column:span 2;display:flex;flex-direction:column;gap:6px}
.wb-form-half{grid-column:span 1}
@media (max-width:600px){.wb-form-half{grid-column:span 2}}
.wb-form label{font-weight:600;font-size:.95rem}
.wb-form-req{color:#b42318;margin-left:2px}
.wb-form input:not([type=checkbox]),.wb-form textarea,.wb-form select{width:100%;padding:11px 13px;font:inherit;color:var(--wb-text);background:var(--wb-bg);border:1px solid var(--wb-border);border-radius:var(--wb-radius)}
.wb-form [aria-invalid=true]{border-color:#b42318!important}
.wb-form-check{flex-direction:row;align-items:flex-start;gap:10px}
.wb-form-check input{margin-top:5px;width:18px;height:18px}
.wb-form-check label{font-weight:400}
.wb-form-error{color:#b42318;font-size:.88rem}
.wb-tone-primary .wb-form-error,.wb-tone-dark .wb-form-error{color:inherit;font-weight:600}
.wb-form-actions{grid-column:span 2}
.wb-form-hp{position:absolute!important;left:-10000px!important;width:1px;height:1px;overflow:hidden}
.wb-form-alert{max-width:720px;margin:0 auto 20px;padding:14px 16px;border-radius:var(--wb-radius);background:#ecfdf3;color:#05603a;border:1px solid #a6f4c5}
.wb-form-alert-error{background:#fef3f2;color:#b42318;border-color:#fecdca}
`,
  render: function FormBlock({ id, props }: BlockRenderProps<FormProps>) {
    const site = useSite();
    const fields = formFields(props.fields);
    const state = site.form && site.form.blockId === id ? site.form : null;
    if (!props.collection || !fields.length) {
      // An unconfigured form cannot accept anything: hide it from visitors, explain it in the editor.
      if (site.mode !== 'edit') return null;
      return (
        <section className={classes(toneClass(props.tone), padClass(props.padding))}>
          <div className="wb-container">
            <SectionHead eyebrow={props.eyebrow} title={props.title} intro={props.intro} />
            <div className="wb-empty">{site.t('Choose a collection and add fields to this form')}</div>
          </div>
        </section>
      );
    }
    const anchor = `form-${id.replace(/[^A-Za-z0-9_-]/g, '')}`;
    return (
      <section id={anchor} className={classes(toneClass(props.tone), padClass(props.padding))}>
        <div className="wb-container">
          <SectionHead eyebrow={props.eyebrow} title={props.title} intro={props.intro} />
          {state?.status === 'ok' ? (
            <div className="wb-form-alert" role="status">
              {text(props.successMessage)}
            </div>
          ) : (
            <>
              {state?.status === 'error' && (
                <div className="wb-form-alert wb-form-alert-error" role="alert">
                  {state.errors?._form ?? site.t('Please check the highlighted fields.')}
                </div>
              )}
              <form className="wb-form" method="post" action={`#${anchor}`}>
                <input type="hidden" name={FORM_BLOCK_FIELD} value={id} />
                <input type="hidden" name={FORM_STARTED_FIELD} value={site.formToken(id)} />
                <div className="wb-form-hp" aria-hidden="true">
                  <label htmlFor={`${anchor}-hp`}>{site.t('Leave this field empty')}</label>
                  <input id={`${anchor}-hp`} type="text" name={FORM_HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" />
                </div>
                {fields.map((field) => {
                  const fieldId = `${anchor}-${field.name}`;
                  const error = state?.errors?.[field.name];
                  const value = state?.values?.[field.name] ?? '';
                  const label = (
                    <label htmlFor={fieldId}>
                      {field.label}
                      {field.required && (
                        <span className="wb-form-req" aria-hidden="true">
                          *
                        </span>
                      )}
                    </label>
                  );
                  return (
                    <div
                      key={field.name}
                      className={classes(
                        'wb-form-field',
                        field.width === 'half' && 'wb-form-half',
                        field.kind === 'checkbox' && 'wb-form-check',
                      )}
                    >
                      {field.kind === 'checkbox' ? (
                        <>
                          <Control field={field} id={fieldId} value={value} error={error} />
                          {label}
                        </>
                      ) : (
                        <>
                          {label}
                          <Control field={field} id={fieldId} value={value} error={error} />
                        </>
                      )}
                      {error && (
                        <span id={`${fieldId}-error`} className="wb-form-error">
                          {error}
                        </span>
                      )}
                    </div>
                  );
                })}
                <div className="wb-form-actions">
                  <button type="submit" className="wb-btn wb-btn-primary" disabled={site.mode === 'edit'}>
                    {text(props.submitLabel) || site.t('Send')}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </section>
    );
  },
};

export const formBlocks = [Form];
