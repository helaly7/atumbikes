// Builds one real page per bike at /bikes/<id>/index.html, plus sitemap.xml.
//
// index.html stays the single source: bike data, styles and scripts all live there.
// After you change a bike (name, photos, parts, description...) run:
//
//     node tools/build-bike-pages.mjs
//
// and commit the updated bikes/ folder, sitemap.xml and any new images/*-360.jpg and
// images/*-700.jpg files together with index.html.
//
// Each bike page is a copy of index.html with its own <title>, description,
// canonical URL, social preview (og:*) and structured data, and with the bike's
// content already in the HTML, so search engines and link previews see it
// without running JavaScript. In the browser the same script takes over as usual.

import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { LOCALES, buildLocale, langMenu, hreflangLinks } from './locales.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://atumbikes.com';
let html = readFileSync(join(ROOT, 'index.html'), 'utf8');
// hreflang belongs on the home page only (bike pages have no translated twin yet), so
// strip it before any page is copied from index.html and add it back at the end.
const HREFLANG = hreflangLinks(SITE);
html = html.replace(/<link rel="alternate" hreflang="[^"]*" href="[^"]*">\n/g, '');
// Language menu in the header of every English page (from LOCALES in tools/locales.mjs).
{
  const re = /(<!--pr:lang-->)[\s\S]*?(<!--\/pr:lang-->)/;
  if (!re.test(html)) throw new Error('index.html: no <!--pr:lang--> markers');
  html = html.replace(re, (_, a, b) => a + langMenu('en') + b);
}

// ---------------------------------------------------------------- run the page script with a stub DOM
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
if (scripts.length !== 1) throw new Error(`expected one inline <script>, found ${scripts.length}`);
const logoSrc = (html.match(/<a class="logo"[^>]*><img[^>]*src="([^"]+)"/) || [])[1] || '';

function stub(store = {}) {
  return new Proxy(function () {}, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => '';
      if (k === Symbol.iterator) return [][Symbol.iterator];
      if (k === 'then') return undefined;
      if (k === 'querySelectorAll') return () => [];
      if (k in store) return store[k];
      return (store[k] = stub());
    },
    set(t, k, v) { store[k] = v; return true; },
    apply() { return stub(); },
    construct() { return stub(); },
  });
}
const els = {};
const getEl = sel => (els[sel] ||= sel === '.logo img' ? { src: logoSrc } : stub({ innerHTML: '', hidden: false, dataset: {} }));
const sandbox = {
  document: {
    querySelector: getEl, getElementById: id => getEl('#' + id), querySelectorAll: () => [],
    addEventListener() {}, title: '', hidden: false,
    body: { dataset: {} },   // the page script reads data-static off it
  },
  location: { hash: '', pathname: '/', replace() {}, href: SITE + '/' },
  addEventListener() {}, scrollTo() {}, setInterval() { return 0; }, clearInterval() {}, setTimeout() { return 0; },
  matchMedia: () => ({ matches: true }), Image: function () {}, history: stub(), console,
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(
  scripts[0] + '\n;globalThis.__site={BIKES,IMGS,renderBike,bp:document.querySelector("#bikepage"),'
    // The page script fills these in on load (drawChips/drawGrid/drawJ and the two
    // top-level assignments). Grab the HTML it produced so the same markup can be
    // baked into index.html below.
    + 'REVIEWS,SHOPS,shopsPage,bikesPage,SHOW,showItems,numsHtml,'
    + 'home:{ddm:document.querySelector("#ddm").innerHTML,chips:document.querySelector("#chips").innerHTML,'
    + 'grid:document.querySelector("#grid").innerHTML,show:document.querySelector("#showIn").innerHTML,cards:document.querySelector("#cardsIn").innerHTML,nums:document.querySelector("#numsIn").innerHTML,'
    + 'jchips:document.querySelector("#jchips").innerHTML,jbody:document.querySelector("#jbody").innerHTML}};',
  sandbox, { filename: 'index.html <script>' },
);
const { BIKES, IMGS, renderBike, bp, home, REVIEWS, SHOPS, shopsPage, bikesPage, SHOW, showItems, numsHtml } = sandbox.__site;

// ---------------------------------------------------------------- helpers
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const abs = p => (/^https?:/.test(p) ? p : SITE + (p.startsWith('/') ? p : '/' + p));
const KIND = { MTB: 'mountain bike', Road: 'road bike', Gravel: 'gravel bike', Hybrid: 'hybrid bike', City: 'city bike' };
function short(text, max = 158) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const stop = cut.lastIndexOf('. ');
  return stop > 80 ? cut.slice(0, stop + 1) : cut.slice(0, cut.lastIndexOf(' ')) + '…';
}
function setTag(doc, re, tag, what) {
  if (!re.test(doc)) throw new Error(`index.html: could not find ${what}`);
  return doc.replace(re, () => tag);
}

// ---------------------------------------------------------------- bake the home page
// Without this the range, the close-ups and the journey only exist once the browser
// has run the script, so a crawler sees a home page with no links to the 12 bike
// pages. Write the markup the script produces between the <!--pr:name--> markers in
// index.html instead: the same script still redraws it in the browser, so the page
// behaves exactly as before, but the links and the text are in the HTML as served.
function bake(doc, name, markup) {
  const re = new RegExp(`(<!--pr:${name}-->)[\\s\\S]*?(<!--/pr:${name}-->)`);
  if (!re.test(doc)) throw new Error(`index.html: no <!--pr:${name}--> markers`);
  return doc.replace(re, (_, a, b) => a + markup + b);
}
for (const [name, markup] of Object.entries(home)) {
  if (!markup) throw new Error(`the page script rendered nothing for #${name}`);
  html = bake(html, name, markup);
}
const bikeLinks = [...html.matchAll(/href="\/bikes\/([a-z-]+)\/"/g)].map(m => m[1]);
for (const b of BIKES) {
  if (!bikeLinks.includes(b.id)) throw new Error(`index.html has no link to /bikes/${b.id}/`);
}

// The home page sections are not needed on bike pages; keep only the empty
// containers the script fills in, so it runs unchanged.
const homeShell = '<main id="top" hidden><div id="showIn"></div><div id="cardsIn"></div><div id="numsIn"></div><div id="chips"></div><div id="grid"></div>'
  + '<div id="jchips"></div><div id="jbody"></div></main>';

// ---------------------------------------------------------------- one page per bike
rmSync(join(ROOT, 'bikes'), { recursive: true, force: true });
const urls = [];
for (const b of BIKES) {
  const url = `${SITE}/bikes/${b.id}/`;
  const kind = KIND[b.cat] || 'bike';
  const title = `${b.name} ${kind} | ATUM Bikes`;
  const sizes = (b.sizes || []).join(' and ');
  const raw = (b.desc || '').includes(': ') ? b.desc.slice(b.desc.indexOf(': ') + 2) : (b.desc || '');
  const intro = raw.charAt(0).toUpperCase() + raw.slice(1);
  const lead = `${b.name} ${kind} from ATUM Bikes.`;
  const tail = sizes ? ` Size${b.sizes.length > 1 ? 's' : ''} ${sizes}.` : '';
  const desc = short(`${lead} ${short(intro, Math.max(40, 158 - lead.length - tail.length - 2))}${tail}`.replace(/\s+/g, ' ').trim());
  const photos = (b.photos || []).map(i => abs(IMGS[i]));
  const image = photos[0] || `${SITE}/images/og.jpg`;

  renderBike(b);
  const body = bp.innerHTML;
  if (!body || !body.includes(b.name)) throw new Error(`renderBike produced nothing for ${b.id}`);

  // Product markup is only emitted for a bike that has real reviews in REVIEWS,
  // because Google accepts Product only with offers, review or aggregateRating.
  // Every bike is "Ask for price", so offers is not available; the aggregateRating
  // below is computed from the very reviews rendered on the page, which is what
  // Google requires. A bike with no reviews gets breadcrumbs only.
  // Never hand-write an aggregateRating, and never add a review nobody sent.
  // When real prices exist, add this to the Product object as well:
  //   offers: { '@type': 'Offer', url, price: '<price>', priceCurrency: '<ISO code>',
  //             availability: 'https://schema.org/InStock',
  //             seller: { '@type': 'Organization', name: 'ATUM Bikes' } }
  const revs = REVIEWS[b.id] || [];
  for (const r of revs) {
    if (!(r.r >= 1 && r.r <= 5) || !r.n || !r.t || !/^\d{4}-\d{2}-\d{2}$/.test(r.d || '')) {
      throw new Error(`REVIEWS.${b.id}: every review needs n, r 1-5, d as YYYY-MM-DD and t`);
    }
  }
  const rating = revs.length ? Math.round((revs.reduce((t, r) => t + r.r, 0) / revs.length) * 10) / 10 : 0;
  const product = revs.length ? [{
    '@context': 'https://schema.org', '@type': 'Product', name: b.name, url,
    image: photos.length ? photos : [image], description: b.desc,
    category: `${b.cat} bicycles`, brand: { '@type': 'Brand', name: 'ATUM' },
    ...(b.colors ? { color: b.colors.map(c => c.n).join(', ') } : {}),
    ...(b.sizes ? { size: b.sizes.join(', ') } : {}),
    aggregateRating: {
      '@type': 'AggregateRating', ratingValue: rating, reviewCount: revs.length,
      bestRating: 5, worstRating: 1,
    },
    review: revs.map(r => ({
      '@type': 'Review', author: { '@type': 'Person', name: r.n }, datePublished: r.d,
      reviewBody: r.t,
      reviewRating: { '@type': 'Rating', ratingValue: r.r, bestRating: 5, worstRating: 1 },
    })),
  }] : [];

  const ld = [
    ...product,
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'All bikes', item: `${SITE}/bikes/` },
        { '@type': 'ListItem', position: 2, name: b.cat, item: `${SITE}/bikes/#${b.cat.toLowerCase()}` },
        { '@type': 'ListItem', position: 3, name: b.name, item: url },
      ],
    },
  ];
  const ldTag = `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;

  let doc = html;
  doc = setTag(doc, /<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`, '<title>');
  doc = setTag(doc, /<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">`, 'meta description');
  doc = setTag(doc, /<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(b.name + ' | ATUM Bikes')}">`, 'og:title');
  doc = setTag(doc, /<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(desc)}">`, 'og:description');
  doc = setTag(doc, /<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`, 'canonical');
  doc = setTag(doc, /<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`, 'og:url');
  doc = setTag(doc, /<meta property="og:type" content="[^"]*">/, '<meta property="og:type" content="product">', 'og:type');
  doc = setTag(doc, /<meta property="og:image" content="[^"]*">/,
    `<meta property="og:image" content="${esc(image)}">\n<meta property="og:image:alt" content="${esc(b.name + ', ' + kind)}">`, 'og:image');
  doc = doc.replace('</head>', () => `${ldTag}\n</head>`);
  doc = setTag(doc, /<a class="skip" href="#top">/, '<a class="skip" href="#bikepage">', 'skip link');
  doc = setTag(doc, /<main id="top">[\s\S]*?<\/main>\s*<main id="bikepage" hidden><\/main>/,
    `${homeShell}\n<main id="bikepage">${body}</main>`, 'the two <main> elements');

  const out = join(ROOT, 'bikes', b.id, 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, doc);
  urls.push(url);
}

// ---------------------------------------------------------------- /bikes/ hub
// Every bike grouped by category, built from the same shell as where-to-buy.
// It is written after the bike pages because the bikes/ folder is wiped above.
{
  const url = `${SITE}/bikes/`;
  const body = bikesPage();
  for (const b of BIKES) if (!body.includes(`href="/bikes/${b.id}/"`)) throw new Error(`bikesPage has no link to ${b.id}`);
  const cats = [...new Set(BIKES.map(b => b.cat))];
  const title = 'All ATUM bikes: mountain, road, gravel, hybrid and city | ATUM Bikes';
  const desc = short(`The full ATUM range: ${BIKES.length} bikes across ${cats.length} categories (${cats.join(', ')}). `
    + 'Compare models and open any bike for specs, sizes and colours.');
  let doc = html;
  doc = setTag(doc, /<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`, '<title>');
  doc = setTag(doc, /<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">`, 'meta description');
  doc = setTag(doc, /<meta property="og:title" content="[^"]*">/, '<meta property="og:title" content="All ATUM bikes">', 'og:title');
  doc = setTag(doc, /<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(desc)}">`, 'og:description');
  doc = setTag(doc, /<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`, 'canonical');
  doc = setTag(doc, /<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`, 'og:url');
  doc = setTag(doc, /<body>/, '<body data-static="1">', '<body>');
  doc = setTag(doc, /<a class="skip" href="#top">/, '<a class="skip" href="#bikepage">', 'skip link');
  doc = setTag(doc, /<main id="top">[\s\S]*?<\/main>\s*<main id="bikepage" hidden><\/main>/,
    `${homeShell}\n<main id="bikepage">${body}</main>`, 'the two <main> elements');
  const ld = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'ATUM Bikes', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'All bikes', item: url },
    ] },
    { '@context': 'https://schema.org', '@type': 'ItemList', name: 'ATUM bikes',
      itemListElement: BIKES.map((b, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/bikes/${b.id}/`, name: b.name })) },
  ];
  doc = doc.replace('</head>', () => `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n</head>`);
  writeFileSync(join(ROOT, 'bikes', 'index.html'), doc);
  urls.unshift(url);
  console.log(`Built /bikes/ with ${BIKES.length} bikes in ${cats.length} categories`);
}

// ---------------------------------------------------------------- old WordPress addresses
// GitHub Pages cannot send a server redirect, so each old address gets a tiny page
// that forwards at once. Google treats an instant meta refresh as a permanent
// redirect. Found in Search Console > Page indexing > Not found (404), 21 Nov 2026.
const OLD = { home: '/', mtb: '/bikes/#mtb' };
for (const [from, to] of Object.entries(OLD)) {
  const canon = SITE + to.replace(/#.*$/, '');
  const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>Moved | ATUM Bikes</title>
<meta http-equiv="refresh" content="0; url=${to}">
<link rel="canonical" href="${canon}">
<script>location.replace(${JSON.stringify(to)})</script>
</head><body><p>This page has moved to <a href="${to}">${SITE}${to}</a>.</p></body></html>
`;
  rmSync(join(ROOT, from), { recursive: true, force: true });
  mkdirSync(join(ROOT, from), { recursive: true });
  writeFileSync(join(ROOT, from, 'index.html'), page);
}
console.log(`Wrote ${Object.keys(OLD).length} redirects for old addresses: ${Object.keys(OLD).map(k => '/' + k + '/').join(', ')}`);

// ---------------------------------------------------------------- smaller photo copies
// The page asks for <name>-360.jpg and <name>-700.jpg next to every 1000 px photo in
// IMGS (see SRC() in index.html). Make any that are missing. Needs sharp the first
// time a new photo is added:  npm install sharp
const missing = [];
for (const src of new Set(IMGS)) {
  if (!src.endsWith('.jpg')) continue;
  for (const w of [360, 700]) {
    const out = join(ROOT, src.replace(/\.jpg$/, `-${w}.jpg`));
    if (!existsSync(out)) missing.push([join(ROOT, src), out, w]);
  }
}
if (missing.length) {
  let sharp;
  try { sharp = createRequire(import.meta.url)('sharp'); }
  catch { throw new Error(`${missing.length} smaller photo copies are missing and sharp is not installed. Run: npm install sharp`); }
  for (const [from, to, w] of missing) {
    await sharp(from).resize({ width: w }).jpeg({ quality: 80, mozjpeg: true }).toFile(to);
  }
  console.log(`Made ${missing.length} smaller photo copies`);
}

// ---------------------------------------------------------------- where to buy
// One static page built from the same index.html shell as the bike pages, so the
// header, styles and script are identical. data-static tells the page script to
// leave this main alone instead of falling back to the home page view.
{
  const url = `${SITE}/where-to-buy/`;
  const body = shopsPage();
  if (!body.includes(SHOPS[0].n)) throw new Error('shopsPage produced nothing');
  // Title and description follow the data, so adding a country needs no edit here.
  const countries = [...new Set(SHOPS.map(s => s.country))];
  const cities = [...new Set(SHOPS.map(s => s.city))];
  const title = `Where to buy ATUM bikes${countries.length === 1 ? ' in ' + countries[0] : ''} | ATUM Bikes`;
  const desc = short(`ATUM bikes are sold at ${SHOPS.length} shops in ${cities.join(', ')}. `
    + 'Addresses, phone numbers and directions for every stockist, and how to become a distributor.');

  let doc = html;
  doc = setTag(doc, /<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`, '<title>');
  doc = setTag(doc, /<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">`, 'meta description');
  doc = setTag(doc, /<meta property="og:title" content="[^"]*">/, '<meta property="og:title" content="Where to buy ATUM bikes">', 'og:title');
  doc = setTag(doc, /<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(desc)}">`, 'og:description');
  doc = setTag(doc, /<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`, 'canonical');
  doc = setTag(doc, /<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`, 'og:url');
  doc = setTag(doc, /<body>/, '<body data-static="1">', '<body>');
  doc = setTag(doc, /<a class="skip" href="#top">/, '<a class="skip" href="#bikepage">', 'skip link');
  doc = setTag(doc, /<main id="top">[\s\S]*?<\/main>\s*<main id="bikepage" hidden><\/main>/,
    `${homeShell}\n<main id="bikepage">${body}</main>`, 'the two <main> elements');
  const ld = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'ATUM Bikes', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Where to buy', item: url },
    ],
  };
  doc = doc.replace('</head>', () => `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n</head>`);

  rmSync(join(ROOT, 'where-to-buy'), { recursive: true, force: true });
  mkdirSync(join(ROOT, 'where-to-buy'), { recursive: true });
  writeFileSync(join(ROOT, 'where-to-buy', 'index.html'), doc);
  urls.push(url);
  console.log(`Built where-to-buy with ${SHOPS.length} shops in ${cities.length} cities across ${countries.length} ${countries.length === 1 ? 'country' : 'countries'}`);
}

// ---------------------------------------------------------------- sitemap
const today = new Date().toISOString().slice(0, 10);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>${SITE}/</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq></url>
${LOCALES.map(L => `<url><loc>${SITE}${L.path}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq></url>\n`).join('')}${urls.map(u => `<url><loc>${u}</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq></url>`).join('\n')}
</urlset>
`;
writeFileSync(join(ROOT, 'sitemap.xml'), sitemap);
// ---------------------------------------------------------------- translated home pages
for (const L of LOCALES) {
  const dir = join(ROOT, L.path.replace(/\//g, ''));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), buildLocale(L, { html, BIKES, IMGS, SITE, logoSrc, SHOW, showItems, numsHtml }));
}
console.log(`Built translated home pages: ${LOCALES.map(L => L.path).join(', ')}`);
html = html.replace('<link rel="canonical"', HREFLANG + '<link rel="canonical"');
writeFileSync(join(ROOT, 'index.html'), html);
if (!existsSync(join(ROOT, 'CNAME'))) console.warn('note: no CNAME file found');
const withReviews = BIKES.filter(b => (REVIEWS[b.id] || []).length).length;
console.log(`Built ${BIKES.length} bike pages, sitemap.xml with ${urls.length + 1} URLs and baked ${Object.keys(home).length} home page sections`);
console.log(withReviews ? `${withReviews} bike page(s) carry Product markup from real reviews` : 'No reviews yet, so no Product markup (breadcrumbs only)');
