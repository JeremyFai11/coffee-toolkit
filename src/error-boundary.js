/**
 * Install a small UI-level error boundary. Error messages remain on-device and are not sent to analytics.
 * @param {(message: string) => void} showMessage
 */
export function installErrorBoundary(showMessage) {
  const notify = () => showMessage('發生未能預期的問題。你的本機紀錄仍然保留，請重新整理後再試。');
  globalThis.addEventListener('error', notify);
  globalThis.addEventListener('unhandledrejection', notify);
  return () => {
    globalThis.removeEventListener('error', notify);
    globalThis.removeEventListener('unhandledrejection', notify);
  };
}
