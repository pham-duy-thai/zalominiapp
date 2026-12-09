const status = document.getElementById('startup-status');
function showStartupError(error: unknown) {
  if (!status) return;
  status.hidden = false;
  status.replaceChildren();
  const title = document.createElement('h2');
  title.textContent = 'Chưa mở được ứng dụng';
  const description = document.createElement('p');
  description.textContent = 'Một thành phần giao diện chưa tải thành công. Hãy tải lại ứng dụng.';
  const retry = document.createElement('button');
  retry.textContent = 'Tải lại ứng dụng';
  retry.onclick = () => window.location.reload();
  retry.style.cssText =
    'padding:12px 18px;background:#087f72;color:white;border:0;border-radius:10px;font:inherit';
  status.append(title, description, retry);
  if (import.meta.env.DEV) {
    const detail = document.createElement('pre');
    detail.style.cssText =
      'white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;margin-top:20px';
    detail.textContent = error instanceof Error ? error.message : 'Không tải được mã giao diện.';
    status.append(detail);
  }
}
// Catch module loading failures before React exists, including stale optimized imports.
void import('./main').catch(showStartupError);

export { showStartupError };
