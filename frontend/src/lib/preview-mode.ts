export function previewEnabled() {
  return previewAvailable() && new URLSearchParams(window.location.search).get('preview') === '1';
}
export function previewAvailable() {
  return (
    import.meta.env.DEV &&
    (import.meta.env.MODE === 'test' || import.meta.env.VITE_ENABLE_PREVIEW === 'true')
  );
}
export function previewUrl(enabled: boolean, keepRoute = false) {
  const url = new URL(window.location.href);
  if (enabled) url.searchParams.set('preview', '1');
  else url.searchParams.delete('preview');
  if (!keepRoute) url.hash = '#/';
  return url.href;
}
export function openPreview(enabled: boolean) {
  window.location.assign(previewUrl(enabled));
}
