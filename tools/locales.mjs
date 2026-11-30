// Translated home pages (/ar/, /es/ …) and the language menu — used by build-bike-pages.mjs.
//
// Each language is one file in tools/locales/ holding only its wording (and, for
// Arabic, its RTL font and CSS). The layout below is shared: hero with the same
// rotating bike slideshow as the English home, every bike grouped by category
// with a translated description (cards link to the English bike pages), contact
// and footer. Bike names, photos, sizes and order come from BIKES in index.html.
//
// To add a language: copy tools/locales/es.mjs, translate it, and add it to
// LOCALES below. The build then writes its page, adds it to the sitemap, the
// hreflang tags and the language menu on every page.

import ar from './locales/ar.mjs';
import es from './locales/es.mjs';

export const LOCALES = [ar, es];

// Order in the language menu.
const MENU = [{ code: 'en', path: '/', name: 'English', short: 'EN' }, ...LOCALES];

const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const GLOBE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.7 3.8 5.7 3.8 9s-1.2 6.3-3.8 9c-2.6-2.7-3.8-5.7-3.8-9S9.4 5.7 12 3z"/></g></svg>';

// The language dropdown. <details> opens and closes without script; LANG_JS
// only adds closing on an outside click or Escape.
export function langMenu(current, label = 'Language') {
  const cur = MENU.find(l => l.code === current) || MENU[0];
  return `<details class="lng"><summary aria-label="${esc(label)}: ${esc(cur.name)}">${GLOBE}<span>${esc(cur.short)}</span><span class="car" aria-hidden="true">▾</span></summary><ul>`
    + MENU.map(l => `<li><a href="${l.path}" lang="${l.code}" hreflang="${l.code}"${l.code === current ? ' aria-current="page"' : ''}>${esc(l.name)}</a></li>`).join('')
    + '</ul></details>';
}
export const LANG_JS = "document.addEventListener('click',e=>{document.querySelectorAll('details.lng[open]').forEach(d=>{if(!d.contains(e.target))d.open=false})});document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelectorAll('details.lng[open]').forEach(d=>{d.open=false;d.querySelector('summary').focus()})});";

// <link rel="alternate"> for the home page in every language.
export const hreflangLinks = SITE => [`<link rel="alternate" hreflang="en" href="${SITE}/">`]
  .concat(LOCALES.map(L => `<link rel="alternate" hreflang="${L.code}" href="${SITE}${L.path}">`))
  .concat(`<link rel="alternate" hreflang="x-default" href="${SITE}/">`).join('\n') + '\n';

// Layout pieces every translated page adds on top of the English stylesheet.
const SHARED_CSS = `
.tnav{display:flex;align-items:center;gap:18px;font-size:16px}
.tnav>a{color:var(--muted);text-decoration:none;padding:11px 2px;white-space:nowrap}
.tnav>a:hover{color:var(--ink)}
@media (max-width:639px){.tnav{gap:12px;font-size:15px}}
[dir=rtl] .mbar{margin:0 8px 0 -10px}[dir=rtl] .nvl>a.soc{margin:20px 0 0 8px}
.tcats{display:flex;flex-wrap:wrap;gap:8px;margin:22px 0 8px}
.tcats a{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border:1px solid var(--line);border-radius:999px;color:var(--ink);text-decoration:none}
.tcats a:hover{border-color:var(--ink)}
.tcat{padding-top:36px;scroll-margin-top:84px}
.tcat h3{font-size:24px;margin:0 0 18px}
.tcat h3 small{color:var(--muted);font-weight:500;font-size:15px;margin-inline-start:8px}
.card .desc{color:var(--muted);font-size:15px;margin:8px 0 0}
.card .more{display:inline-block;margin-top:8px;font-size:14px;font-weight:600;color:var(--link)}
.note{color:var(--muted);font-size:15px;margin-top:18px}
`;

export function buildLocale(L, { html, BIKES, IMGS, SITE, logoSrc, SHOW, showItems, numsHtml }) {
  const missing = BIKES.filter(b => !L.bikes[b.id]).map(b => b.id);
  if (missing.length) console.warn(`${L.code}: no text for ${missing.join(', ')} — using English. Add them to tools/locales/${L.code}.mjs`);

  const style = (html.match(/<style>[\s\S]*?<\/style>/) || [''])[0].replace('</style>', SHARED_CSS + L.css + '</style>');
  const fonts = (html.match(/<link[^>]+fonts\.googleapis\.com\/css2[^>]*>/) || [''])[0];
  const preconnect = [...html.matchAll(/<link rel="preconnect"[^>]*>/g)].map(m => m[0]).join('\n');
  const contact = (html.match(/<section id="contact">[\s\S]*?<\/section>/) || [''])[0];
  const svgOf = name => (contact.match(new RegExp(`(<svg(?:(?!<svg)[\\s\\S])*?<\\/svg>)<span class="sr">${name}`)) || [, ''])[1];
  const catName = c => L.cat[c] || c;
  const catOne = c => L.catOne(catName(c));

  const img = (i, alt, sizes) => {
    const p = IMGS[i];
    if (!p.endsWith('.jpg')) return `<img src="${p.replace(/\.webp$/, '-poster.jpg')}" alt="${esc(alt)}" loading="lazy">`;
    const b = p.replace(/\.jpg$/, '');
    return `<img src="${p}" srcset="${b}-360.jpg 360w, ${b}-700.jpg 700w, ${p} 1000w" sizes="${sizes}" alt="${esc(alt)}" loading="lazy">`;
  };

  const card = b => {
    const t = L.bikes[b.id] || { sub: b.sub || '', desc: b.desc || '' };
    return `<a class="card" href="/bikes/${b.id}/"><div class="pic ph">${b.photos ? img(b.photos[0], `${b.name} — ${catOne(b.cat)}`, '(max-width:760px) 92vw, 380px') : ''}</div>`
      + `<div class="meta"><h3 lang="en">${esc(b.name)}</h3><span class="price">${L.price}</span></div>`
      + `<p class="cat">${esc(t.sub)}. ${L.sizes}: ${b.sizes.map(L.size).join(L.sep)}</p>`
      + `<p class="desc">${esc(t.desc)}</p><span class="more">${L.more}</span></a>`;
  };

  const cats = ['MTB', 'Road', 'Gravel', 'Hybrid', 'City'].filter(c => BIKES.some(b => b.cat === c));
  const sections = cats.map(c => {
    const list = BIKES.filter(b => b.cat === c);
    return `<div class="tcat" id="cat-${c.toLowerCase()}"><h3>${catName(c)} <small>${L.models(list.length)}</small></h3><div class="grid">${list.map(card).join('')}</div></div>`;
  }).join('\n');

  // Showroom, numbers band, intro and reveals: the same code and data as the English
  // home page (SHOW, showroom(), reveal() in index.html), with translated text.
  const src = name => { const m = html.match(new RegExp(`/\\*${name}\\{\\*/([\\s\\S]*?)/\\*\\}${name}\\*/`)); if (!m) throw new Error(`index.html: no /*${name}{*/ block`); return m[1]; };
  const SHOWJS = src('showroom'), REVEALJS = src('reveal');
  const [showMarkup, cardsHtml] = new Function(`${SHOWJS};return [showMarkup, cardsHtml];`)();
  const items = showItems(SHOW, {
    kick: b => catOne(b.cat), sub: b => (L.bikes[b.id] || b).sub,
    sizes: b => `${b.sizes.length > 1 ? L.sizes : (L.sizeOne || L.sizes)}: ${b.sizes.map(L.size).join(L.sep)}`, colour: n => (L.colors || {})[n] || n,
  });
  const intro = (html.match(/<!--intro-->[\s\S]*?<!--\/intro-->/) || [''])[0];
  const gate = (html.match(/<script id="introGate">[\s\S]*?<\/script>/) || [''])[0];
  const script = `${SHOWJS}\n${REVEALJS}\n{const sh=showroom(document.getElementById('showIn'),${JSON.stringify(items)},${JSON.stringify(L.show)});`
    + `introStart(()=>sh.go(0,1));reveal('.picks h2,.s-card,.nums-lede,.nums-grid>div,#bikes h2,#bikes .lede,.tcats,.tcat h3,.card,#contact h2,.ccard')}\n` + LANG_JS + '\n' + menuJs();

  // Phone menu (☰): same markup, CSS and behaviour as the English header.
  const socials = [...html.matchAll(/<a class="ct soc" (href="[^"]+")[^>]*aria-label="ATUM on (Facebook|Instagram)"[^>]*>([\s\S]*?)<\/a>/g)]
    .slice(0, 2).map(m => `<a class="soc" ${m[1]} target="_blank" rel="noopener" aria-label="${esc(m[2] === 'Facebook' ? L.sr.fb : L.sr.ig)}">${m[3]}</a>`).join('');
  const menuBtn = ((html.match(/<div class="mbar">[\s\S]*?<\/button><\/div>/) || [''])[0]).replace('aria-label="Menu"', `aria-label="${esc(L.menu)}"`);
  function menuJs() { return `{const hdr=document.querySelector('header'),mnb=document.getElementById('mnb'),nvl=document.getElementById('nvl');if(mnb){const set=o=>{hdr.classList.toggle('mo',o);mnb.setAttribute('aria-expanded',o);mnb.setAttribute('aria-label',o?${JSON.stringify(L.closeMenu)}:${JSON.stringify(L.menu)});document.documentElement.style.overflow=o?'hidden':''};`
    + `mnb.onclick=()=>set(!hdr.classList.contains('mo'));nvl.addEventListener('click',e=>{if(e.target.closest('a'))set(false)});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&hdr.classList.contains('mo')){set(false);mnb.focus()}});addEventListener('resize',()=>{if(innerWidth>=640&&hdr.classList.contains('mo'))set(false)})}}`; }
  if (!socials || !menuBtn) throw new Error('index.html: could not copy the phone menu (socials or .mbar)');

  const url = SITE + L.path;
  const ld = {
    '@context': 'https://schema.org', '@type': 'ItemList', name: L.listName, inLanguage: L.code,
    itemListElement: BIKES.map((b, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/bikes/${b.id}/`, name: b.name })),
  };

  return `<!DOCTYPE html>
<html lang="${L.code}"${L.dir === 'rtl' ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(L.title)}</title>
<meta name="description" content="${esc(L.desc(BIKES.length))}">
<meta name="theme-color" content="#1E4CA2">
<link rel="canonical" href="${url}">
${hreflangLinks(SITE)}<meta property="og:title" content="${esc(L.ogTitle)}">
<meta property="og:description" content="${esc(L.ogDesc)}">
<meta property="og:url" content="${url}">
<meta property="og:type" content="website">
<meta property="og:locale" content="${L.ogLocale}">
<meta property="og:image" content="${SITE}/images/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/images/img00-a1500afe.png">
<link rel="apple-touch-icon" href="/images/img01-1beb9f46.png">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
${preconnect}
${fonts}
${L.fontLink}
${style}
${gate}
</head>
<body>
${intro}
<a class="skip" href="#top">${L.skip}</a>
<header><div class="wrap"><a class="logo" href="${L.path}" aria-label="${esc(L.home)}"><img src="${logoSrc}" alt="ATUM" width="380" height="149"></a>
<nav class="tnav" aria-label="${esc(L.navLabel)}"><a href="#bikes">${L.nav.bikes}</a><div class="nvl" id="nvl"><a href="/where-to-buy/">${L.nav.buy}</a><a href="#contact">${L.nav.contact}</a>${socials}</div>${langMenu(L.code, L.langLabel)}</nav>${menuBtn}</div></header>

<main id="top">
<section class="show" id="show" aria-roledescription="carousel" aria-label="${esc(L.showLabel)}">
<div class="wrap show-top"><h1 class="show-h1">${L.h1.replace(/<br>/g, ' ')}</h1></div>
<div id="showIn">${showMarkup(items, L.show)}</div>
</section>

<section class="picks"><div class="wrap">
<h2>${L.show.cardsH}</h2>
<div class="s-cards">${cardsHtml(items)}</div>
</div></section>

<section class="nums"><div class="wrap">
<p class="nums-lede">${L.heroP}</p>
<div class="nums-grid">${numsHtml(L.nums)}</div>
</div></section>

<section id="bikes"><div class="wrap">
<h2>${L.rangeH}</h2>
<p class="lede">${L.rangeLede}</p>
<nav class="tcats" aria-label="${esc(L.catsLabel)}">${cats.map(c => `<a href="#cat-${c.toLowerCase()}">${catName(c)}</a>`).join('')}</nav>
${sections}
<p class="note">${L.note}</p>
</div></section>

<section id="contact"><div class="wrap">
<h2>${L.contactH}</h2>
<p class="lede">${L.contactLede}</p>
<div class="cgrid">
<a class="ccard" href="mailto:support.atumbikes@gmail.com?subject=${encodeURIComponent(L.mailSubject)}" target="_blank" rel="noopener"><span class="ck">${svgOf('Email')}<span class="sr">${L.sr.email}</span></span><span class="cv">support.atumbikes@gmail.com</span></a>
<a class="ccard" href="https://www.facebook.com/atumbikesofficial/" target="_blank" rel="noopener"><span class="ck">${svgOf('Facebook')}<span class="sr">${L.sr.fb}</span></span><span class="cv">facebook.com/atumbikesofficial</span></a>
<a class="ccard" href="https://www.instagram.com/atumbikesofficial/" target="_blank" rel="noopener"><span class="ck">${svgOf('Instagram')}<span class="sr">${L.sr.ig}</span></span><span class="cv">@atumbikesofficial</span></a>
<a class="ccard" href="/where-to-buy/"><span class="ck">${svgOf('Warranty')}<span class="sr">${L.sr.buy}</span></span><span class="cv tx">${L.buyCard}</span></a>
</div>
</div></section>
</main>

<footer><div class="wrap"><span>${L.footer1}</span><span>${L.footer2} <a href="mailto:support.atumbikes@gmail.com" target="_blank" rel="noopener">support.atumbikes@gmail.com</a></span></div></footer>
<script>${script}</script>
</body>
</html>
`;
}
