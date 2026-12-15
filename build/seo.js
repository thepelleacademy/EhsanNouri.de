// Build-time SEO for the site page (index.html), generated from content/*.json so that
// edits made in /admin flow through automatically on the next deploy:
//   - Open Graph / Twitter meta, hreflang alternates, JSON-LD (Person + WebSite)
//   - <noscript> summary for crawlers and visitors without JavaScript
//   - sitemap.xml with hreflang alternates
// Only the site page is touched; the admin page (admin/index.html) is left as it is.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const LANGS = ['fa', 'en', 'de'];
const OG_LOCALE = { fa: 'fa_IR', en: 'en_US', de: 'de_DE' };

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pick = (v, lang = 'en') => (v && typeof v === 'object' && !Array.isArray(v) ? v[lang] || v.en || '' : v || '');

function load(root) {
  const read = (f) => JSON.parse(readFileSync(resolve(root, 'content', f), 'utf8'));
  return { site: read('site.json'), home: read('home.json'), career: read('career.json'), about: read('about.json') };
}

function headTags({ site, home, career }) {
  const base = `https://${site.domain}`;
  const lang = LANGS.includes(site.languages?.default) ? site.languages.default : 'en';
  const title = pick(site.meta?.title, lang) || site.name;
  const desc = pick(site.meta?.description, lang);
  const image = site.photo ? `${base}/${site.photo.replace(/^\/+/, '')}` : '';
  const visible = (l) => (l || []).filter((x) => x.visible !== false);
  const job = visible(career.experience)[0];
  const schools = visible(career.education)
    .map((e) => pick(e.school, 'en'))
    .filter(Boolean)
    .filter((s, i, a) => a.indexOf(s) === i);

  const person = {
    '@type': 'Person',
    '@id': `${base}/#person`,
    name: site.name,
    url: `${base}/`,
    jobTitle: pick(home.role, 'en') || undefined,
    description: desc || undefined,
    image: image || undefined,
    email: site.email ? `mailto:${site.email}` : undefined,
    address: site.imprint?.city
      ? { '@type': 'PostalAddress', addressLocality: site.imprint.city.replace(/^\d+\s*/, ''), addressCountry: 'DE' }
      : undefined,
    worksFor: job ? { '@type': 'Organization', name: pick(job.org, 'en') } : undefined,
    alumniOf: schools.length ? schools.map((name) => ({ '@type': 'EducationalOrganization', name })) : undefined,
    knowsLanguage: ['fa', 'en', 'de'],
    sameAs: [site.linkedin, site.github].filter(Boolean),
  };
  const website = {
    '@type': 'WebSite',
    '@id': `${base}/#website`,
    url: `${base}/`,
    name: site.name,
    inLanguage: LANGS,
    publisher: { '@id': `${base}/#person` },
  };
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@graph': [person, website] }).replace(/</g, '\\u003c');

  const tags = [
    `<meta property="og:description" content="${esc(desc)}" />`,
    `<meta property="og:url" content="${base}/" />`,
    `<meta property="og:site_name" content="${esc(site.name)}" />`,
    `<meta property="og:locale" content="${OG_LOCALE[lang]}" />`,
    ...LANGS.filter((l) => l !== lang).map((l) => `<meta property="og:locale:alternate" content="${OG_LOCALE[l]}" />`),
    image && `<meta property="og:image" content="${esc(image)}" />`,
    image && `<meta property="og:image:alt" content="${esc(site.name)}" />`,
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(desc)}" />`,
    image && `<meta name="twitter:image" content="${esc(image)}" />`,
    `<meta name="author" content="${esc(site.name)}" />`,
    ...LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${base}/?lang=${l}" />`),
    `<link rel="alternate" hreflang="x-default" href="${base}/" />`,
    `<script type="application/ld+json">${ld}</script>`,
  ];
  return tags.filter(Boolean).join('\n    ');
}

function noscript({ site, home }) {
  const lines = LANGS.map(
    (l) =>
      `<p lang="${l}"${l === 'fa' ? ' dir="rtl"' : ''}><strong>${esc(pick(home.name, l) || site.name)}</strong> – ${esc(pick(home.role, l))}. ${esc(pick(site.meta?.description, l))}</p>`,
  );
  const links = [
    site.email && `<a href="mailto:${esc(site.email)}">${esc(site.email)}</a>`,
    site.linkedin && `<a href="${esc(site.linkedin)}">LinkedIn</a>`,
    site.github && `<a href="${esc(site.github)}">GitHub</a>`,
  ].filter(Boolean);
  return `<noscript><div class="noscript">${lines.join('')}<p>${links.join(' · ')}</p></div></noscript>`;
}

function sitemap({ site }) {
  const base = `https://${site.domain}`;
  const today = new Date().toISOString().slice(0, 10);
  const alts = [
    ...LANGS.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${base}/?lang=${l}"/>`),
    `<xhtml:link rel="alternate" hreflang="x-default" href="${base}/"/>`,
  ].join('');
  const urls = [`${base}/`, ...LANGS.map((l) => `${base}/?lang=${l}`)]
    .map((u) => `  <url><loc>${u.replace(/&/g, '&amp;')}</loc><lastmod>${today}</lastmod>${alts}</url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`;
}

export function seo() {
  let root = process.cwd();
  return {
    name: 'ehsannouri-seo',
    configResolved(cfg) {
      root = cfg.root;
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        if (!/(^|[\\/])index\.html$/.test(ctx.filename) || /[\\/]admin[\\/]/.test(ctx.filename)) return html;
        const data = load(root);
        return html
          .replace('<!-- seo:head -->', headTags(data))
          .replace('<!-- seo:noscript -->', noscript(data));
      },
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap(load(root)) });
    },
  };
}
