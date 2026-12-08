import { createHmac, timingSafeEqual } from 'crypto';
import type { Readable } from 'stream';
import type Database from '@nocobase/database';
import { RESOURCE_ADMIN } from '../common/constants';

/**
 * Files in NocoBase need a signed-in user, but website visitors are anonymous. The server therefore hands out media
 * URLs signed with the app key, for images a site shows: images uploaded in the editor and image fields of records a
 * page displays. Only a URL the server issued opens a file, so other attachments cannot be reached by guessing ids.
 */
export const DEFAULT_FILE_COLLECTION = 'attachments';
const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const ID = /^[0-9]{1,18}$/;

export interface FileStreamProvider {
  getFileStream(file: unknown): Promise<{ stream: Readable; contentType?: string }>;
}

export interface MediaFile {
  stream: Readable;
  mimetype: string;
}

export function isImageType(mimetype: unknown): mimetype is string {
  return typeof mimetype === 'string' && /^image\/[a-z0-9.+-]+$/i.test(mimetype);
}

export class MediaSigner {
  private readonly prefix: string;

  /** `apiPrefix` is the app's resource prefix (API_BASE_PATH, normally "/api/"); empty in tests. */
  constructor(
    private readonly secret: string,
    apiPrefix: string,
  ) {
    this.prefix = `${apiPrefix.replace(/\/+$/, '')}/`;
  }

  private signature(collection: string, id: string) {
    return createHmac('sha256', this.secret)
      .update(`website-media:${collection}:${id}`)
      .digest('base64url')
      .slice(0, 32);
  }

  /** The public URL of a file of a file collection. */
  url(id: string | number, collection = DEFAULT_FILE_COLLECTION) {
    const key = String(id);
    const query = new URLSearchParams();
    if (collection !== DEFAULT_FILE_COLLECTION) {
      query.set('c', collection);
    }
    query.set('s', this.signature(collection, key));
    return `${this.prefix}${RESOURCE_ADMIN}:media/${encodeURIComponent(key)}?${query.toString()}`;
  }

  check(collection: string, id: string, signature: string) {
    if (!NAME.test(collection) || !ID.test(id) || typeof signature !== 'string') {
      return false;
    }
    const expected = Buffer.from(this.signature(collection, id));
    const given = Buffer.from(signature);
    return expected.length === given.length && timingSafeEqual(expected, given);
  }
}

/** Whether a collection stores files (the built-in attachments, or a collection made from the file template). */
export function isFileCollection(db: Database, name: string) {
  const collection = db.getCollection(name);
  const options = collection?.options as { template?: string } | undefined;
  return Boolean(collection) && (name === DEFAULT_FILE_COLLECTION || options?.template === 'file');
}

/** Open an image of a file collection. Returns null for anything that is not a stored image. */
export async function openImage(
  db: Database,
  files: FileStreamProvider,
  collection: string,
  id: string,
): Promise<MediaFile | null> {
  if (!isFileCollection(db, collection)) {
    return null;
  }
  const file = await db.getRepository(collection).findOne({ filterByTk: id });
  if (!file || !isImageType(file.get('mimetype'))) {
    return null;
  }
  const { stream } = await files.getFileStream(file);
  return { stream, mimetype: String(file.get('mimetype')) };
}
