import type { BlockRegistry } from '../registry';
import type { BlockDefinition } from '../types';
import { contentBlocks } from './content';
import { dataBlocks } from './data';
import { formBlocks } from './forms';
import { layoutBlocks } from './layout';
import { marketingBlocks } from './marketing';
import { navigationBlocks } from './navigation';

// Each block has its own props type; the registry stores them all as the base definition.
export const coreBlocks = [
  ...layoutBlocks,
  ...contentBlocks,
  ...marketingBlocks,
  ...navigationBlocks,
  ...dataBlocks,
  ...formBlocks,
] as unknown as BlockDefinition[];

export function registerCoreBlocks(registry: BlockRegistry) {
  for (const block of coreBlocks) {
    registry.register(block);
  }
}
