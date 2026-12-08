import React, { Fragment } from 'react';
import { useSite } from './context';
import { asNodes, BlockRegistry, normalizeDocument } from './registry';
import type { BlockNode, PageDocument, SlotComponent } from './types';

function Missing({ type }: { type: string }) {
  const { t } = useSite();
  return (
    <div className="wb-missing" role="note">
      {t('Block not available')}: {type}
    </div>
  );
}

function BlockFailed({ type }: { type: string }) {
  const { t, mode } = useSite();
  if (mode !== 'edit') {
    return null;
  }
  return (
    <div className="wb-missing" role="alert">
      {t('This block could not be displayed')}: {type}
    </div>
  );
}

/**
 * Keeps one failing block from taking the page or the editor down with it. It tries again when `resetKey` (the block's
 * props) changes, so correcting a setting brings the block back.
 */
export class BlockBoundary extends React.Component<
  { type: string; resetKey: unknown; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous: { resetKey: unknown }) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) {
      this.setState({ failed: false });
    }
  }

  render() {
    return this.state.failed ? <BlockFailed type={this.props.type} /> : this.props.children;
  }
}

function renderNodes(nodes: BlockNode[], registry: BlockRegistry, mode: 'edit' | 'live'): React.ReactNode {
  return nodes.map((node, index) => {
    const key = typeof node.props?.id === 'string' ? node.props.id : `${node.type}-${index}`;
    return <Fragment key={key}>{renderNode(node, registry, mode)}</Fragment>;
  });
}

export function renderNode(node: BlockNode, registry: BlockRegistry, mode: 'edit' | 'live'): React.ReactNode {
  const definition = registry.get(node.type);
  if (!definition) {
    return mode === 'edit' ? <Missing type={node.type} /> : null;
  }
  const props = { ...definition.defaultProps, ...node.props };
  const slots: Record<string, SlotComponent> = {};
  for (const [name, field] of Object.entries(definition.fields)) {
    if (field.type !== 'slot') {
      continue;
    }
    const children = asNodes(props[name]);
    slots[name] = (slotProps = {}) => {
      const Tag = slotProps.as ?? 'div';
      return (
        <Tag className={slotProps.className} style={slotProps.style}>
          {renderNodes(children, registry, mode)}
        </Tag>
      );
    };
  }
  const Component = definition.render;
  const id = typeof props.id === 'string' ? props.id : '';
  return (
    <BlockBoundary type={node.type} resetKey={node.props}>
      <Component id={id} props={props} slots={slots} />
    </BlockBoundary>
  );
}

/** Render a page, header or footer document (already migrated) to React elements. */
export function DocumentView(props: { document: PageDocument; registry: BlockRegistry; mode: 'edit' | 'live' }) {
  const doc = normalizeDocument(props.document);
  return <>{renderNodes(doc.content, props.registry, props.mode)}</>;
}
