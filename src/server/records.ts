import type Database from '@nocobase/database';
import type { FindRecordsOptions } from '../site/types';
import { isFileCollection, isImageType } from './media';

/** Collections a site may never read, whatever a block is configured with. */
const BLOCKED_COLLECTIONS = new Set(['websiteSites', 'websitePages', 'users', 'roles', 'rolesUsers', 'tokenBlacklist']);
const BLOCKED_FIELD_TYPES = new Set(['password']);
const SENSITIVE_NAME = /pass(word)?|secret|token|salt|hash/i;
/** Keys kept from associated records (belongsTo, attachments…): enough to display them, nothing more. */
const ASSOCIATION_KEYS = ['id', 'title', 'name', 'label', 'nickname', 'filename', 'url', 'preview', 'mimetype', 'slug'];
const FIELD_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

export class RecordAccessError extends Error {}

interface FieldLike {
  type: string;
  isRelationField?: () => boolean;
  options?: { hidden?: boolean };
  target?: string;
}

export interface ReadableField {
  name: string;
  association: boolean;
  /** For an association to a file collection: that collection. Its images get public media URLs. */
  files: string | null;
}

/** Public URL of a file of a file collection (see media.ts). */
export type FileUrl = (collection: string, id: string) => string;

/**
 * A collection a website may use. Denied: the blocked list, hidden and system collections, and file collections (files
 * reach a site only as images of records, through signed links). Whether the publisher's role may read it is checked
 * when publishing.
 */
export function readableCollection(db: Database, name: string) {
  if (!name || BLOCKED_COLLECTIONS.has(name)) {
    return null;
  }
  const collection = db.getCollection(name);
  const options = collection?.options as { hidden?: boolean; dataCategory?: string; template?: string } | undefined;
  if (!collection || options?.hidden || options?.dataCategory === 'system' || isFileCollection(db, name)) {
    return null;
  }
  return collection;
}

/** Check a field may be read by a public page and say whether it is an association. */
export function readableField(db: Database, collectionName: string, fieldName: string): ReadableField | null {
  const collection = readableCollection(db, collectionName);
  if (!collection || !FIELD_NAME.test(fieldName) || SENSITIVE_NAME.test(fieldName)) {
    return null;
  }
  const field = collection.getField(fieldName) as unknown as FieldLike | undefined;
  if (!field || BLOCKED_FIELD_TYPES.has(field.type) || field.options?.hidden) {
    return null;
  }
  const association = Boolean(field.isRelationField?.());
  const files = association && field.target && isFileCollection(db, field.target) ? field.target : null;
  return { name: fieldName, association, files };
}

function trimAssociation(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(trimAssociation);
  }
  if (value && typeof value === 'object') {
    const source = value as Record<string, unknown>;
    return Object.fromEntries(ASSOCIATION_KEYS.filter((key) => key in source).map((key) => [key, source[key]]));
  }
  return value;
}

/** Reduce attached files to their images, each with a public URL instead of the private storage URL. */
function publicImages(value: unknown, collection: string, fileUrl: FileUrl): unknown {
  const list = (Array.isArray(value) ? value : value ? [value] : []) as Record<string, unknown>[];
  const images = list
    .filter((file) => file && typeof file === 'object' && file.id != null && isImageType(file.mimetype))
    .map((file) => {
      const url = fileUrl(collection, String(file.id));
      return { id: file.id, title: file.title, filename: file.filename, mimetype: file.mimetype, url, preview: url };
    });
  return Array.isArray(value) ? images : images[0] ?? null;
}

function readAssociation(field: ReadableField, value: unknown, fileUrl: FileUrl) {
  return field.files ? publicImages(value, field.files, fileUrl) : trimAssociation(value);
}

/** Field names used at the top level of a filter built by `buildFilter` ({ $and: [{ field: {...} }] }). */
function filterFieldNames(filter: Record<string, unknown> | undefined) {
  const conditions = Array.isArray(filter?.$and) ? (filter.$and as Record<string, unknown>[]) : [];
  return conditions.flatMap((condition) => Object.keys(condition));
}

/**
 * Read records for a block. Only the named, readable fields come back; associations are reduced to display keys.
 * Throws RecordAccessError for a collection or field a site may not read.
 */
export async function findRecords(db: Database, options: FindRecordsOptions, fileUrl: FileUrl) {
  const collection = readableCollection(db, options.collection);
  if (!collection) {
    throw new RecordAccessError(`Collection "${options.collection}" cannot be shown on a website`);
  }
  const plain: string[] = [];
  const appends: ReadableField[] = [];
  for (const name of options.fields) {
    const field = readableField(db, options.collection, name);
    if (!field) {
      throw new RecordAccessError(`Field "${name}" cannot be shown on a website`);
    }
    if (field.association) {
      appends.push(field);
    } else {
      plain.push(name);
    }
  }
  for (const name of filterFieldNames(options.filter)) {
    if (!readableField(db, options.collection, name)) {
      throw new RecordAccessError(`Field "${name}" cannot be used in a website filter`);
    }
  }
  const sort = (options.sort ?? []).filter((item) => {
    const name = item.replace(/^-/, '');
    const field = readableField(db, options.collection, name);
    return field && !field.association;
  });
  const primaryKey = collection.model.primaryKeyAttribute;
  if (primaryKey && !plain.includes(primaryKey)) {
    plain.push(primaryKey);
  }
  const [rows, count] = await db.getRepository(options.collection).findAndCount({
    fields: plain,
    appends: appends.map((field) => field.name),
    filter: options.filter,
    sort: sort.length ? sort : undefined,
    limit: options.limit,
    offset: options.offset,
  });
  return {
    count,
    rows: rows.map((row) => {
      const json = row.toJSON() as Record<string, unknown>;
      const result: Record<string, unknown> = {};
      for (const name of plain) {
        result[name] = json[name];
      }
      for (const field of appends) {
        result[field.name] = readAssociation(field, json[field.name], fileUrl);
      }
      return result;
    }),
  };
}

/**
 * Load the record a dynamic page shows, matching each `:param` against the field of the same name. `associations`
 * names association fields the page's blocks display (images, linked records); they are loaded and trimmed.
 */
export async function findPageRecord(
  db: Database,
  collectionName: string,
  params: Record<string, string>,
  associations: string[],
  fileUrl: FileUrl,
): Promise<Record<string, unknown> | null> {
  const collection = readableCollection(db, collectionName);
  if (!collection) {
    return null;
  }
  const filter: Record<string, unknown>[] = [];
  for (const [name, value] of Object.entries(params)) {
    const field = readableField(db, collectionName, name);
    if (!field || field.association) {
      return null;
    }
    filter.push({ [name]: { $eq: value } });
  }
  if (!filter.length) {
    return null;
  }
  const appends = [...new Set(associations)].filter((name) => readableField(db, collectionName, name)?.association);
  const record = await db.getRepository(collectionName).findOne({ filter: { $and: filter }, appends });
  if (!record) {
    return null;
  }
  const json = record.toJSON() as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(json)) {
    const field = readableField(db, collectionName, name);
    if (!field) {
      continue;
    }
    if (!field.association) {
      result[name] = value;
    } else if (appends.includes(name)) {
      result[name] = readAssociation(field, value, fileUrl);
    }
  }
  return result;
}
