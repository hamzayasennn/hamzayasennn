#!/usr/bin/env node
// Cyberpunk HUD profile cards — generates dist/cyber-card.svg and dist/your-year.svg
// from live GitHub data. Run by .github/workflows/cyber-profile.yml.
//   node scripts/generate.mjs           -> live data (needs GH_TOKEN)
//   node scripts/generate.mjs --mock    -> sample data, for previewing the design

import fs from 'node:fs';
import path from 'node:path';

const MOCK = process.argv.includes('--mock');
const LOGIN = process.env.GH_LOGIN || process.env.GITHUB_REPOSITORY_OWNER || 'hamzayasennn';
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
const OUT = process.env.OUT_DIR || 'dist';
const EMBED_FONTS = process.env.EMBED_FONTS !== '0';

const C = {
  bg: '#0a0a06', panel: '#121209', panel2: '#1b1a0b', line: '#37340f', dim: '#8d851c',
  y: '#f9e900', y2: '#fff47a', text: '#ecead2', mute: '#9c9771', red: '#ff3b3b',
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => (n == null ? '—' : n >= 10000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K' : n.toLocaleString('en-US'));
const plural = (n, one, many = one + 'S') => `${fmt(n)} ${n === 1 ? one : many}`;
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const WEEKDAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

// ---------------------------------------------------------------- data
async function gql(query, variables) {
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'cyber-profile-card' },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json();
  if (!r.ok || j.errors) throw new Error('GitHub GraphQL error: ' + JSON.stringify(j.errors || j).slice(0, 600));
  return j.data;
}

const QUERY = `query($login:String!,$from:DateTime!,$to:DateTime!,$qAll:String!,$qMerged:String!,$qMerged12:String!){
  user(login:$login){
    name login createdAt
    followers{ totalCount }
    repositories(ownerAffiliations:OWNER,isFork:false,first:100,orderBy:{field:PUSHED_AT,direction:DESC}){
      totalCount
      nodes{ name stargazerCount languages(first:10,orderBy:{field:SIZE,direction:DESC}){ edges{ size node{ name color } } } }
    }
    pinnedItems(first:1,types:REPOSITORY){ nodes{ ... on Repository{ name stargazerCount } } }
    contributionsCollection(from:$from,to:$to){
      totalCommitContributions restrictedContributionsCount totalPullRequestReviewContributions
      contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount weekday } } }
    }
  }
  all: search(query:$qAll,type:ISSUE,first:1){ issueCount }
  merged: search(query:$qMerged,type:ISSUE,first:1){ issueCount }
  merged12: search(query:$qMerged12,type:ISSUE,first:1){ issueCount }
}`;

async function liveData() {
  if (!TOKEN) throw new Error('GH_TOKEN is not set (use --mock to preview without one).');
  const now = new Date();
  const from = new Date(now.getTime() - 364 * 864e5);
  const since = from.toISOString().slice(0, 10);
  const d = await gql(QUERY, {
    login: LOGIN, from: from.toISOString(), to: now.toISOString(),
    qAll: `author:${LOGIN} is:pr`,
    qMerged: `author:${LOGIN} is:pr is:merged`,
    qMerged12: `author:${LOGIN} is:pr is:merged merged:>=${since}`,
  });
  if (!d.user) throw new Error(`GitHub user "${LOGIN}" not found.`);
  const u = d.user;
  const cc = u.contributionsCollection;
  return {
    login: u.login, name: u.name || u.login, since: new Date(u.createdAt).getUTCFullYear(),
    followers: u.followers.totalCount, repos: u.repositories.totalCount,
    repoNodes: u.repositories.nodes,
    pinned: u.pinnedItems.nodes[0] || null,
    // commits in visible repos + private contributions (shown when "private contributions" is on)
    commits12: cc.totalCommitContributions + cc.restrictedContributionsCount,
    reviews: cc.totalPullRequestReviewContributions,
    days: cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays),
    prsAll: d.all.issueCount, prsMerged: d.merged.issueCount, prsMerged12: d.merged12.issueCount,
  };
}

function mockData() {
  const days = [];
  const now = new Date();
  for (let i = 364; i >= 0; i--) {
    const dt = new Date(now.getTime() - i * 864e5);
    const wd = dt.getUTCDay();
    const wave = Math.sin(i / 23) + Math.cos(i / 7);
    let c = Math.max(0, Math.round((wave + 1.2) * 2.4 + (wd === 0 || wd === 6 ? -2 : 1) + ((i * 37) % 5) - 1));
    if (i % 41 === 3) c = 0;
    if (i < 40) c = Math.max(1, c);
    days.push({ date: dt.toISOString().slice(0, 10), contributionCount: c, weekday: wd });
  }
  const L = (name, color, size) => ({ size, node: { name, color } });
  return {
    login: LOGIN, name: 'Hamza Yaseen', since: 2023, followers: 0, repos: 13,
    repoNodes: [
      { name: 'xey-backend', stargazerCount: 1, languages: { edges: [L('TypeScript', '#3178c6', 520000), L('JavaScript', '#f1e05a', 120000)] } },
      { name: 'xey-mobile', stargazerCount: 0, languages: { edges: [L('TypeScript', '#3178c6', 410000), L('Kotlin', '#A97BFF', 9000)] } },
      { name: 'ml-lab', stargazerCount: 2, languages: { edges: [L('Python', '#3572A5', 380000), L('Jupyter Notebook', '#DA5B0B', 90000)] } },
      { name: 'site', stargazerCount: 0, languages: { edges: [L('HTML', '#e34c26', 40000), L('CSS', '#663399', 30000), L('Shell', '#89e051', 4000)] } },
    ],
    pinned: { name: 'XEY.AI', stargazerCount: 3 },
    commits12: days.reduce((s, d) => s + d.contributionCount, 0) - 120,
    reviews: 7, days, prsAll: 14, prsMerged: 11, prsMerged12: 9,
  };
}

function buildModel(raw) {
  const days = [...raw.days].sort((a, b) => a.date.localeCompare(b.date));

  const langMap = new Map();
  for (const r of raw.repoNodes) for (const e of r.languages.edges) {
    const k = e.node.name;
    const v = langMap.get(k) || { name: k, color: e.node.color || '#8b8b8b', size: 0 };
    v.size += e.size; langMap.set(k, v);
  }
  const langTotal = [...langMap.values()].reduce((s, l) => s + l.size, 0);
  const languages = [...langMap.values()].sort((a, b) => b.size - a.size).slice(0, 8)
    .map((l) => ({ ...l, pct: langTotal ? (l.size / langTotal) * 100 : 0 }));

  let longest = 0, run = 0;
  for (const d of days) { if (d.contributionCount > 0) { run++; longest = Math.max(longest, run); } else run = 0; }
  let i = days.length - 1;
  if (i >= 0 && days[i].contributionCount === 0) i--; // today may simply not have started yet
  let current = 0;
  while (i >= 0 && days[i].contributionCount > 0) { current++; i--; }

  const weeks12 = [];
  for (let w = 11; w >= 0; w--) {
    const slice = days.slice(Math.max(0, days.length - (w + 1) * 7), days.length - w * 7);
    weeks12.push(slice.reduce((s, d) => s + d.contributionCount, 0));
  }

  const year = new Date().getUTCFullYear();
  const yDays = days.filter((d) => d.date.startsWith(String(year)));
  const months = Array(12).fill(0);
  const weekdayTotals = Array(7).fill(0);
  let best = null;
  for (const d of yDays) {
    months[Number(d.date.slice(5, 7)) - 1] += d.contributionCount;
    weekdayTotals[d.weekday] += d.contributionCount;
    if (!best || d.contributionCount > best.contributionCount) best = d;
  }
  const yearTotal = yDays.reduce((s, d) => s + d.contributionCount, 0);
  let yRun = 0, yLongest = 0;
  for (const d of yDays) { if (d.contributionCount > 0) { yRun++; yLongest = Math.max(yLongest, yRun); } else yRun = 0; }

  const stars = raw.repoNodes.reduce((s, r) => s + r.stargazerCount, 0);
  return {
    ...raw, languages, stars, current, longest, weeks12, last14: days.slice(-14).map((d) => d.contributionCount),
    mergeRate: raw.prsAll ? Math.round((raw.prsMerged / raw.prsAll) * 100) : null,
    year, months, yearTotal, activeDays: yDays.filter((d) => d.contributionCount > 0).length, yearDays: yDays.length,
    bestDay: best && best.contributionCount > 0 ? best : null,
    topWeekday: weekdayTotals.some((v) => v) ? WEEKDAYS[weekdayTotals.indexOf(Math.max(...weekdayTotals))] : '—',
    topMonth: months.some((v) => v) ? MONTHS[months.indexOf(Math.max(...months))] : '—',
    yearLongest: yLongest,
    sync: new Date().toISOString().slice(0, 10),
  };
}

// ---------------------------------------------------------------- fonts
const CHARSET = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + '·»—';
async function fontFace(alias, family, weight) {
  const url = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}${weight ? ':wght@' + weight : ''}&text=${encodeURIComponent(CHARSET)}`;
  const css = await (await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36' } })).text();
  const m = css.match(/url\((https:[^)]+)\)\s*format\(['"]?(\w+)['"]?\)/);
  if (!m) throw new Error('no font url for ' + family);
  const buf = Buffer.from(await (await fetch(m[1])).arrayBuffer());
  return `@font-face{font-family:'${alias}';src:url(data:font/${m[2]};base64,${buf.toString('base64')}) format('${m[2]}');}`;
}
async function loadFonts() {
  if (!EMBED_FONTS) return '';
  const specs = [['CPBrush', 'Permanent Marker'], ['CPHud', 'Orbitron', '700'], ['CPMono', 'Share Tech Mono']];
  const out = [];
  for (const [a, f, w] of specs) {
    try { out.push(await fontFace(a, f, w)); } catch (e) { console.warn(`font ${f} skipped: ${e.message}`); }
  }
  return out.join('');
}

const STYLE = (fonts) => `<style>${fonts}
.b{font-family:'CPBrush','Permanent Marker',Impact,'Arial Black',sans-serif}
.h{font-family:'CPHud','Orbitron','Rajdhani','Segoe UI',Arial,sans-serif;font-weight:700}
.m{font-family:'CPMono','Share Tech Mono',Consolas,'Courier New',monospace}
.spin{animation:spin 18s linear infinite;transform-origin:var(--o)}
.spinr{animation:spin 30s linear infinite reverse;transform-origin:var(--o)}
.blink{animation:blink 1.2s steps(1) infinite}
.flick{animation:flick 5s infinite}
.scan{animation:scan 3.5s linear infinite}
.grow{animation:grow 1.2s ease-out both;transform-box:fill-box;transform-origin:bottom}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes blink{50%{opacity:0}}
@keyframes flick{0%,18%,22%,60%,64%,100%{opacity:1}20%,62%{opacity:.45}}
@keyframes scan{from{transform:translateY(-70px)}to{transform:translateY(70px)}}
@keyframes grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}
</style>`;

const DEFS = `
<filter id="glow" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="glow2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
<pattern id="scanlines" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="1" fill="#000" opacity=".35"/></pattern>
<pattern id="dots" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".8" fill="${C.line}"/></pattern>
<pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="6" fill="${C.y}" opacity=".9"/></pattern>`;

// box with a cut top-right corner
const box = (x, y, w, h, { stroke = C.line, fill = C.panel, cut = 10, sw = 1 } = {}) =>
  `<path d="M${x} ${y}H${x + w - cut}L${x + w} ${y + cut}V${y + h}H${x}Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;

// ---------------------------------------------------------------- main card
function art(cx, cy) {
  // original "android ronin" bust — simple geometric shapes
  return `
  <g>
    <circle cx="${cx}" cy="${cy}" r="88" fill="url(#dots)"/>
    <circle cx="${cx}" cy="${cy - 10}" r="54" fill="${C.y}" opacity=".07" filter="url(#glow2)"/>
    <path d="M${cx - 78} ${cy + 92} Q${cx - 60} ${cy + 40} ${cx} ${cy + 34} Q${cx + 60} ${cy + 40} ${cx + 78} ${cy + 92}Z" fill="#17160b" stroke="${C.dim}" stroke-width="1.5"/>
    <path d="M${cx - 44} ${cy + 52} L${cx - 20} ${cy + 92} M${cx + 44} ${cy + 52} L${cx + 20} ${cy + 92}" stroke="${C.y}" stroke-width="2" opacity=".55"/>
    <rect x="${cx - 12}" y="${cy + 20}" width="24" height="20" fill="#121109" stroke="${C.line}"/>
    <path d="M${cx - 3} ${cy - 56} Q${cx - 34} ${cy - 66} ${cx - 76} ${cy - 104} Q${cx - 44} ${cy - 80} ${cx - 10} ${cy - 50}Z" fill="${C.y}" opacity=".95"/>
    <path d="M${cx + 3} ${cy - 56} Q${cx + 34} ${cy - 66} ${cx + 76} ${cy - 104} Q${cx + 44} ${cy - 80} ${cx + 10} ${cy - 50}Z" fill="${C.y}" opacity=".95"/>
    <path d="M${cx} ${cy - 66} L${cx + 7} ${cy - 56} L${cx} ${cy - 48} L${cx - 7} ${cy - 56}Z" fill="${C.y}" filter="url(#glow)"/>
    <path d="M${cx - 38} ${cy - 4} Q${cx - 40} ${cy - 58} ${cx} ${cy - 62} Q${cx + 40} ${cy - 58} ${cx + 38} ${cy - 4} Q${cx + 36} ${cy + 22} ${cx} ${cy + 28} Q${cx - 36} ${cy + 22} ${cx - 38} ${cy - 4}Z" fill="#15140a" stroke="${C.y}" stroke-width="1.6" stroke-opacity=".75"/>
    <path d="M${cx - 30} ${cy - 22} H${cx + 30} L${cx + 24} ${cy - 6} H${cx - 24}Z" fill="${C.y}" filter="url(#glow)" class="flick"/>
    <path d="M${cx - 22} ${cy + 6} H${cx + 22} M${cx - 16} ${cy + 13} H${cx + 16}" stroke="${C.dim}" stroke-width="1.4"/>
    <rect x="${cx - 1}" y="${cy - 60}" width="2" height="14" fill="${C.y}"/>
  </g>`;
}

function cardSvg(m, fonts) {
  const W = 900, H = 560;
  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(m.name)} — GitHub stats">`);
  parts.push(`<defs>${DEFS}<clipPath id="artclip"><circle cx="738" cy="228" r="86"/></clipPath></defs>${STYLE(fonts)}`);
  parts.push(`<rect width="${W}" height="${H}" fill="${C.bg}"/><rect width="${W}" height="${H}" fill="url(#dots)" opacity=".5"/>`);
  // outer frame
  parts.push(`<path d="M8 20L20 8H880L892 20V528L868 552H8Z" fill="none" stroke="${C.dim}" stroke-width="1.5"/>`);
  parts.push(`<path d="M20 8H140M892 400V528" stroke="${C.y}" stroke-width="3"/>`);

  // header
  parts.push(`<path d="M24 24H876V82L862 96H24Z" fill="${C.panel}" stroke="${C.y}" stroke-opacity=".55"/>`);
  parts.push(`<rect x="24" y="24" width="6" height="72" fill="url(#hatch)"/>`);
  parts.push(`<text x="46" y="77" class="b" font-size="42" fill="${C.y}" filter="url(#glow)">${esc(m.name)}</text>`);
  const chips = [plural(m.followers, 'FOLLOWER'), plural(m.repos, 'REPO'), `SINCE ${m.since}`].reverse();
  let cx = 862;
  for (const t of chips) {
    const w = t.length * 7.4 + 20;
    cx -= w;
    parts.push(`<rect x="${cx}" y="44" width="${w}" height="24" fill="none" stroke="${C.y}" stroke-opacity=".8"/>`);
    parts.push(`<text x="${cx + w / 2}" y="60.5" text-anchor="middle" class="m" font-size="12" fill="${C.y}" letter-spacing="1">${esc(t)}</text>`);
    cx -= 8;
  }
  parts.push(`<rect x="24" y="96" width="190" height="4" fill="${C.y}"/><rect x="222" y="96" width="36" height="4" fill="${C.y}" opacity=".5"/>`);
  parts.push(`<text x="46" y="121" class="m" font-size="11" fill="${C.mute}" letter-spacing="2">@${esc(m.login.toUpperCase())} · GITHUB</text>`);
  parts.push(`<circle cx="868" cy="116" r="3.5" fill="${C.red}" class="blink"/><text x="858" y="120" text-anchor="end" class="m" font-size="10" fill="${C.mute}" letter-spacing="2">LIVE FEED</text>`);

  // languages
  parts.push(`<text x="26" y="148" class="h" font-size="9.5" fill="${C.mute}" letter-spacing="2.5">LANGUAGES</text>`);
  const langs = m.languages.length ? m.languages : [{ name: 'NO PUBLIC CODE YET', color: C.line, pct: 0 }];
  langs.forEach((l, i) => {
    const y0 = 158 + i * 40, first = i === 0;
    parts.push(box(24, y0, 220, 32, { stroke: first ? C.y : C.line, fill: first ? C.panel2 : C.panel, cut: 8 }));
    if (first) parts.push(`<rect x="24" y="${y0}" width="4" height="32" fill="${C.y}"/>`);
    parts.push(`<rect x="38" y="${y0 + 9}" width="10" height="10" fill="${l.color}"/>`);
    parts.push(`<text x="56" y="${y0 + 18}" class="h" font-size="10.5" fill="${first ? C.y : C.text}" letter-spacing="1.5">${esc(l.name.toUpperCase().slice(0, 16))}</text>`);
    const pct = l.pct === 0 ? '' : l.pct < 1 ? '<1%' : Math.round(l.pct) + '%';
    parts.push(`<text x="234" y="${y0 + 18}" text-anchor="end" class="m" font-size="11" fill="${C.mute}">${esc(pct)}</text>`);
    parts.push(`<rect x="56" y="${y0 + 24}" width="174" height="2" fill="${C.line}"/>`);
    parts.push(`<rect x="56" y="${y0 + 24}" width="${Math.max(1.5, (174 * l.pct) / 100).toFixed(1)}" height="2" fill="${first ? C.y : C.dim}"/>`);
  });

  // stat boxes
  const stat = (y, label, value, opts = {}) => {
    parts.push(box(262, y, 244, 76, { stroke: opts.hl ? C.y : C.line }));
    parts.push(`<text x="278" y="${y + 22}" class="h" font-size="9.5" fill="${C.mute}" letter-spacing="2.2">${esc(label)}</text>`);
    parts.push(`<text x="278" y="${y + 62}" class="m" font-size="36" fill="${opts.hl ? C.y : C.text}"${opts.hl ? ' filter="url(#glow)"' : ''}>${esc(value)}</text>`);
    if (opts.side) parts.push(`<text x="494" y="${y + 60}" text-anchor="end" class="m" font-size="10.5" fill="${C.mute}" letter-spacing="1">${esc(opts.side)}</text>`);
  };
  stat(134, 'STARS EARNED', fmt(m.stars), { hl: true });
  stat(218, 'COMMITS · LAST 12 MONTHS', fmt(m.commits12));
  stat(302, 'PULL REQUESTS MERGED', fmt(m.prsMerged12), { side: `${fmt(m.prsMerged)} ALL TIME` });
  stat(386, 'MERGE RATE', m.mergeRate == null ? '—' : m.mergeRate + '%');
  parts.push(box(262, 472, 244, 32, { cut: 8 }));
  parts.push(`<text x="278" y="492" class="h" font-size="9.5" fill="${C.mute}" letter-spacing="2.2">PR REVIEWS</text>`);
  parts.push(`<text x="494" y="493" text-anchor="end" class="m" font-size="14" fill="${C.y}">${fmt(m.reviews)}</text>`);

  // merge-rate gauge
  const gx = 555, gy = 428, gr = 28, circ = 2 * Math.PI * gr, rate = (m.mergeRate || 0) / 100;
  parts.push(`<circle cx="${gx}" cy="${gy}" r="${gr + 9}" fill="${C.bg}" stroke="${C.line}"/>`);
  parts.push(`<circle cx="${gx}" cy="${gy}" r="${gr}" fill="none" stroke="${C.line}" stroke-width="6"/>`);
  parts.push(`<circle cx="${gx}" cy="${gy}" r="${gr}" fill="none" stroke="${C.y}" stroke-width="6" stroke-dasharray="${(circ * rate).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 ${gx} ${gy})" filter="url(#glow)"/>`);
  parts.push(`<text x="${gx}" y="${gy + 4}" text-anchor="middle" class="m" font-size="12" fill="${C.text}">${m.prsAll ? `${m.prsMerged}/${m.prsAll}` : '—'}</text>`);
  parts.push(`<path d="M506 424H517" stroke="${C.line}"/>`);

  // emblem
  const ex = 738, ey = 228;
  parts.push(`<circle cx="${ex}" cy="${ey}" r="112" fill="none" stroke="${C.line}"/>`);
  parts.push(`<g class="spin" style="--o:${ex}px ${ey}px"><circle cx="${ex}" cy="${ey}" r="104" fill="none" stroke="${C.y}" stroke-width="2" stroke-dasharray="64 14 8 14" opacity=".85"/></g>`);
  parts.push(`<g class="spinr" style="--o:${ex}px ${ey}px"><circle cx="${ex}" cy="${ey}" r="95" fill="none" stroke="${C.dim}" stroke-width="1" stroke-dasharray="2 6"/></g>`);
  parts.push(`<circle cx="${ex}" cy="${ey}" r="88" fill="${C.panel}" stroke="${C.y}" stroke-width="1.2" stroke-opacity=".6"/>`);
  parts.push(`<g clip-path="url(#artclip)">${art(ex, ey + 6)}<rect class="scan" x="${ex - 90}" y="${ey - 2}" width="180" height="3" fill="${C.y}" opacity=".25"/></g>`);
  for (const a of [0, 90, 180, 270]) {
    const r1 = 112, r2 = 122, t = (a * Math.PI) / 180;
    parts.push(`<path d="M${(ex + r1 * Math.cos(t)).toFixed(1)} ${(ey + r1 * Math.sin(t)).toFixed(1)}L${(ex + r2 * Math.cos(t)).toFixed(1)} ${(ey + r2 * Math.sin(t)).toFixed(1)}" stroke="${C.y}" stroke-width="2"/>`);
  }
  parts.push(`<text x="600" y="337" class="m" font-size="9" fill="${C.dim}" letter-spacing="1.5">ID:${esc(m.login.slice(0, 12).toUpperCase())}</text>`);
  parts.push(`<text x="876" y="337" text-anchor="end" class="m" font-size="9" fill="${C.dim}" letter-spacing="1.5">NETRUNNER // LVL ${Math.min(99, Math.max(1, Math.round(m.commits12 / 10)))}</text>`);

  // streak
  parts.push(box(600, 344, 276, 86, { stroke: C.y, fill: C.panel }));
  parts.push(`<text x="616" y="366" class="h" font-size="9.5" fill="${C.mute}" letter-spacing="2.2">CURRENT STREAK</text>`);
  parts.push(`<text x="616" y="408" class="m" font-size="38" fill="${C.y}" filter="url(#glow)">${m.current}</text>`);
  parts.push(`<text x="${616 + String(m.current).length * 20 + 8}" y="406" class="h" font-size="11" fill="${C.text}" letter-spacing="2">${m.current === 1 ? 'DAY' : 'DAYS'}</text>`);
  parts.push(`<text x="616" y="423" class="m" font-size="9.5" fill="${C.mute}" letter-spacing="1.2">LONGEST ${plural(m.longest, 'DAY')}</text>`);
  const maxL = Math.max(1, ...m.last14);
  m.last14.forEach((v, i) => {
    const h = Math.max(2, (v / maxL) * 44), x = 752 + i * 8;
    parts.push(`<rect class="grow" style="animation-delay:${(i * 0.05).toFixed(2)}s" x="${x}" y="${418 - h}" width="5" height="${h.toFixed(1)}" fill="${v ? C.y : C.line}" opacity="${v ? 0.45 + 0.55 * (v / maxL) : 1}"/>`);
  });

  // pinned
  parts.push(box(600, 440, 276, 64, { cut: 8 }));
  parts.push(`<text x="616" y="460" class="h" font-size="9.5" fill="${C.mute}" letter-spacing="2.2">PINNED PROJECT</text>`);
  parts.push(`<text x="616" y="490" class="h" font-size="15" fill="${C.text}" letter-spacing="1">${esc(m.pinned ? m.pinned.name : 'CLASSIFIED')}</text>`);
  parts.push(`<text x="864" y="490" text-anchor="end" class="m" font-size="10.5" fill="${C.mute}" letter-spacing="1">${m.pinned ? plural(m.pinned.stargazerCount, 'STAR') : '—'}</text>`);

  // activity strip
  const maxW = Math.max(1, ...m.weeks12);
  m.weeks12.forEach((v, i) => {
    parts.push(`<rect x="${26 + i * 19}" y="518" width="15" height="10" fill="${v ? C.y : C.line}" opacity="${v ? (0.25 + 0.75 * (v / maxW)).toFixed(2) : 1}"/>`);
  });
  parts.push(`<text x="262" y="527" class="h" font-size="9" fill="${C.mute}" letter-spacing="2.2">ACTIVITY · 12 WEEKS</text>`);
  parts.push(`<path d="M420 523H560" stroke="${C.line}" stroke-dasharray="3 4"/>`);
  parts.push(`<text x="876" y="527" text-anchor="end" class="m" font-size="10" fill="${C.mute}" letter-spacing="1.5">SYNC ${m.sync}</text>`);

  parts.push(`<rect width="${W}" height="${H}" fill="url(#scanlines)" opacity=".5"/>`);
  parts.push(`</svg>`);
  return parts.join('\n');
}

// ---------------------------------------------------------------- your year
function yearSvg(m, fonts) {
  const W = 900, H = 320;
  const p = [];
  p.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Your year on GitHub">`);
  p.push(`<defs>${DEFS}</defs>${STYLE(fonts)}`);
  p.push(`<rect width="${W}" height="${H}" fill="${C.bg}"/><rect width="${W}" height="${H}" fill="url(#dots)" opacity=".5"/>`);
  p.push(`<path d="M8 8H868L892 32V312H32L8 288Z" fill="none" stroke="${C.dim}" stroke-width="1.5"/>`);
  p.push(`<path d="M28 34L40 44L28 54M42 34L54 44L42 54" fill="none" stroke="${C.y}" stroke-width="3"/>`);
  p.push(`<text x="68" y="54" class="h" font-size="22" fill="${C.y}" letter-spacing="4" filter="url(#glow)">YOUR YEAR</text>`);
  p.push(`<text x="870" y="54" text-anchor="end" class="m" font-size="22" fill="${C.dim}" letter-spacing="2">${m.year}</text>`);
  p.push(`<path d="M28 68H520" stroke="${C.y}" stroke-width="2"/><path d="M528 68H870" stroke="${C.line}" stroke-width="2"/>`);

  p.push(`<text x="30" y="102" class="h" font-size="9.5" fill="${C.mute}" letter-spacing="2.2">CONTRIBUTIONS</text>`);
  p.push(`<text x="28" y="158" class="m" font-size="58" fill="${C.y}" filter="url(#glow)">${fmt(m.yearTotal)}</text>`);
  p.push(`<text x="30" y="186" class="m" font-size="11" fill="${C.text}" letter-spacing="1">ACTIVE DAYS  ${m.activeDays} / ${m.yearDays}</text>`);
  p.push(`<text x="30" y="206" class="m" font-size="11" fill="${C.text}" letter-spacing="1">LONGEST RUN  ${plural(m.yearLongest, 'DAY')}</text>`);
  p.push(`<rect x="30" y="218" width="200" height="4" fill="${C.line}"/><rect x="30" y="218" width="${m.yearDays ? (200 * m.activeDays / m.yearDays).toFixed(1) : 0}" height="4" fill="${C.y}"/>`);

  const maxM = Math.max(1, ...m.months), topIdx = m.months.indexOf(Math.max(...m.months));
  const nowM = new Date().getUTCMonth();
  m.months.forEach((v, i) => {
    const x = 300 + i * 48, h = v ? Math.max(3, (v / maxM) * 130) : 2, base = 232, top = i === topIdx && v > 0;
    const future = i > nowM;
    p.push(`<rect x="${x}" y="${base - 130}" width="34" height="130" fill="${C.panel}" stroke="${C.line}" stroke-width=".8"/>`);
    if (!future) p.push(`<rect class="grow" style="animation-delay:${(i * 0.06).toFixed(2)}s" x="${x}" y="${(base - h).toFixed(1)}" width="34" height="${h.toFixed(1)}" fill="${top ? C.y : C.dim}" ${top ? 'filter="url(#glow)"' : 'opacity=".85"'}/>`);
    p.push(`<text x="${x + 17}" y="${(base - h - 6).toFixed(1)}" text-anchor="middle" class="m" font-size="10" fill="${top ? C.y : C.mute}">${future ? '' : v}</text>`);
    p.push(`<text x="${x + 17}" y="${base + 16}" text-anchor="middle" class="h" font-size="8.5" fill="${top ? C.y : C.mute}" letter-spacing="1">${MONTHS[i]}</text>`);
  });

  const chips = [
    ['BEST DAY', m.bestDay ? `${MONTHS[Number(m.bestDay.date.slice(5, 7)) - 1]} ${m.bestDay.date.slice(8)} · ${m.bestDay.contributionCount}` : '—'],
    ['MOST ACTIVE', m.topWeekday],
    ['PEAK MONTH', m.topMonth],
    ['CURRENT STREAK', plural(m.current, 'DAY')],
  ];
  chips.forEach(([k, v], i) => {
    const x = 28 + i * 212;
    p.push(box(x, 262, 200, 36, { cut: 8, stroke: i === 0 ? C.y : C.line }));
    p.push(`<text x="${x + 12}" y="284" class="h" font-size="8.5" fill="${C.mute}" letter-spacing="1.8">${k}</text>`);
    p.push(`<text x="${x + 188}" y="285" text-anchor="end" class="m" font-size="12.5" fill="${i === 0 ? C.y : C.text}">${esc(v)}</text>`);
  });
  p.push(`<rect width="${W}" height="${H}" fill="url(#scanlines)" opacity=".5"/>`);
  p.push(`</svg>`);
  return p.join('\n');
}

// ---------------------------------------------------------------- run
const raw = MOCK ? mockData() : await liveData();
const model = buildModel(raw);
const fonts = await loadFonts();
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'cyber-card.svg'), cardSvg(model, fonts));
fs.writeFileSync(path.join(OUT, 'your-year.svg'), yearSvg(model, fonts));
console.log(`OK ${model.login}: repos=${model.repos} stars=${model.stars} commits12=${model.commits12} prs=${model.prsMerged}/${model.prsAll} streak=${model.current}/${model.longest} year=${model.yearTotal} fonts=${fonts ? 'embedded' : 'system'}`);
