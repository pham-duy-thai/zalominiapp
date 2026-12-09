import React from 'react';
import { createRoot } from 'react-dom/client';
import zauiStyles from 'zmp-ui/zaui.css?url';
import appStyles from './styles.css?url';
import { App } from './app';
import { AppBoundary } from './components/app-boundary';
import appConfig from '../app-config.json';
const host = window as unknown as { APP_CONFIG?: typeof appConfig };
host.APP_CONFIG ||= appConfig;
// Use real stylesheet links in embedded previews as well as the native host.
// Some simulator webviews do not retain Vite's injected style elements on navigation.
for (const [id, href] of [
  ['zaui-styles', zauiStyles],
  ['hospital-styles', appStyles],
]) {
  let link = document.getElementById(id) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    document.head.appendChild(link);
  }
  link.href = href;
}
createRoot(document.getElementById('app')!).render(
  <React.StrictMode>
    <AppBoundary>
      <App />
    </AppBoundary>
  </React.StrictMode>,
);
document.getElementById('startup-status')?.remove();
