/**
 * A person's Wikipedia article, from `identifiers.wikipedia` in the data: an article
 * title ("Ada Lovelace"), optionally with a language ("fr:Guillaume le
 * Conquérant"), or a full https link to a wikipedia.org article. Anything else gives
 * no link: the viewer links only to Wikipedia.
 */
export function wikipediaLink(identifiers?: Record<string, string>): { url: string; title: string } | undefined {
  const v = identifiers?.wikipedia?.trim();
  if (!v) return undefined;
  if (/^https?:\/\//i.test(v)) {
    let u: URL;
    try {
      u = new URL(v);
    } catch {
      return undefined;
    }
    const m = /^\/wiki\/(.+)$/.exec(u.pathname);
    if (u.protocol !== 'https:' || !/^([a-z-]+\.)?(m\.)?wikipedia\.org$/i.test(u.hostname) || !m) return undefined;
    let title = m[1];
    try {
      title = decodeURIComponent(title);
    } catch {
      // a malformed escape: show it as written
    }
    return { url: u.href, title: title.replace(/_/g, ' ') };
  }
  const lang = /^([a-z]{2,3}(?:-[a-z]+)?):(.+)$/i.exec(v);
  const title = (lang ? lang[2] : v).trim();
  const host = `${(lang ? lang[1] : 'en').toLowerCase()}.wikipedia.org`;
  return { url: `https://${host}/wiki/${encodeURIComponent(title.replace(/ /g, '_')).replace(/%2F/g, '/')}`, title };
}
