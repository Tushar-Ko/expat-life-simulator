// Builds the readable city pages in cost-of-living/ and sitemap.xml.
// Costs come from data.json, and the sums come from the simulator's own code in
// index.html, so the pages always agree with the simulator.
// Run: node tools/build-pages.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SITE = 'https://expatlifesimulator.com';
const DIR = 'cost-of-living';
const read = f => readFileSync(join(ROOT, f), 'utf8');
const D = JSON.parse(read('data.json'));
const app = read('index.html');

// ---------- the simulator's own model ----------
const from = app.indexOf('const FAMS'), to = app.indexOf('// ---------- map ----------');
if (from < 0 || to < from) throw new Error('Could not find the cost model in index.html (looked from "const FAMS" to the "map" comment)');
const { calc, verdict, home, FAMS, TIERS, TL, money, small } = new Function('DATA', `${app.slice(from, to)}
D = DATA; return {calc, verdict, home, FAMS, TIERS, TL, money, small};`)(D);
const token = app.match(/"token": "([0-9a-f]+)"/)?.[1];
if (!token) throw new Error('Could not find the Cloudflare analytics token in index.html');
const analytics = `<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${token}"}'></script>`;

// ---------- helpers ----------
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const date = (s, o) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', ...o });
const MONTH = date(D.asOf, { month: 'long', year: 'numeric' }), YEAR = D.asOf.slice(0, 4);
const FAM_KEYS = Object.keys(FAMS);
const WHO = { single: 'a single person', couple: 'a couple', c1: 'a couple with one child', c2: 'a couple with two children' };
const cap = s => s[0].toUpperCase() + s.slice(1);
// Salary at which `keep` of it is left after costs, rounded up to a round figure.
const needed = (costs, keep, cur) => { const step = small(cur) ? 10 : 100; return Math.ceil(costs / (1 - keep) / step) * step; };
const SALARIES = cur => small(cur) ? [500, 1000, 1500, 2000, 3000] : [5000, 10000, 15000, 20000, 30000];
const CITIES = Object.entries(D.countries).flatMap(([key, C]) => C.cities.map(c => ({ key, C, c, cur: C.cur, slug: slug(c.name), url: `/${DIR}/${slug(c.name)}/` })));
const costs = (x, fam, tier) => calc(x.key, x.c.id, fam, tier, 0).costs;
const usd = (v, cur) => `$${(Math.round(v / D.usdPer[cur] / 10) * 10).toLocaleString('en-US')}`;
const table = (caption, head, rows) => `<div class="scroll"><table><caption>${caption}</caption><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((v, i) => i ? `<td>${v}</td>` : `<th scope="row">${v}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;

function page({ path, title, desc, crumbs, body }) {
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebPage', '@id': SITE + path, url: SITE + path, name: title, description: desc, inLanguage: 'en', dateModified: D.asOf, isPartOf: { '@type': 'WebSite', name: 'Expat life simulator', url: SITE + '/' } },
    { '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + p })) }
  ] };
  return `<!DOCTYPE html>
<!-- Built by tools/build-pages.mjs. Edit that file or data.json, not this page. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Expat life simulator">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}/preview.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/${DIR}/style.css">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body>
<header class="top"><div class="wrap"><a href="/">Expat life simulator</a><span>Costs as of ${date(D.asOf, { month: 'short', year: 'numeric' })}</span></div></header>
<main>
${body}
</main>
<footer><div class="wrap"><p><a href="/">Salary simulator</a> · <a href="/${DIR}/">All Gulf cities</a></p><p>Estimates to help you plan, not financial advice. Check rents and fees for your own case before you accept an offer.</p></div></footer>
${analytics}
</body>
</html>
`;
}

// ---------- one city ----------
function cityPage(x) {
  const { C, c, cur } = x, n = esc(c.name), m = v => money(v, cur), num = v => Math.round(v).toLocaleString('en-US'), mid = 'optimised';
  const single = costs(x, 'single', mid), family = costs(x, 'c2', mid);
  const low = costs(x, 'single', 'frugal');
  const title = `Cost of living in ${c.name} ${YEAR}: what salary do you need?`;
  const desc = `Living in ${c.name} costs about ${m(single)} a month for a single person and ${m(family)} for a family of four, with rent, car and school fees. See the salary you need.`;

  const lines = FAM_KEYS.map(f => calc(x.key, c.id, f, mid, 0));
  const keys = [...new Set(lines.flatMap(r => r.L.map(l => l.key)))].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  const amount = (r, k) => { const l = r.L.find(l => l.key === k); return l ? num(l.amt) : '–'; };

  const reach = (sal, fam) => {
    // The most generous lifestyle that still leaves at least 10% of the salary.
    const ok = [...TIERS].reverse().map(t => [t, calc(x.key, c.id, fam, t, sal)]).find(([, r]) => r.pct >= 10);
    if (ok) return `${TL[ok[0]]}<small>${num(ok[1].left)} left</small>`;
    const r = calc(x.key, c.id, fam, 'frugal', sal);
    return r.left >= 0 ? `Tight<small>${num(r.left)} left</small>` : `Too low<small>${num(-r.left)} short</small>`;
  };

  const R = c.rent, a = c.areas;
  const rents = [
    ['Room in a shared flat', '–', m(R.room)],
    [`Budget: ${esc(a.b)}`, m(R.b1), m(R.b2)], [`Mid-range: ${esc(a.m)}`, m(R.m1), m(R.m2)], [`Premium: ${esc(a.p)}`, m(R.p1), m(R.p2)]
  ];
  const fees = [];
  if (c.housingFee) fees.push(`Renting your own home adds a municipality housing fee, counted here as ${c.housingFee}% of the rent.`);
  if (C.levyPerDependent) fees.push(`Each family member you sponsor adds a dependent fee of ${m(C.levyPerDependent)} a month, so a couple with two children pays ${m(C.levyPerDependent * 3)}.`);

  const rank = [...CITIES].sort((p, q) => costs(q, 'c2', mid) / D.usdPer[q.cur] - costs(p, 'c2', mid) / D.usdPer[p.cur]);
  const others = rank.filter(o => o !== x);
  const src = [...new Map(Object.values(c.src).concat([C.car?.src, D.sources.fuel].filter(Boolean), C.levyPerDependent ? [D.sources.levy] : []).map(s => [s.join(), s])).values()];

  return page({ path: x.url, title, desc, crumbs: [['Expat life simulator', '/'], ['Cost of living in the Gulf', `/${DIR}/`], [c.name, x.url]], body: `
<section class="hero"><div class="wrap">
<nav aria-label="Breadcrumb"><a href="/${DIR}/">Gulf cities</a> › ${n}</nav>
<h1>Cost of living in ${n} for expats</h1>
<p class="lead">A single person with their own one-bedroom flat and a car spends about <strong>${m(single)} a month</strong> in ${n}. A couple with two children spends about <strong>${m(family)}</strong>, including school fees. Sharing a flat and using public transport brings a single person down to about ${m(low)}.</p>
<a class="cta" href="/?city=${c.id}">Check your own salary</a>
</div></section>
<div class="wrap body">

<h2>What salary do you need in ${n}?</h2>
<p>To live comfortably, which here means keeping at least a quarter of your pay after costs, ${WHO.single} needs about ${m(needed(single, .25, cur))} a month and ${WHO.c2} needs about ${m(needed(family, .25, cur))} on the middle budget.</p>
${table(`Monthly salary to live comfortably, in ${cur}, all allowances included`, ['Who is moving', ...TIERS.map(t => TL[t])], FAM_KEYS.map(f => [FAMS[f].l, ...TIERS.map(t => num(needed(costs(x, f, t), .25, cur)))]))}
<ul class="key">
<li><b>Frugal:</b> a room in a shared flat, or a small flat in a budget area for families, with public transport and cabs.</li>
<li><b>Optimised:</b> your own flat in a mid-range area, with a mid-size sedan on a car loan.</li>
<li><b>Lavish:</b> a home in a premium area, with a mid-size SUV on a car loan.</li>
</ul>

<h2>Is your salary enough for ${n}?</h2>
<p>Each box shows the best lifestyle that still leaves at least 10% of the salary at the end of the month. “Tight” and “Too low” are worked out on the frugal budget.</p>
<div class="reach">
${table(`How far a monthly salary goes, in ${cur}`, ['Salary', ...FAM_KEYS.map(f => FAMS[f].l)], SALARIES(cur).map(s => [num(s), ...FAM_KEYS.map(f => reach(s, f))]))}
</div>

<h2>Monthly costs in ${n}</h2>
<p>These are the middle, optimised budgets. ${fees.join(' ')}</p>
${table(`Monthly costs on an optimised budget, in ${cur}`, ['Cost', ...FAM_KEYS.map(f => FAMS[f].l)], [...keys.map(k => [LABEL[k], ...lines.map(r => amount(r, k))]), ['Total', ...lines.map(r => `<b>${num(r.costs)}</b>`)]])}

<h2>How much is rent in ${n}?</h2>
<p>A one-bedroom flat runs from about ${m(R.b1)} a month in a budget area to ${m(R.p1)} in a premium one. A three to four bedroom family villa (${esc(a.v.replace(/^an? /, ''))}) costs about ${m(R.villa)}.${c.estimated ? ` Rents in ${n} are published as ranges, so the split between areas is our estimate.` : ''}</p>
${table('Typical monthly rent', ['Area', '1 bedroom', '2 bedrooms'], rents.slice(1))}
<p>A private room in a shared flat costs about ${m(R.room)} a month.</p>

<h2>How much are school fees in ${n}?</h2>
<p>Budget Indian-curriculum schools cost about ${m(c.school[0])} a year for each child, mid-range schools about ${m(c.school[1])}, and premium international schools about ${m(c.school[2])}.</p>

<h2>How does ${n} compare with other Gulf cities?</h2>
<p>For a family of four on an optimised budget, ${n} ranks ${rank.indexOf(x) + 1} of ${rank.length}, where 1 is the most expensive. It costs about ${usd(family, cur)} a month in US dollars.</p>
${table('Family of four, monthly costs in US dollars', ['City', 'Per month'], rank.map(o => [o === x ? `<b>${esc(o.c.name)}</b>` : `<a href="${o.url}">${esc(o.c.name)}</a>`, usd(costs(o, 'c2', mid), o.cur)]))}

<h2>What is not included</h2>
<p>These figures leave out medical costs and insurance for your family, money sent home, savings, and one-off moving costs such as the rent deposit, agent fee, furniture and car down payment.</p>

<h2>Where the numbers come from</h2>
<p>Figures are from ${MONTH} and are reviewed every quarter. The next review is due in ${date(D.nextReview, { month: 'long', year: 'numeric' })}.</p>
<ul>${src.map(([t, u]) => `<li><a href="${esc(u)}" rel="noopener">${esc(t)}</a></li>`).join('')}</ul>

<div class="end"><p>Your offer, family and lifestyle will differ from these examples.</p><a class="cta" href="/?city=${c.id}">Try your salary in ${n}</a></div>
</div>` });
}
const ORDER = ['rent', 'fee', 'util', 'net', 'groc', 'dine', 'move', 'school', 'levy'];
const LABEL = { rent: 'Rent', fee: 'Housing fee', util: 'Electricity, water and cooling', net: 'Internet and mobile', groc: 'Groceries', dine: 'Eating out and leisure', move: 'Car, with loan and fuel', school: 'School fees', levy: 'Dependent fee' };

// ---------- all cities ----------
function hubPage() {
  const per = x => costs(x, 'c2', 'optimised') / D.usdPer[x.cur];
  const rank = [...CITIES].sort((p, q) => per(q) - per(p)), top = rank[0], end = rank.at(-1);
  const title = `Cost of living in Gulf cities ${YEAR}, compared for expats`;
  const desc = `Monthly living costs in ${CITIES.length} Gulf cities for a single person and a family of four, from ${top.c.name} to ${end.c.name}, with rent, car and school fees.`;
  return page({ path: `/${DIR}/`, title, desc, crumbs: [['Expat life simulator', '/'], ['Cost of living in the Gulf', `/${DIR}/`]], body: `
<section class="hero"><div class="wrap">
<h1>Cost of living in Gulf cities, compared</h1>
<p class="lead">For a family of four, ${esc(top.c.name)} is the most expensive of these ${CITIES.length} cities at about <strong>${usd(costs(top, 'c2', 'optimised'), top.cur)} a month</strong>, and ${esc(end.c.name)} is the cheapest at about <strong>${usd(costs(end, 'c2', 'optimised'), end.cur)}</strong>. That covers rent, a car, food, bills and school fees.</p>
<a class="cta" href="/">Check your own salary</a>
</div></section>
<div class="wrap body">
<h2>Monthly costs by city</h2>
<p>Each budget covers a flat in a mid-range area and a mid-size car on a loan. Pick a city for the full breakdown, rents by area and the salary you need.</p>
${table('Monthly costs, most expensive first', ['City', 'Single person', 'Family of four', 'Family of four, USD'], rank.map(x => [`<a href="${x.url}">${esc(x.c.name)}</a>`, money(costs(x, 'single', 'optimised'), x.cur), money(costs(x, 'c2', 'optimised'), x.cur), usd(costs(x, 'c2', 'optimised'), x.cur)]))}
<p>Medical costs, savings, money sent home and one-off moving costs are not included. Figures are from ${MONTH} and are reviewed every quarter. Each city page lists its sources.</p>
</div>` });
}

// ---------- write ----------
for (const e of readdirSync(join(ROOT, DIR), { withFileTypes: true })) if (e.isDirectory()) rmSync(join(ROOT, DIR, e.name), { recursive: true });
writeFileSync(join(ROOT, DIR, 'index.html'), hubPage());
for (const x of CITIES) { mkdirSync(join(ROOT, DIR, x.slug), { recursive: true }); writeFileSync(join(ROOT, DIR, x.slug, 'index.html'), cityPage(x)); }
const urls = ['/', `/${DIR}/`, ...CITIES.map(x => x.url)];
writeFileSync(join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => ` <url><loc>${SITE}${u}</loc><lastmod>${D.asOf}</lastmod></url>`).join('\n')}
</urlset>
`);
console.log(`Built ${CITIES.length} city pages, the comparison page and sitemap.xml`);
