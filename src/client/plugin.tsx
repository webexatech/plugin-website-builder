import { lazy, Plugin } from '@nocobase/client';
import { ACL_SNIPPET, NAMESPACE, SETTINGS_KEY } from '../common/constants';
import { registerCoreBlocks } from '../site/blocks';
import { blockRegistry } from '../site/registry';

const { SettingsPage } = lazy(() => import('./SettingsPage'), 'SettingsPage');

export class PluginWebsiteBuilderClient extends Plugin {
  /** Blocks available in the editor. Other plugins call `registry.register()` in their own `load()`. */
  readonly registry = blockRegistry;

  async load() {
    registerCoreBlocks(this.registry);
    this.app.pluginSettingsManager.add(SETTINGS_KEY, {
      title: this.t('Websites', { ns: NAMESPACE }) as unknown as string,
      icon: 'GlobalOutlined',
      Component: SettingsPage,
      aclSnippet: ACL_SNIPPET,
    });
  }
}

export default PluginWebsiteBuilderClient;
