import { useApp } from '@nocobase/client-v2';
import React, { useMemo } from 'react';
import type { Services } from './admin/services';
import { WebsiteSettings } from './admin/WebsiteSettings';

/** Settings page for the v2 client: wires the shared page to the v2 application's API client. */
const SettingsPage: React.FC = () => {
  const app = useApp();
  const services = useMemo<Services>(() => ({ request: (config) => app.apiClient.request(config) }), [app]);
  return <WebsiteSettings services={services} />;
};

export default SettingsPage;
