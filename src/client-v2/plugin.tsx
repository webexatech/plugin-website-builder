import type { Application } from '@nocobase/client-v2';
import { Plugin } from '@nocobase/client-v2';
import { ACL_SNIPPET, NAMESPACE, SETTINGS_KEY } from '../common/constants';
import { registerCoreBlocks } from '../site/blocks';
import { blockRegistry } from '../site/registry';

export class PluginWebsiteBuilderClientV2 extends Plugin<Record<string, never>, Application> {
  /** Blocks available in the editor. Other plugins call `registry.register()` in their own `load()`. */
  readonly registry = blockRegistry;

  async load() {
    registerCoreBlocks(this.registry);
    const title = this.t('Websites', { ns: NAMESPACE }) as unknown as string;
    this.pluginSettingsManager.addMenuItem({
      key: SETTINGS_KEY,
      title,
      icon: 'GlobalOutlined',
      aclSnippet: ACL_SNIPPET,
    });
    this.pluginSettingsManager.addPageTabItem({
      menuKey: SETTINGS_KEY,
      key: 'index',
      title,
      componentLoader: () => import('./SettingsPage'),
    });
  }
}

export default PluginWebsiteBuilderClientV2;
