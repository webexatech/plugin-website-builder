import type { BlockDefinition, BlockNode, DocumentKind, PageDocument } from './types';

const TYPE_PATTERN = /^[A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z][A-Za-z0-9]*)?$/;

/**
 * The blocks a site can use. Core blocks register here at start-up; other plugins add theirs with `register()` in
 * their client-v2 `load()` (editor) and their server `load()` (rendering). Both sides must register the same
 * definition.
 */
export class BlockRegistry {
  private readonly blocks = new Map<string, BlockDefinition>();

  register<P extends Record<string, unknown>>(definition: BlockDefinition<P>) {
    if (!TYPE_PATTERN.test(definition.type)) {
      throw new Error(`Invalid block type "${definition.type}"`);
    }
    if (!Number.isInteger(definition.version) || definition.version < 1) {
      throw new Error(`Block "${definition.type}" needs an integer version >= 1`);
    }
    this.blocks.set(definition.type, definition as unknown as BlockDefinition);
  }

  get(type: string) {
    return this.blocks.get(type);
  }

  has(type: string) {
    return this.blocks.has(type);
  }

  list(document?: DocumentKind) {
    const all = [...this.blocks.values()];
    if (!document) {
      return all;
    }
    return all.filter((block) => (block.documents ?? ['page']).includes(document));
  }

  /** `{ type: version }` for every registered block. Stored in exported templates. */
  versions() {
    return Object.fromEntries([...this.blocks.values()].map((block) => [block.type, block.version]));
  }

  /** Block types used anywhere in a document, slots included. */
  usedTypes(document: PageDocument | null | undefined) {
    const types = new Set<string>();
    walkDocument(document, (node) => {
      types.add(node.type);
    });
    return types;
  }

  /**
   * Upgrade every block in the document to its registered version. Returns a new document; unknown blocks are kept
   * as they are so that a missing plugin never destroys content.
   */
  migrateDocument(document: PageDocument | null | undefined): PageDocument {
    const doc = normalizeDocument(document);
    const migrateNode = (node: BlockNode): BlockNode => {
      const definition = this.blocks.get(node.type);
      let props = { ...node.props };
      if (definition) {
        const from = typeof props._v === 'number' ? props._v : 1;
        if (from < definition.version && definition.migrate) {
          props = { ...definition.migrate(props, from), id: props.id };
        }
        props._v = definition.version;
        for (const [name, field] of Object.entries(definition.fields)) {
          if (field.type === 'slot') {
            props[name] = asNodes(props[name]).map(migrateNode);
          }
        }
      }
      return { type: node.type, props };
    };
    return {
      root: doc.root,
      content: doc.content.map(migrateNode),
      zones: doc.zones,
    };
  }
}

export function normalizeDocument(document: PageDocument | null | undefined): PageDocument {
  if (!document || typeof document !== 'object') {
    return { root: { props: {} }, content: [] };
  }
  return {
    root: document.root && typeof document.root === 'object' ? document.root : { props: {} },
    content: asNodes(document.content),
    zones: document.zones,
  };
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (value && typeof value === 'object') {
    const source = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(source)
        .filter((key) => source[key] !== undefined)
        .sort()
        .map((key) => [key, canonical(source[key])]),
    );
  }
  return value;
}

/** A stable fingerprint of what a document shows: its blocks, ignoring key order and the editor's root and zones. */
export function contentKey(document: PageDocument | null | undefined) {
  return JSON.stringify(canonical(normalizeDocument(document).content));
}

export function asNodes(value: unknown): BlockNode[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(
    (item): item is BlockNode =>
      Boolean(item) && typeof item === 'object' && typeof item.type === 'string' && typeof item.props === 'object',
  );
}

/** Visit every block in a document, including blocks nested in slot props (any array of blocks). */
export function walkDocument(document: PageDocument | null | undefined, visit: (node: BlockNode) => void) {
  const doc = normalizeDocument(document);
  const walk = (nodes: BlockNode[]) => {
    for (const node of nodes) {
      visit(node);
      for (const value of Object.values(node.props ?? {})) {
        if (Array.isArray(value)) {
          walk(asNodes(value));
        }
      }
    }
  };
  walk(doc.content);
}

export interface CollectionUse {
  collection: string;
  /** The NocoBase action a visitor effectively performs: list records or create one. */
  action: 'list' | 'create';
}

/** The collections a document's blocks read or write, as their collection fields declare. */
export function collectionUses(registry: BlockRegistry, document: PageDocument | null | undefined): CollectionUse[] {
  const uses: CollectionUse[] = [];
  walkDocument(document, (node) => {
    const definition = registry.get(node.type);
    for (const [name, field] of Object.entries(definition?.fields ?? {})) {
      const value = node.props?.[name];
      if (field.type === 'collection' && typeof value === 'string' && value) {
        uses.push({ collection: value, action: field.access === 'write' ? 'create' : 'list' });
      }
    }
  });
  return uses;
}

/** Find a block by id anywhere in a document. */
export function findBlock(document: PageDocument | null | undefined, id: string) {
  let found: BlockNode | null = null;
  walkDocument(document, (node) => {
    if (!found && node.props?.id === id) {
      found = node;
    }
  });
  return found as BlockNode | null;
}

export const blockRegistry = new BlockRegistry();
