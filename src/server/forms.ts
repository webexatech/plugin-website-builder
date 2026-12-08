import { createHmac, timingSafeEqual } from 'crypto';
import type Database from '@nocobase/database';
import { FORM_HONEYPOT_FIELD, FORM_STARTED_FIELD } from '../common/constants';
import { formFields, FormFieldConfig, FormProps, optionList } from '../site/blocks/forms';
import { readableField } from './records';

/** Visitors must spend at least this long on a form before sending it (bots post instantly). */
const MIN_FILL_MS = 2_000;
/** A rendered form stays valid this long. */
const MAX_FORM_AGE_MS = 24 * 60 * 60 * 1000;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT = 10;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^[+()\-.\s0-9]{5,25}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const STRING_TYPES = new Set(['string', 'text', 'uid', 'email', 'phone', 'url', 'richText', 'markdown']);
const NUMBER_TYPES = new Set(['integer', 'bigInt', 'float', 'double', 'decimal', 'real', 'number']);
const DATE_TYPES = new Set(['date', 'dateOnly', 'datetime', 'datetimeNoTz', 'datetimeTz', 'unixTimestamp']);

export type Translate = (key: string) => string;

export class FormTokens {
  constructor(private readonly secret: string) {}

  private sign(payload: string) {
    return createHmac('sha256', this.secret).update(payload).digest('base64url').slice(0, 32);
  }

  /** A token binding the render time to one form block on one page. */
  issue(pageId: number, blockId: string, now = Date.now()) {
    return `${now}.${this.sign(`${now}:${pageId}:${blockId}`)}`;
  }

  /** Returns null when valid, otherwise a reason. */
  check(token: string, pageId: number, blockId: string, now = Date.now()): 'invalid' | 'too-fast' | 'expired' | null {
    const [time, signature] = token.split('.');
    const issued = Number(time);
    if (!Number.isFinite(issued) || !signature) {
      return 'invalid';
    }
    const expected = Buffer.from(this.sign(`${issued}:${pageId}:${blockId}`));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      return 'invalid';
    }
    if (now - issued < MIN_FILL_MS) {
      return 'too-fast';
    }
    if (now - issued > MAX_FORM_AGE_MS) {
      return 'expired';
    }
    return null;
  }
}

export class RateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit = RATE_LIMIT,
    private readonly windowMs = RATE_WINDOW_MS,
  ) {}

  /** Record a hit and say whether the key is still within its limit. */
  allow(key: string, now = Date.now()) {
    const recent = (this.hits.get(key) ?? []).filter((time) => now - time < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 10_000) {
      for (const [entry, times] of this.hits) {
        if (!times.some((time) => now - time < this.windowMs)) {
          this.hits.delete(entry);
        }
      }
    }
    return true;
  }
}

export interface SubmitResult {
  ok: boolean;
  errors: Record<string, string>;
  values: Record<string, string>;
  /** Set when the submission looks like spam: answer as if it worked, store nothing. */
  silentlyDropped?: boolean;
}

function fieldType(db: Database, collection: string, name: string) {
  return (db.getCollection(collection)?.getField(name) as { type?: string } | undefined)?.type ?? '';
}

/** Turn a posted string into the value stored in the collection field, or an error message. */
function convert(field: FormFieldConfig, raw: string, type: string, t: Translate): { value?: unknown; error?: string } {
  if (field.kind === 'checkbox') {
    if (type === 'boolean') {
      return { value: raw === '1' };
    }
    return { value: raw === '1' ? t('Yes') : t('No') };
  }
  if (!raw) {
    return { value: null };
  }
  if (field.kind === 'email' && !EMAIL.test(raw)) {
    return { error: t('Enter a valid email address') };
  }
  if (field.kind === 'tel' && !PHONE.test(raw)) {
    return { error: t('Enter a valid phone number') };
  }
  if (field.kind === 'date' && !DATE.test(raw)) {
    return { error: t('Enter a valid date') };
  }
  if (field.kind === 'select' && !optionList(field.options).includes(raw)) {
    return { error: t('Choose one of the options') };
  }
  if (NUMBER_TYPES.has(type) || field.kind === 'number') {
    const number = Number(raw);
    if (!Number.isFinite(number)) {
      return { error: t('Enter a number') };
    }
    return { value: number };
  }
  if (DATE_TYPES.has(type)) {
    return DATE.test(raw) ? { value: raw } : { error: t('Enter a valid date') };
  }
  return { value: raw };
}

/** Field types a website form may write. Associations, JSON, files and the like are refused. */
export function isWritableType(type: string) {
  return STRING_TYPES.has(type) || NUMBER_TYPES.has(type) || DATE_TYPES.has(type) || type === 'boolean';
}

/**
 * Validate a posted form against the block's configuration and create the record. Only fields configured in the
 * published block are read from the request; everything else the visitor sends is ignored.
 */
export async function submitForm(input: {
  db: Database;
  props: FormProps;
  body: Record<string, string>;
  pageId: number;
  blockId: string;
  tokens: FormTokens;
  t: Translate;
}): Promise<SubmitResult> {
  const { db, props, body, t } = input;
  const fields = formFields(props.fields);
  const values: Record<string, string> = {};
  for (const field of fields) {
    values[field.name] = (body[field.name] ?? '').trim().slice(0, field.kind === 'textarea' ? 5000 : 500);
  }

  if (body[FORM_HONEYPOT_FIELD]) {
    return { ok: true, errors: {}, values, silentlyDropped: true };
  }
  const tokenProblem = input.tokens.check(body[FORM_STARTED_FIELD] ?? '', input.pageId, input.blockId);
  if (tokenProblem === 'too-fast') {
    return { ok: true, errors: {}, values, silentlyDropped: true };
  }
  if (tokenProblem) {
    return { ok: false, errors: { _form: t('This form has expired. Please send it again.') }, values };
  }

  const collection = props.collection;
  if (!collection || !fields.length) {
    return { ok: false, errors: { _form: t('This form is not set up yet.') }, values };
  }

  const errors: Record<string, string> = {};
  const record: Record<string, unknown> = {};
  for (const field of fields) {
    const access = readableField(db, collection, field.name);
    const type = fieldType(db, collection, field.name);
    if (!access || access.association || !isWritableType(type)) {
      errors._form = t('This form is not set up correctly.');
      continue;
    }
    const raw = values[field.name];
    if (field.required && (field.kind === 'checkbox' ? raw !== '1' : !raw)) {
      errors[field.name] = t('This field is required');
      continue;
    }
    const converted = convert(field, raw, type, t);
    if (converted.error) {
      errors[field.name] = converted.error;
    } else {
      record[field.name] = converted.value;
    }
  }
  if (Object.keys(errors).length) {
    return { ok: false, errors, values };
  }

  await db.getRepository(collection).create({ values: record });
  return { ok: true, errors: {}, values };
}
