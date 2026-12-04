// Detects that the server has a newer build than the page that is running.
//
// A deploy restarts the server; open pages reconnect on their own and would keep
// running their old code against the new game, which can break them (a phone
// stuck on RATE LIMITED). After a reconnect, a page asks for its own HTML again
// and compares the bundled script it names with the one it is running.

const bundleOf = (html, entry) =>
  html.match(new RegExp(`/assets/${entry}-[\\w-]+\\.js`))?.[0] ?? null

/**
 * @param {string} pagePath - The page's URL path, e.g. "/join".
 * @param {string} entry - The bundle's name before its hash, e.g. "join".
 * @param {{ fetch?: typeof fetch, document?: Document }} [deps]
 * @returns {Promise<boolean>} true only when the server names a different bundle.
 */
export async function isStale(
  pagePath,
  entry,
  { fetch = globalThis.fetch, document = globalThis.document } = {},
) {
  const running = [...document.querySelectorAll("script[src]")]
    .map((s) => bundleOf(s.getAttribute("src"), entry))
    .find(Boolean)
  if (!running) return false // dev server: no hashed bundles to compare
  try {
    const response = await fetch(pagePath, { cache: "no-store" })
    if (!response.ok) return false
    const latest = bundleOf(await response.text(), entry)
    return latest !== null && latest !== running
  } catch {
    return false
  }
}
