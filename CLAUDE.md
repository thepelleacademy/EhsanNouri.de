# CLAUDE.md – EhsanNouri.de

Personal portfolio of Ehsan Nouri (mechanical R&D / mechatronics engineer). Static site built with
Vite + three.js, deployed to his own server on every push to `main`. The owner writes in Persian;
answer him in Persian.

## Ground rules
- **Do not change the content of projects or certificates** (`content/projects.json`,
  `content/certificates.json`, `media/`) unless he asks for it explicitly. He edits those himself in `/admin`.
- Keep the look: neon on black (cyan / blue / red accents), 3D hero, plus the light themes. Responsive.
- Every visible text exists in three languages: `fa` (RTL), `en`, `de`. Never add a string in one
  language only. Content values are `{ "fa": "…", "en": "…", "de": "…" }`; interface strings live in
  `content/ui/{fa,en,de}.json`.
- `job-hunter/` is a separate Python tool (job.ehsannouri.de) with its own workflow; a bot commits
  there daily. Do not touch it when working on the site.
- Run `npm run build` and make sure it passes before pushing. Push to `main` deploys to production.

## Commands
```bash
npm ci
npm run dev      # http://localhost:5173  (admin: /admin/)
npm run build    # -> dist/ (site + dist/admin/ + sitemap.xml)
npm run preview  # serve dist/
```

## Layout
| Path | What |
|---|---|
| `index.html` | Site shell. `<!-- seo:head -->` / `<!-- seo:noscript -->` are filled at build time. |
| `src/main.js` | Router (hash routes `#/projects/<id>` …), panels, menus, tiles. Lazy-loads `scene.js`. |
| `src/scene.js` | three.js hero (wireframe flange). Own chunk, loaded after first paint. |
| `src/ring.js`, `spring.js` | 3D certificate ring (CSS 3D, no three.js). |
| `src/i18n.js` | Language choice: `?lang=` → saved choice → country (Cloudflare `/cdn-cgi/trace`) → browser → default. Sets `<html lang/dir>`, title, description, canonical. |
| `src/theme.js`, `src/config.js` | Six themes; tunables for hero, ring, menu sizes. Colour tokens at top of `src/styles.css`. |
| `src/content.js` | Imports all `content/*.json`; `?preview` overlays unsaved admin edits. |
| `content/*.json` | All texts and data (edited in `/admin`). `site.json` = name, domain, contacts, meta, languages. |
| `admin/` | Admin panel at `/admin` (GitHub token encrypted in the browser, commits via Git Data API). `noindex`. |
| `build/seo.js` | Vite plugin: OG/Twitter meta, hreflang, JSON-LD `Person` + `WebSite`, `<noscript>` summary, `sitemap.xml` — all generated from `content/*.json`. |
| `public/` | Copied as is: `img/`, `files/` (CV), `favicon.svg`, `robots.txt`. |
| `.github/workflows/deploy.yml` | Build + rsync `dist/` to the server over SSH (ignores `job-hunter/**`). |

## SEO notes
- One URL with language variants `/?lang=fa|en|de`; `x-default` is `/`. A page opened with `?lang=`
  sets its canonical to itself (`src/i18n.js`).
- Title/description per language come from `content/site.json → meta`.
- The JSON-LD and OG image use `site.photo` and `site.domain`; change them there, not in HTML.

## Conventions
- Plain ES modules, no framework, no TypeScript. Two-space indent, single quotes.
- Escape any content inserted as HTML with `esc()` (see `src/main.js`).
- Keep the first paint light: heavy modules (three.js) go behind `import()`.
