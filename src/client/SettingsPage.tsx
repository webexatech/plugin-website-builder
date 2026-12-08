import { useAPIClient } from '@nocobase/client';
import React, { useMemo } from 'react';
// The v1 client may import from the v2 client (never the other way round).
import type { Services } from '../client-v2/admin/services';
import { WebsiteSettings } from '../client-v2/admin/WebsiteSettings';

/** Settings page for the v1 client (`/admin`): wires the shared page to the v1 API client. */
export const SettingsPage: React.FC = () => {
  const api = useAPIClient();
  const services = useMemo<Services>(() => ({ request: (config) => api.request(config) }), [api]);
  return <WebsiteSettings services={services} />;
};
