// Links between the acts. Act 3 is a built bundle (drive/dist) that is not committed, so on a fresh
// checkout its page may not exist yet. Ask before leaving: nobody should be sent to a 404.

/**
 * Whether `href` answers on this server. Never throws. Cross-origin targets are assumed reachable
 * (they cannot be probed without CORS, and the game only links inside its own origin).
 */
export async function reachable(href, { timeoutMs = 4000 } = {}) {
  if (!href || typeof fetch !== 'function') return true;
  let url;
  try {
    url = new URL(href, window.location.href);
  } catch (_) {
    return false;
  }
  if (url.origin !== window.location.origin) return true;
  url.hash = '';
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    // GET, not HEAD: some simple static servers answer HEAD with 501.
    const resp = await fetch(url.href, { method: 'GET', cache: 'no-store', signal: controller?.signal });
    return resp.ok;
  } catch (_) {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
