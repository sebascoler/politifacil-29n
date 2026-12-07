'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT_DIR = path.join(__dirname, '..');
const REPORTS_DIR = path.join(ROOT_DIR, 'reports');
const HISTORY_PATH = path.join(REPORTS_DIR, 'seo-geo-history.json');
const EMAIL_MD_PATH = path.join(REPORTS_DIR, 'latest-email-summary.md');
const EMAIL_HTML_PATH = path.join(REPORTS_DIR, 'latest-email-summary.html');
const DASHBOARD_SCRIPT = path.join(__dirname, 'update-seo-dashboard.js');

const AI_DOMAINS = [
  'chatgpt.com',
  'chat.openai.com',
  'perplexity.ai',
  'gemini.google.com',
  'claude.ai',
  'copilot.microsoft.com',
  'grok.com',
  'deepseek.com',
  'you.com',
  'phind.com',
  'meta.ai',
];

const GA4_COUNTRY_LABELS = {
  Spain: 'España',
  'United States': 'Estados Unidos',
  Mexico: 'México',
  Brazil: 'Brasil',
  Peru: 'Perú',
  France: 'Francia',
  'United Kingdom': 'Reino Unido',
  Germany: 'Alemania',
  Italy: 'Italia',
  Canada: 'Canadá',
  Belgium: 'Bélgica',
  Switzerland: 'Suiza',
  Netherlands: 'Países Bajos',
  Ireland: 'Irlanda',
  Poland: 'Polonia',
  Dominican: 'Rep. Dominicana',
  'Dominican Republic': 'Rep. Dominicana',
  '(not set)': '(sin determinar)',
};

const GSC_COUNTRY_LABELS = {
  esp: 'España',
  arg: 'Argentina',
  usa: 'Estados Unidos',
  mex: 'México',
  col: 'Colombia',
  chl: 'Chile',
  bra: 'Brasil',
  per: 'Perú',
  ury: 'Uruguay',
  gtm: 'Guatemala',
  ecu: 'Ecuador',
  ven: 'Venezuela',
  bol: 'Bolivia',
  pry: 'Paraguay',
  cri: 'Costa Rica',
  dom: 'Rep. Dominicana',
  slv: 'El Salvador',
  fra: 'Francia',
  gbr: 'Reino Unido',
  deu: 'Alemania',
  ita: 'Italia',
  prt: 'Portugal',
  and: 'Andorra',
  bel: 'Bélgica',
  hnd: 'Honduras',
  nic: 'Nicaragua',
  aus: 'Australia',
  aut: 'Austria',
  can: 'Canadá',
  are: 'Emiratos Árabes',
};

const SEO_TARGET_KEYWORDS = [
  { keyword: 'elecciones argentina 2027', geo: 'ar', targetPage: '/ar', angle: 'Guía y comparador electoral Argentina 2027' },
  { keyword: 'comparador partidos argentina', geo: 'ar', targetPage: '/ar/comparador', angle: 'Comparador a ciegas de fuerzas argentinas' },
  { keyword: 'test politico argentina', geo: 'ar', targetPage: '/ar/test-afinidad', angle: 'Test de afinidad política 10 escenarios' },
  { keyword: 'test afinidad politica argentina', geo: 'ar', targetPage: '/ar/test-afinidad', angle: 'Test sin siglas Argentina' },
  { keyword: 'candidatos presidenciales argentina 2027', geo: 'ar', targetPage: '/ar', angle: 'Fuerzas y referentes rumbo a 2027' },
  { keyword: 'propuestas la libertad avanza', geo: 'ar', targetPage: '/ar/partidos/lla', angle: 'Plataforma y citas literales LLA' },
  { keyword: 'propuestas peronismo fuerza patria', geo: 'ar', targetPage: '/ar/partidos/fuerza-patria', angle: 'Plataforma Fuerza Patria' },
  { keyword: 'como funcionan las elecciones en argentina', geo: 'ar', targetPage: '/articulos/como-funcionan-elecciones-argentina-2027-guia-completa', angle: 'Guía práctica paso a paso' },
  { keyword: 'diferencia milei pro', geo: 'ar', targetPage: '/ar/comparar/pro-vs-lla', angle: 'Comparativa directa PRO vs LLA' },
  { keyword: 'calendario electoral latinoamerica 2027', geo: 'global', targetPage: '/calendario', angle: 'Calendario electoral 2026–2028' },
  { keyword: 'comparador electoral espana', geo: 'es', targetPage: '/es/comparador', angle: 'Comparador neutral a ciegas España' },
  { keyword: 'test afinidad politica espana', geo: 'es', targetPage: '/es/test-afinidad', angle: 'Test de afinidad política España' },
  { keyword: 'resultados elecciones 29n espana', geo: 'es', targetPage: '/articulos/resultados-elecciones-29n-2026-espana-escanos-investidura', angle: 'Resultados, escaños e investidura' },
  { keyword: 'pacto investidura pp vox', geo: 'es', targetPage: '/articulos/que-prometieron-pp-y-vox-29n-coincidencias-y-diferencias-investidura', angle: 'Coincidencias y diferencias PP vs Vox' },
  { keyword: 'diferencias pp y vox', geo: 'es', targetPage: '/es/comparar/pp-vs-vox', angle: 'Duelo programático PP vs Vox' },
  { keyword: 'diferencias psoe y pp', geo: 'es', targetPage: '/es/comparar/psoe-vs-pp', angle: 'Duelo programático PSOE vs PP' },
];

function normalizeSearchText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyGscPageGeo(pagePath) {
  const norm = normalizeSearchText(pagePath);
  if (/^\/ar(\/|$)/.test(norm) || norm.includes('argentina')) return 'ar';
  if (
    /^\/es(\/|$)/.test(norm) ||
    /^\/(comparador|entrevistas|test-afinidad|territorios|partidos|propuestas|comparar)(\/|$)/.test(norm) ||
    norm.includes('29n') ||
    norm.includes('espana') ||
    norm.includes('pp-y-vox')
  ) {
    return 'es';
  }
  return 'global';
}

function classifyQueryGeo(query, primaryPage = '') {
  const normQ = normalizeSearchText(query);
  const pageGeo = primaryPage ? classifyGscPageGeo(primaryPage) : 'global';
  if (pageGeo === 'ar') return 'ar';
  if (/(argentina|milei|libertad avanza|fuerza patria|peronismo|kirchner|paso 2027|\bcne\b)/.test(normQ)) {
    return 'ar';
  }
  if (pageGeo === 'es') return 'es';
  if (/(espana|29n|\bpp\b|\bvox\b|\bpsoe\b|\bsalf\b|podemos|frente amplio|alvise|feijoo|sanchez|abascal|pnv|bildu|junts|\berc\b|\bbng\b)/.test(normQ)) {
    return 'es';
  }
  return 'global';
}

function geoBadgeLabel(geo) {
  if (geo === 'ar') return 'AR (/ar)';
  if (geo === 'es') return 'ES (/es)';
  return 'Global';
}

function buildGscQueryInsights(rawQueryRows, queryPrimaryPageMap, rawPageRows) {
  const allQueries = (rawQueryRows || []).map((r) => {
    const query = r.keys && r.keys[0] ? r.keys[0] : '';
    const clicks = Math.round(r.clicks || 0);
    const impressions = Math.round(r.impressions || 0);
    const ctrPct = Number(((r.ctr || 0) * 100).toFixed(2));
    const position = r.position != null ? Number(r.position.toFixed(1)) : null;
    const page = (queryPrimaryPageMap && queryPrimaryPageMap.get(query)) || '';
    const geo = classifyQueryGeo(query, page);
    return { query, clicks, impressions, ctrPct, position, page, geo };
  });

  const clickedQueries = allQueries
    .filter((q) => q.clicks > 0)
    .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions || (a.position || 999) - (b.position || 999))
    .slice(0, 25);

  const topImpressionQueries = allQueries
    .slice()
    .sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks || (a.position || 999) - (b.position || 999))
    .slice(0, 25);

  const clickedSet = new Set(clickedQueries.map((q) => q.query));
  const topQueries = [
    ...clickedQueries,
    ...topImpressionQueries.filter((q) => !clickedSet.has(q.query)),
  ].slice(0, 20);

  const oppMap = new Map();
  const addOpp = (q, opportunityType, priorityRank, action) => {
    const prev = oppMap.get(q.query);
    if (!prev || priorityRank < prev.priorityRank) {
      oppMap.set(q.query, {
        query: q.query,
        geo: q.geo,
        clicks: q.clicks,
        impressions: q.impressions,
        ctrPct: q.ctrPct,
        position: q.position,
        page: q.page || (q.geo === 'ar' ? '/ar' : '/es'),
        opportunityType,
        priorityRank,
        action,
      });
    }
  };

  allQueries.forEach((q) => {
    const target = q.page || (q.geo === 'ar' ? '/ar' : '/es');
    if (q.geo === 'ar' && q.position != null && q.position > 3 && q.position <= 25 && q.impressions >= 1) {
      addOpp(
        q,
        'Impulsar Argentina (/ar)',
        1,
        `Reforzar H1/meta y enlaces internos hacia ${target} para subir de pos. ${q.position} al Top 3.`
      );
    } else if (q.position != null && q.position >= 3.5 && q.position <= 10.5 && q.impressions >= 5 && (q.clicks === 0 || q.ctrPct < 5)) {
      addOpp(
        q,
        'Subir a Top 3 (CTR/título)',
        2,
        `Ya estás en 1.ª página (pos. ${q.position}, ${q.impressions} imp.): mejorar title/description de ${target} para captar clics.`
      );
    } else if (q.position != null && q.position > 10.5 && q.position <= 25 && q.impressions >= 3) {
      addOpp(
        q,
        'Saltar a página 1',
        3,
        `En puerta de 1.ª página (pos. ${q.position}): añadir sección FAQ/subtítulo y enlaces internos hacia ${target}.`
      );
    }
  });

  const seoOpportunities = Array.from(oppMap.values())
    .sort((a, b) => {
      if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
      if (b.impressions !== a.impressions) return b.impressions - a.impressions;
      return (a.position || 999) - (b.position || 999);
    })
    .slice(0, 20)
    .map(({ priorityRank, ...rest }) => rest);

  const normalizedQueriesWithImp = allQueries
    .filter((q) => q.impressions > 0)
    .map((q) => normalizeSearchText(q.query));

  const missingTargetKeywords = SEO_TARGET_KEYWORDS.filter((item) => {
    const tokens = normalizeSearchText(item.keyword)
      .split(' ')
      .filter((t) => t.length >= 2 && !['de', 'en', 'la', 'el', 'y'].includes(t));
    return !normalizedQueriesWithImp.some((qNorm) => tokens.every((tok) => qNorm.includes(tok)));
  })
    .slice(0, 12)
    .map((item) => ({
      keyword: item.keyword,
      geo: item.geo,
      targetPage: item.targetPage,
      angle: item.angle,
    }));

  const geoBuckets = {
    ar: { clicks: 0, impressions: 0, weightedPosSum: 0, pagesCount: 0 },
    es: { clicks: 0, impressions: 0, weightedPosSum: 0, pagesCount: 0 },
    global: { clicks: 0, impressions: 0, weightedPosSum: 0, pagesCount: 0 },
  };
  (rawPageRows || []).forEach((p) => {
    const g = classifyGscPageGeo(p.page);
    const b = geoBuckets[g] || geoBuckets.global;
    b.clicks += p.clicks;
    b.impressions += p.impressions;
    if (p.position != null && p.impressions > 0) {
      b.weightedPosSum += p.position * p.impressions;
    }
    if (p.impressions > 0 || p.clicks > 0) {
      b.pagesCount += 1;
    }
  });
  const finalizeBucket = (b) => ({
    clicks: b.clicks,
    impressions: b.impressions,
    ctrPct: b.impressions > 0 ? Number(((b.clicks / b.impressions) * 100).toFixed(2)) : 0,
    avgPosition: b.impressions > 0 ? Number((b.weightedPosSum / b.impressions).toFixed(1)) : null,
    pagesCount: b.pagesCount,
  });

  return {
    totalUniqueQueries: allQueries.length,
    clickedQueries,
    topImpressionQueries,
    topQueries,
    seoOpportunities,
    missingTargetKeywords,
    geoComparison: {
      ar: finalizeBucket(geoBuckets.ar),
      es: finalizeBucket(geoBuckets.es),
      global: finalizeBucket(geoBuckets.global),
    },
  };
}

const GEO_SECTION_META = {
  es: { key: 'es', label: 'España (/es y rutas 29-N)', order: 1 },
  ar: { key: 'ar', label: 'Argentina (/ar)', order: 2 },
  global: { key: 'global', label: 'Portal Global (/)', order: 3 },
  articulos: { key: 'articulos', label: 'Artículos (/articulos)', order: 4 },
  calendario: { key: 'calendario', label: 'Calendario (/calendario)', order: 5 },
  otros: { key: 'otros', label: 'Otras rutas', order: 6 },
};

function formatGa4Country(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return '(sin determinar)';
  return GA4_COUNTRY_LABELS[clean] || clean;
}

function formatGscCountry(code) {
  const lower = String(code || '').trim().toLowerCase();
  if (!lower) return '(sin determinar)';
  return GSC_COUNTRY_LABELS[lower] || lower.toUpperCase();
}

function classifyGeoSection(pagePath) {
  const p = String(pagePath || '/').split('?')[0].split('#')[0].trim() || '/';
  if (
    /^\/es(\/|$)/.test(p) ||
    /^\/(comparador|entrevistas|test-afinidad|territorios|partidos|propuestas|comparar)(\/|$)/.test(p)
  ) {
    return 'es';
  }
  if (/^\/ar(\/|$)/.test(p)) {
    return 'ar';
  }
  if (/^\/articulos(\/|$)/.test(p)) {
    return 'articulos';
  }
  if (/^\/calendario(\/|$)/.test(p)) {
    return 'calendario';
  }
  if (p === '/' || p === '/index.html' || /^\/portal(\/|$)/.test(p)) {
    return 'global';
  }
  return 'otros';
}

function aggregateGeoSections(pageRows) {
  const buckets = new Map();
  Object.values(GEO_SECTION_META).forEach((meta) => {
    buckets.set(meta.key, {
      key: meta.key,
      label: meta.label,
      order: meta.order,
      views: 0,
      events: 0,
      pagesCount: 0,
      topPages: [],
    });
  });

  let totalViews = 0;
  (pageRows || []).forEach((row) => {
    const views = Number(row.views) || 0;
    const events = Number(row.events) || 0;
    totalViews += views;
    const key = classifyGeoSection(row.path);
    const bucket = buckets.get(key) || buckets.get('otros');
    bucket.views += views;
    bucket.events += events;
    if (views > 0) {
      bucket.pagesCount += 1;
      bucket.topPages.push({ path: row.path, views });
    }
  });

  return Array.from(buckets.values())
    .filter((b) => b.key !== 'otros' || b.views > 0)
    .map((b) => ({
      key: b.key,
      label: b.label,
      views: b.views,
      events: b.events,
      pagesCount: b.pagesCount,
      sharePct: totalViews > 0 ? Number(((b.views / totalViews) * 100).toFixed(2)) : 0,
      topPages: b.topPages.sort((a, c) => c.views - a.views).slice(0, 3),
    }))
    .sort((a, b) => {
      if (b.views !== a.views) return b.views - a.views;
      return GEO_SECTION_META[a.key].order - GEO_SECTION_META[b.key].order;
    });
}

const TRACKED_EVENT_NAMES = [
  'quiz_complete',
  'quiz_start',
  'quiz_step_answer',
  'blind_reveal',
  'blind_pick_toggle',
  'share_result',
  'ai_referral_visit',
  'section_view',
  'comparator_interaction',
  'party_inspect',
  'interview_filter',
  'static_cta_click',
  'official_source_click',
];

function getMadridDate(offsetDays = 0) {
  const target = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(target);
}

function getLast24DateHours() {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  });
  const nowMs = Date.now();
  const hours = [];
  for (let i = 23; i >= 0; i -= 1) {
    const parts = fmt.formatToParts(new Date(nowMs - i * 3600000));
    const map = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }
    hours.push(`${map.year}${map.month}${map.day}${map.hour}`);
  }
  return hours;
}

function getMadridIsoNow() {
  const now = new Date();
  const datePart = getMadridDate(0);
  const timePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now);
  return `${datePart}T${timePart}`;
}

function formatDurationLabel(totalSeconds) {
  const secs = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  if (mins === 0) return `${rem} s`;
  if (rem === 0) return `${mins} min`;
  return `${mins} min ${String(rem).padStart(2, '0')} s`;
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function loadServiceAccountCredentials() {
  const raw = (process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw) {
    throw new Error(
      'Falta GOOGLE_SERVICE_ACCOUNT_JSON. Configura el secret en GitHub Actions o la variable de entorno local.'
    );
  }
  let parsed;
  if (raw.startsWith('{')) {
    parsed = JSON.parse(raw);
  } else {
    parsed = JSON.parse(fs.readFileSync(raw, 'utf8'));
  }
  if (!parsed.client_email || !parsed.private_key) {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON no contiene client_email o private_key válidos.');
  }
  return parsed;
}

async function getGoogleAccessToken(creds) {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const claimSet = Buffer.from(
    JSON.stringify({
      iss: creds.client_email,
      scope: 'https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  ).toString('base64url');

  const unsigned = `${header}.${claimSet}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  const signature = signer.sign(creds.private_key).toString('base64url');
  const assertion = `${unsigned}.${signature}`;

  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(`Error OAuth Google (${res.status}): ${JSON.stringify(data)}`);
  }
  return data.access_token;
}

async function apiJson(url, token, options = {}) {
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} en ${url}: ${JSON.stringify(json)}`);
    err.status = res.status;
    err.payload = json;
    throw err;
  }
  return json;
}

async function runGa4Report(propertyId, token, body) {
  return apiJson(`https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runReport`, token, {
    method: 'POST',
    body,
  });
}

function metricNum(row, idx) {
  const val = row && row.metricValues && row.metricValues[idx] ? row.metricValues[idx].value : '0';
  const n = Number(val);
  return Number.isNaN(n) ? 0 : n;
}

function dimVal(row, idx) {
  return row && row.dimensionValues && row.dimensionValues[idx] ? row.dimensionValues[idx].value : '';
}

function matchAiDomain(sourceMedium) {
  const lower = String(sourceMedium || '').toLowerCase();
  for (const domain of AI_DOMAINS) {
    const tok = domain.split('.')[0];
    if (lower.includes(domain) || lower.startsWith(`${tok} `) || lower.includes(`/${tok}`)) {
      return domain;
    }
  }
  return null;
}

async function fetchGa4Metrics(propertyId, token, startDate, endDate, options = {}) {
  const dateRanges = [{ startDate, endDate }];
  const filterClause = options.dimensionFilter ? { dimensionFilter: options.dimensionFilter } : {};

  const [overviewRes, channelRes, landingRes, screenRes, eventsRes, countryRes] = await Promise.all([
    runGa4Report(propertyId, token, {
      dateRanges,
      ...filterClause,
      metrics: [
        { name: 'activeUsers' },
        { name: 'newUsers' },
        { name: 'sessions' },
        { name: 'engagedSessions' },
        { name: 'engagementRate' },
        { name: 'screenPageViews' },
        { name: 'screenPageViewsPerUser' },
        { name: 'userEngagementDuration' },
        { name: 'eventCount' },
        { name: 'keyEvents' },
      ],
    }),
    runGa4Report(propertyId, token, {
      dateRanges,
      ...filterClause,
      dimensions: [{ name: 'sessionPrimaryChannelGroup' }, { name: 'sessionSourceMedium' }],
      metrics: [
        { name: 'sessions' },
        { name: 'engagedSessions' },
        { name: 'engagementRate' },
        { name: 'userEngagementDuration' },
        { name: 'eventCount' },
      ],
      orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
      limit: 50,
    }),
    runGa4Report(propertyId, token, {
      dateRanges,
      ...filterClause,
      dimensions: [{ name: 'landingPage' }],
      metrics: [
        { name: 'sessions' },
        { name: 'activeUsers' },
        { name: 'newUsers' },
        { name: 'userEngagementDuration' },
      ],
      orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
      limit: 15,
    }),
    runGa4Report(propertyId, token, {
      dateRanges,
      ...filterClause,
      dimensions: [{ name: 'pagePath' }],
      metrics: [
        { name: 'screenPageViews' },
        { name: 'activeUsers' },
        { name: 'userEngagementDuration' },
        { name: 'eventCount' },
      ],
      orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
      limit: 100,
    }),
    runGa4Report(propertyId, token, {
      dateRanges,
      ...filterClause,
      dimensions: [{ name: 'eventName' }],
      metrics: [{ name: 'eventCount' }],
      limit: 100,
    }),
    runGa4Report(propertyId, token, {
      dateRanges,
      ...filterClause,
      dimensions: [{ name: 'country' }],
      metrics: [
        { name: 'sessions' },
        { name: 'activeUsers' },
        { name: 'engagedSessions' },
        { name: 'engagementRate' },
        { name: 'screenPageViews' },
      ],
      orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
      limit: 15,
    }),
  ]);

  const ovRow = (overviewRes.rows && overviewRes.rows[0]) || null;
  const activeUsers = Math.round(metricNum(ovRow, 0));
  const newUsers = Math.round(metricNum(ovRow, 1));
  const sessions = Math.round(metricNum(ovRow, 2));
  const engagedSessions = Math.round(metricNum(ovRow, 3));
  const engagementRatePct = Number((metricNum(ovRow, 4) * 100).toFixed(2));
  const views = Math.round(metricNum(ovRow, 5));
  const viewsPerUser = Number(metricNum(ovRow, 6).toFixed(2));
  const totalEngSec = metricNum(ovRow, 7);
  const avgEngagementTimeSec = activeUsers > 0 ? Math.round(totalEngSec / activeUsers) : 0;
  const totalEvents = Math.round(metricNum(ovRow, 8));
  const keyEvents = Math.round(metricNum(ovRow, 9));

  let organicSearchSessions = 0;
  let aiReferralSessions = 0;
  const aiMap = new Map();

  const channels = (channelRes.rows || []).map((row) => {
    const channel = dimVal(row, 0) || 'Unassigned';
    const sourceMedium = dimVal(row, 1) || '(sin definir)';
    const chSessions = Math.round(metricNum(row, 0));
    const chEngaged = Math.round(metricNum(row, 1));
    const chEngRate = Number((metricNum(row, 2) * 100).toFixed(2));
    const chDurSec = metricNum(row, 3);
    const chAvgDur = chSessions > 0 ? Math.round(chDurSec / chSessions) : 0;
    const chEvents = Math.round(metricNum(row, 4));
    const sharePct = sessions > 0 ? Number(((chSessions / sessions) * 100).toFixed(2)) : 0;

    if (channel === 'Organic Search') {
      organicSearchSessions += chSessions;
    }

    const aiDomain = matchAiDomain(sourceMedium);
    if (aiDomain) {
      aiReferralSessions += chSessions;
      const prevAi = aiMap.get(aiDomain) || { source: aiDomain, sessions: 0, engagedSessions: 0 };
      prevAi.sessions += chSessions;
      prevAi.engagedSessions += chEngaged;
      aiMap.set(aiDomain, prevAi);
    }

    return {
      channel,
      sourceMedium,
      sessions: chSessions,
      sharePct,
      engagedSessions: chEngaged,
      engagementRatePct: chEngRate,
      avgEngagementTime: formatDurationLabel(chAvgDur),
      events: chEvents,
    };
  });

  if (!channels.some((c) => c.channel.toLowerCase().includes('organic search'))) {
    channels.push({
      channel: 'Organic Search (SEO)',
      sourceMedium: 'google / organic',
      sessions: 0,
      sharePct: 0,
      engagedSessions: 0,
      engagementRatePct: 0,
      avgEngagementTime: '0 s',
      events: 0,
    });
  }

  if (aiReferralSessions === 0) {
    channels.push({
      channel: 'GEO / Motores de IA',
      sourceMedium: 'chatgpt / perplexity / gemini / claude',
      sessions: 0,
      sharePct: 0,
      engagedSessions: 0,
      engagementRatePct: 0,
      avgEngagementTime: '0 s',
      events: 0,
    });
  }

  const landingPages = (landingRes.rows || []).map((row) => {
    const lpSessions = Math.round(metricNum(row, 0));
    const lpUsers = Math.round(metricNum(row, 1));
    const lpNewUsers = Math.round(metricNum(row, 2));
    const lpDur = metricNum(row, 3);
    const avgSec = lpUsers > 0 ? Math.round(lpDur / lpUsers) : 0;
    return {
      path: dimVal(row, 0) || '(not set)',
      sessions: lpSessions,
      activeUsers: lpUsers,
      newUsers: lpNewUsers,
      avgEngagementTime: formatDurationLabel(avgSec),
    };
  });

  const allPageRows = (screenRes.rows || []).map((row) => {
    const pViews = Math.round(metricNum(row, 0));
    const pUsers = Math.round(metricNum(row, 1));
    const pDur = metricNum(row, 2);
    const pEvents = Math.round(metricNum(row, 3));
    const avgSec = pUsers > 0 ? Math.round(pDur / pUsers) : 0;
    return {
      path: dimVal(row, 0) || '/',
      views: pViews,
      activeUsers: pUsers,
      avgEngagementTime: formatDurationLabel(avgSec),
      events: pEvents,
    };
  });
  const pagesAndScreens = allPageRows.slice(0, 20);
  const geoSections = aggregateGeoSections(allPageRows);

  const countries = (countryRes.rows || []).map((row) => {
    const rawCountry = dimVal(row, 0) || '(not set)';
    const cSessions = Math.round(metricNum(row, 0));
    const cUsers = Math.round(metricNum(row, 1));
    const cEngaged = Math.round(metricNum(row, 2));
    const cEngRate = Number((metricNum(row, 3) * 100).toFixed(2));
    const cViews = Math.round(metricNum(row, 4));
    const sharePct = sessions > 0 ? Number(((cSessions / sessions) * 100).toFixed(2)) : 0;
    return {
      country: formatGa4Country(rawCountry),
      rawCountry,
      sessions: cSessions,
      activeUsers: cUsers,
      engagedSessions: cEngaged,
      engagementRatePct: cEngRate,
      views: cViews,
      sharePct,
    };
  });

  const keyEventBreakdown = {};
  const allEventCounts = new Map();
  (eventsRes.rows || []).forEach((row) => {
    allEventCounts.set(dimVal(row, 0), Math.round(metricNum(row, 0)));
  });
  TRACKED_EVENT_NAMES.forEach((evName) => {
    keyEventBreakdown[evName] = allEventCounts.get(evName) || 0;
  });

  return {
    activeUsers,
    newUsers,
    sessions,
    engagedSessions,
    engagementRatePct,
    views,
    viewsPerUser,
    avgEngagementTimeLabel: formatDurationLabel(avgEngagementTimeSec),
    avgEngagementTimeSec,
    totalEvents,
    keyEvents,
    organicSearchSessions,
    aiReferralSessions,
    aiSources: Array.from(aiMap.values()).sort((a, b) => b.sessions - a.sessions),
    channels,
    countries,
    geoSections,
    landingPages,
    pagesAndScreens,
    keyEventBreakdown,
  };
}

async function fetchGa4Last24h(propertyId, token, yesterdayMadrid, todayMadrid) {
  try {
    const dateHours = getLast24DateHours();
    const metrics = await fetchGa4Metrics(propertyId, token, yesterdayMadrid, todayMadrid, {
      dimensionFilter: {
        filter: {
          fieldName: 'dateHour',
          inListFilter: { values: dateHours },
        },
      },
    });
    return {
      ...metrics,
      windowLabel: 'Últimas 24 horas',
      windowRange: `${dateHours[0]} – ${dateHours[dateHours.length - 1]}`,
    };
  } catch (err) {
    console.warn('Aviso: filtro dateHour no disponible en GA4, usando día completo de ayer:', err.message);
    const fallback = await fetchGa4Metrics(propertyId, token, yesterdayMadrid, yesterdayMadrid);
    return {
      ...fallback,
      windowLabel: 'Ayer (último día completo)',
      windowRange: yesterdayMadrid,
    };
  }
}

async function fetchGscLast24h(siteUrl, token, todayMadrid) {
  const encodedSite = encodeURIComponent(siteUrl);
  const baseUrl = `https://www.googleapis.com/webmasters/v3/sites/${encodedSite}`;
  const startLookback = getMadridDate(-3);
  const res = await apiJson(`${baseUrl}/searchAnalytics/query`, token, {
    method: 'POST',
    body: { startDate: startLookback, endDate: todayMadrid, dimensions: ['date'], rowLimit: 10 },
  });
  const sorted = (res.rows || [])
    .slice()
    .sort((a, b) => String((b.keys && b.keys[0]) || '').localeCompare(String((a.keys && a.keys[0]) || '')));
  const latestRow = sorted[0] || null;
  const latestDate = latestRow && latestRow.keys ? latestRow.keys[0] : null;
  const hasData = Boolean(latestRow && (latestRow.impressions > 0 || latestRow.clicks > 0));
  return {
    date: latestDate,
    clicks: hasData ? Math.round(latestRow.clicks || 0) : null,
    impressions: hasData ? Math.round(latestRow.impressions || 0) : null,
    ctrPct: hasData ? Number(((latestRow.ctr || 0) * 100).toFixed(2)) : null,
    avgPosition: hasData && latestRow.position != null ? Number(latestRow.position.toFixed(1)) : null,
    hasData,
    windowLabel: latestDate
      ? `Último día con datos (${latestDate})`
      : 'Sin datos diarios consolidados aún',
  };
}

async function fetchGscMetrics(siteUrl, token, startDate, endDate, expectedSitemapUrls) {
  const encodedSite = encodeURIComponent(siteUrl);
  const baseUrl = `https://www.googleapis.com/webmasters/v3/sites/${encodedSite}`;

  const [totalsRes, queriesRes, queryPageRes, pagesRes, countriesRes, sitemapsRes] = await Promise.all([
    apiJson(`${baseUrl}/searchAnalytics/query`, token, {
      method: 'POST',
      body: { startDate, endDate },
    }),
    apiJson(`${baseUrl}/searchAnalytics/query`, token, {
      method: 'POST',
      body: { startDate, endDate, dimensions: ['query'], rowLimit: 500 },
    }),
    apiJson(`${baseUrl}/searchAnalytics/query`, token, {
      method: 'POST',
      body: { startDate, endDate, dimensions: ['query', 'page'], rowLimit: 500 },
    }),
    apiJson(`${baseUrl}/searchAnalytics/query`, token, {
      method: 'POST',
      body: { startDate, endDate, dimensions: ['page'], rowLimit: 250 },
    }),
    apiJson(`${baseUrl}/searchAnalytics/query`, token, {
      method: 'POST',
      body: { startDate, endDate, dimensions: ['country'], rowLimit: 25 },
    }),
    apiJson(`${baseUrl}/sitemaps`, token),
  ]);

  const totalRow = (totalsRes.rows && totalsRes.rows[0]) || null;

  const queryBestMap = new Map();
  (queryPageRes.rows || []).forEach((r) => {
    const q = r.keys && r.keys[0] ? r.keys[0] : '';
    const rawUrl = r.keys && r.keys[1] ? r.keys[1] : '';
    let pathOnly = rawUrl;
    try {
      pathOnly = new URL(rawUrl).pathname || '/';
    } catch {
      pathOnly = rawUrl;
    }
    const clicks = r.clicks || 0;
    const impressions = r.impressions || 0;
    const prev = queryBestMap.get(q);
    if (!prev || clicks > prev.clicks || (clicks === prev.clicks && impressions > prev.impressions)) {
      queryBestMap.set(q, { page: pathOnly, clicks, impressions });
    }
  });
  const queryPrimaryPageMap = new Map();
  queryBestMap.forEach((v, k) => queryPrimaryPageMap.set(k, v.page));

  const allPageRows = (pagesRes.rows || [])
    .map((r) => {
      const rawUrl = r.keys && r.keys[0] ? r.keys[0] : '';
      let pathOnly = rawUrl;
      try {
        pathOnly = new URL(rawUrl).pathname || '/';
      } catch {
        pathOnly = rawUrl;
      }
      return {
        page: pathOnly,
        clicks: Math.round(r.clicks || 0),
        impressions: Math.round(r.impressions || 0),
        ctrPct: Number(((r.ctr || 0) * 100).toFixed(2)),
        position: r.position != null ? Number(r.position.toFixed(1)) : null,
      };
    })
    .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);
  const topPages = allPageRows.slice(0, 25);

  const queryInsights = buildGscQueryInsights(queriesRes.rows || [], queryPrimaryPageMap, allPageRows);

  const topCountries = (countriesRes.rows || [])
    .map((r) => {
      const code = r.keys && r.keys[0] ? String(r.keys[0]).toLowerCase() : '';
      return {
        code,
        country: formatGscCountry(code),
        clicks: Math.round(r.clicks || 0),
        impressions: Math.round(r.impressions || 0),
        ctrPct: Number(((r.ctr || 0) * 100).toFixed(2)),
        position: r.position != null ? Number(r.position.toFixed(1)) : null,
      };
    })
    .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);

  const sitemaps = sitemapsRes.sitemap || [];
  const mainSitemap = sitemaps.find((s) => String(s.path || '').includes('sitemap.xml')) || sitemaps[0] || null;
  const webContent =
    mainSitemap && Array.isArray(mainSitemap.contents)
      ? mainSitemap.contents.find((c) => c.type === 'web') || mainSitemap.contents[0]
      : null;

  const discoveredUrls =
    webContent && webContent.submitted != null ? Number(webContent.submitted) : expectedSitemapUrls || 88;
  const indexedFromSitemap =
    webContent && webContent.indexed != null && webContent.indexed !== '' ? Number(webContent.indexed) : null;

  const hasSearchData = Boolean(totalRow && (totalRow.impressions > 0 || totalRow.clicks > 0));
  const sitemapErrors = mainSitemap ? Number(mainSitemap.errors || 0) : 0;

  return {
    status: hasSearchData ? 'ready' : 'processing',
    statusMessage: hasSearchData
      ? 'Datos consolidados desde Google Search Console API'
      : 'Sin impresiones todavía o en procesamiento inicial en Google Search Console',
    clicks: hasSearchData ? Math.round(totalRow.clicks || 0) : null,
    impressions: hasSearchData ? Math.round(totalRow.impressions || 0) : null,
    ctrPct: hasSearchData ? Number(((totalRow.ctr || 0) * 100).toFixed(2)) : null,
    avgPosition: hasSearchData && totalRow.position != null ? Number(totalRow.position.toFixed(1)) : null,
    indexedPages: Number.isFinite(indexedFromSitemap) ? indexedFromSitemap : null,
    notIndexedPages:
      Number.isFinite(indexedFromSitemap) && discoveredUrls >= indexedFromSitemap
        ? discoveredUrls - indexedFromSitemap
        : null,
    indexingReasons: [],
    sitemap: {
      url: '/sitemap.xml',
      status: mainSitemap ? (sitemapErrors === 0 ? 'Correcto' : `${sitemapErrors} errores`) : 'No encontrado',
      submittedDate: mainSitemap && mainSitemap.lastSubmitted ? String(mainSitemap.lastSubmitted).slice(0, 10) : '',
      lastReadDate: mainSitemap && mainSitemap.lastDownloaded ? String(mainSitemap.lastDownloaded).slice(0, 10) : '',
      discoveredUrls,
    },
    robotsTxtStatus: 'Válidas',
    totalUniqueQueries: queryInsights.totalUniqueQueries,
    clickedQueries: queryInsights.clickedQueries,
    topImpressionQueries: queryInsights.topImpressionQueries,
    topQueries: queryInsights.topQueries,
    seoOpportunities: queryInsights.seoOpportunities,
    missingTargetKeywords: queryInsights.missingTargetKeywords,
    geoComparison: queryInsights.geoComparison,
    topPages,
    topCountries,
  };
}

function evaluateDailyDecision(ga4, gsc, prevEntry, project, todayDate, ga4Last24h = null) {
  const recommendations = [];
  const expectedUrls = project.expectedSitemapUrls || 88;
  const launchDate = process.env.LAUNCH_DATE || project.launchDate || '2026-11-17';

  const daysToElection = project.electionDate
    ? Math.ceil(
        (new Date(`${project.electionDate}T09:00:00+01:00`).getTime() -
          new Date(`${todayDate}T08:00:00+01:00`).getTime()) /
          86400000
      )
    : null;

  if (gsc.status === 'processing') {
    recommendations.push({
      priority: 'alta',
      area: 'SEO / Indexación',
      title: 'Acelerar indexación inicial en Search Console',
      detail:
        'Search Console aún no muestra impresiones consolidadas. Conviene solicitar indexación manual en Inspección de URLs para /, /es, /ar, /articulos y /calendario.',
    });
  } else if (gsc.indexedPages != null && gsc.indexedPages < expectedUrls) {
    const pending = expectedUrls - gsc.indexedPages;
    recommendations.push({
      priority: pending >= 10 ? 'alta' : 'media',
      area: 'SEO / Cobertura',
      title: `Faltan ${pending} páginas por indexar (${gsc.indexedPages}/${expectedUrls})`,
      detail:
        'Revisar en Search Console las URLs pendientes del sitemap (especialmente /es/propuestas/*, /es/comparar/* y /ar/*) y reforzar enlaces internos o indexación manual.',
    });
  }

  const lowCtrPages = (gsc.topPages || []).filter((p) => p.impressions >= 50 && p.ctrPct < 2.0);
  if (lowCtrPages.length > 0) {
    recommendations.push({
      priority: 'media',
      area: 'SEO / CTR',
      title: `Mejorar títulos y meta descripciones en ${lowCtrPages.length} página(s) con bajo CTR`,
      detail: `Páginas con impresiones >= 50 y CTR < 2 %: ${lowCtrPages
        .slice(0, 3)
        .map((p) => `${p.page} (${p.ctrPct} %)`)
        .join(', ')}.`,
    });
  }

  const quizStarts = (ga4.keyEventBreakdown && ga4.keyEventBreakdown.quiz_start) || 0;
  const quizCompletes = (ga4.keyEventBreakdown && ga4.keyEventBreakdown.quiz_complete) || 0;
  if (quizStarts >= 10 && quizCompletes / quizStarts < 0.4) {
    const compPct = Math.round((quizCompletes / quizStarts) * 100);
    recommendations.push({
      priority: 'media',
      area: 'Conversión Test',
      title: `Finalización del test por debajo del objetivo (${compPct} %)`,
      detail: `De ${quizStarts} usuarios que empiezan el test, lo completan ${quizCompletes}. Revisar fricción en los escenarios intermedios o la claridad de la barra de progreso.`,
    });
  }

  if (prevEntry && prevEntry.ga4 && prevEntry.ga4.engagementRatePct > 0) {
    const drop = prevEntry.ga4.engagementRatePct - ga4.engagementRatePct;
    if (drop >= 15) {
      recommendations.push({
        priority: 'alta',
        area: 'Experiencia de usuario',
        title: `Caída de interacción (${ga4.engagementRatePct} % vs ${prevEntry.ga4.engagementRatePct} % ayer)`,
        detail:
          'Revisar la fuente de tráfico principal del día para confirmar si entró tráfico poco cualificado o si alguna página de destino necesita mejorar el primer pantallazo.',
      });
    }
  }

  if (ga4.sessions > 0 && ga4.aiReferralSessions > 0) {
    const topAi = ga4.aiSources[0];
    recommendations.push({
      priority: 'baja',
      area: 'GEO / IA',
      title: `Ya llegan visitas desde IA (${ga4.aiReferralSessions} sesiones · líder: ${topAi.source})`,
      detail:
        'Mantener actualizados llms.txt, llms-full.txt y los datos estructurados con las citas de entrevistas más recientes para reforzar las citaciones.',
    });
  }

  const arCountry24 = ((ga4Last24h && ga4Last24h.countries) || []).find(
    (c) => c.rawCountry === 'Argentina' || c.country === 'Argentina'
  );
  const arCountryAll = (ga4.countries || []).find(
    (c) => c.rawCountry === 'Argentina' || c.country === 'Argentina'
  );
  const arSec24 = ((ga4Last24h && ga4Last24h.geoSections) || []).find((s) => s.key === 'ar');
  const arSecAll = (ga4.geoSections || []).find((s) => s.key === 'ar');
  const arSessions24 = arCountry24 ? arCountry24.sessions : 0;
  const arViews24 = arSec24 ? arSec24.views : 0;
  if (arSessions24 > 0 || arViews24 > 0) {
    recommendations.push({
      priority: 'baja',
      area: 'Expansión / Argentina',
      title: `Actividad en Argentina en las últimas 24 h (${arSessions24} sesiones · ${arViews24} vistas en /ar)`,
      detail: `En el acumulado van ${arCountryAll ? arCountryAll.sessions : arSessions24} sesiones desde Argentina y ${arSecAll ? arSecAll.views : arViews24} vistas en /ar. Conviene seguir solicitando indexación y enlazando contenidos de Argentina 2027.`,
    });
  }

  const hasActionable = recommendations.some((r) => r.priority === 'alta' || r.priority === 'media');
  const status = hasActionable ? 'mejoras_propuestas' : 'monitoreo_estable';
  const statusLabel = hasActionable ? 'Mejoras propuestas' : 'Todo en orden · Monitoreo estable';

  const daysTxt = daysToElection != null && daysToElection > 0 ? `Faltan ${daysToElection} días para el 29-N. ` : '';
  const recentTxt = ga4Last24h
    ? `Últimas 24 h: ${ga4Last24h.sessions} sesiones (${ga4Last24h.engagementRatePct} % interacción, ${ga4Last24h.organicSearchSessions} SEO, ${ga4Last24h.aiReferralSessions} IA). `
    : '';
  const summary = hasActionable
    ? `${daysTxt}${recentTxt}Acumulado desde ${launchDate}: ${ga4.sessions} sesiones (${ga4.engagementRatePct} % interacción), ${ga4.organicSearchSessions} de SEO y ${ga4.aiReferralSessions} de IA. Hay ${recommendations.length} recomendación(es) prioritaria(s).`
    : `${daysTxt}${recentTxt}Acumulado desde ${launchDate}: ${ga4.sessions} sesiones (${ga4.engagementRatePct} % interacción, ${gsc.clicks || 0} clics en Google y ${ga4.aiReferralSessions} visitas desde IA). Se mantiene el monitoreo diario sin cambios necesarios.`;

  return { status, statusLabel, summary, recommendations };
}

function buildGeoExecutiveNotes(ga4, ga4_24h, gsc) {
  const findCountry = (list, target) =>
    (list || []).find((c) => c.rawCountry === target || c.country === target) || null;
  const findSection = (list, key) => (list || []).find((s) => s.key === key) || null;

  const es24 = findCountry(ga4_24h.countries, 'Spain');
  const ar24 = findCountry(ga4_24h.countries, 'Argentina');
  const esAll = findCountry(ga4.countries, 'Spain');
  const arAll = findCountry(ga4.countries, 'Argentina');

  const esSess24 = es24 ? es24.sessions : 0;
  const arSess24 = ar24 ? ar24.sessions : 0;
  const esSessAll = esAll ? esAll.sessions : 0;
  const arSessAll = arAll ? arAll.sessions : 0;
  const esShareAll = esAll ? esAll.sharePct : 0;
  const arShareAll = arAll ? arAll.sharePct : 0;

  const other24 = (ga4_24h.countries || []).filter(
    (c) => c.sessions > 0 && c.rawCountry !== 'Spain' && c.rawCountry !== 'Argentina'
  );
  const otherAll = (ga4.countries || []).filter(
    (c) => c.sessions > 0 && c.rawCountry !== 'Spain' && c.rawCountry !== 'Argentina'
  );
  const others24Summary =
    other24.length > 0
      ? `; otros países en 24 h: ${other24
          .slice(0, 3)
          .map((c) => `${c.country} (${c.sessions})`)
          .join(', ')}`
      : '';
  const othersAllSummary =
    otherAll.length > 0
      ? ` Otros países acumulados: ${otherAll
          .slice(0, 4)
          .map((c) => `${c.country} (${c.sessions})`)
          .join(', ')}.`
      : '';

  const secEs24 = findSection(ga4_24h.geoSections, 'es');
  const secAr24 = findSection(ga4_24h.geoSections, 'ar');
  const secGl24 = findSection(ga4_24h.geoSections, 'global');
  const secArt24 = findSection(ga4_24h.geoSections, 'articulos');
  const secCal24 = findSection(ga4_24h.geoSections, 'calendario');

  const secEsAll = findSection(ga4.geoSections, 'es');
  const secArAll = findSection(ga4.geoSections, 'ar');
  const secGlAll = findSection(ga4.geoSections, 'global');
  const secArtAll = findSection(ga4.geoSections, 'articulos');
  const secCalAll = findSection(ga4.geoSections, 'calendario');

  const arViews24 = secAr24 ? secAr24.views : 0;
  const arViewsAll = secArAll ? secArAll.views : 0;
  const esViews24 = secEs24 ? secEs24.views : 0;
  const esViewsAll = secEsAll ? secEsAll.views : 0;

  const gscCountries = gsc && Array.isArray(gsc.topCountries) ? gsc.topCountries : [];
  const gscAr = gscCountries.find((c) => c.code === 'arg');
  const gscEs = gscCountries.find((c) => c.code === 'esp');
  const gscGeoNote =
    gscEs || gscAr
      ? ` En Google (Search Console): España (${gscEs ? `${gscEs.impressions} imp / ${gscEs.clicks} clics` : '0 imp'}), Argentina (${gscAr ? `${gscAr.impressions} imp / ${gscAr.clicks} clics` : '0 imp'}).`
      : '';

  const gscGeo = (gsc && gsc.geoComparison) || {
    ar: { clicks: 0, impressions: 0, ctrPct: 0, avgPosition: null, pagesCount: 0 },
    es: { clicks: 0, impressions: 0, ctrPct: 0, avgPosition: null, pagesCount: 0 },
    global: { clicks: 0, impressions: 0, ctrPct: 0, avgPosition: null, pagesCount: 0 },
  };
  const clickedQueriesList = (gsc && Array.isArray(gsc.clickedQueries) ? gsc.clickedQueries : [])
    .filter((q) => q.clicks > 0);
  const clickedArQueries = clickedQueriesList.filter((q) => q.geo === 'ar');

  let geoInterestSentence;
  if (arSess24 > 0 || arViews24 > 0) {
    geoInterestSentence = `**Interés en \`/ar\` vs \`/es\`:** En las últimas 24 h sí hay actividad argentina (**${arSess24} sesiones** desde Argentina y **${arViews24} vistas** en \`/ar\`, frente a **${esSess24} sesiones** y **${esViews24} vistas** en \`/es\`). En el acumulado: **\`/ar\`** suma **${arViewsAll} vistas** en web y **${gscGeo.ar.impressions} impresiones / ${gscGeo.ar.clicks} clics** en Google (CTR ${gscGeo.ar.ctrPct} %), mientras que **\`/es\`** suma **${esViewsAll} vistas** en web y **${gscGeo.es.impressions} impresiones / ${gscGeo.es.clicks} clics** en Google.`;
  } else if (arSessAll > 0 || arViewsAll > 0 || gscGeo.ar.impressions > 0) {
    geoInterestSentence = `**Interés en \`/ar\` vs \`/es\`:** En las últimas 24 h no hubo visitas en \`/ar\` (**${arViews24} vistas**, **${arSess24} sesiones** desde Argentina). En el acumulado sí empieza a despuntar demanda real: **\`/ar\`** acumula **${arViewsAll} vistas** (${arSessAll} sesiones desde Argentina) y en Google ya logra **${gscGeo.ar.impressions} impresiones y ${gscGeo.ar.clicks} clics** (CTR **${gscGeo.ar.ctrPct} %**, pos. ${gscGeo.ar.avgPosition != null ? gscGeo.ar.avgPosition : '—'}${clickedArQueries.length > 0 ? `, con clics en "${clickedArQueries[0].query}"` : ''}), frente a **\`/es\`** que suma **${esViewsAll} vistas** (${esSessAll} sesiones desde España) y **${gscGeo.es.impressions} impresiones / ${gscGeo.es.clicks} clics** en Google.${gscGeoNote}`;
  } else {
    geoInterestSentence = `**Interés en \`/ar\` vs \`/es\`:** Por ahora toda la tracción viene de **\`/es\`** (**${esViewsAll} vistas**, **${esSessAll} sesiones** desde España y **${gscGeo.es.impressions} impresiones / ${gscGeo.es.clicks} clics** en Google), mientras **\`/ar\`** sigue a **0 vistas** y **0 impresiones**.${gscGeoNote}`;
  }

  const topPages24 = (ga4_24h.pagesAndScreens || []).filter((p) => p.views > 0).slice(0, 6);
  const topPagesAll = (ga4.pagesAndScreens || []).filter((p) => p.views > 0).slice(0, 5);

  const pages24Sentence =
    topPages24.length > 0
      ? `En las últimas 24 h el tráfico entró en: ${topPages24.map((p) => `\`${p.path}\` (**${p.views} vistas**)`).join(', ')}. Por secciones: España \`/es\` (${esViews24}), Portal \`/\` (${secGl24 ? secGl24.views : 0}), Artículos (${secArt24 ? secArt24.views : 0}), Calendario (${secCal24 ? secCal24.views : 0}) y Argentina \`/ar\` (${arViews24}).`
      : 'En las últimas 24 h no se registraron vistas de página en GA4.';

  const pagesAllSentence =
    topPagesAll.length > 0
      ? `En el acumulado lideran: ${topPagesAll.map((p) => `\`${p.path}\` (**${p.views} vistas**)`).join(', ')}. Por secciones: España \`/es\` (${esViewsAll}), Portal \`/\` (${secGlAll ? secGlAll.views : 0}), Artículos (${secArtAll ? secArtAll.views : 0}), Calendario (${secCalAll ? secCalAll.views : 0}) y Argentina \`/ar\` (${arViewsAll}).`
      : 'Sin páginas vistas acumuladas todavía.';

  const clickedSummary =
    clickedQueriesList.length > 0
      ? clickedQueriesList
          .slice(0, 5)
          .map((q) => `"${q.query}" (**${q.clicks} clics**, pos. ${q.position})`)
          .join(', ')
      : 'Todavía no hay clics registrados por búsqueda individual en GSC.';

  const topImpList = gsc && Array.isArray(gsc.topImpressionQueries) ? gsc.topImpressionQueries : [];
  const impressionsSummary =
    topImpList.length > 0
      ? topImpList
          .slice(0, 5)
          .map((q) => `"${q.query}" (**${q.impressions} imp.**, pos. ${q.position})`)
          .join(', ')
      : 'Sin impresiones consolidadas por consulta todavía.';

  const oppList = gsc && Array.isArray(gsc.seoOpportunities) ? gsc.seoOpportunities : [];
  const missingList = gsc && Array.isArray(gsc.missingTargetKeywords) ? gsc.missingTargetKeywords : [];
  const oppParts = [];
  if (oppList.length > 0) {
    oppParts.push(
      `Búsquedas donde ya apareces y puedes subir/captar clics: ${oppList
        .slice(0, 4)
        .map((o) => `"${o.query}" (pos. ${o.position}, ${o.impressions} imp. → \`${o.page}\`)`)
        .join(', ')}`
    );
  }
  if (missingList.length > 0) {
    oppParts.push(
      `Búsquedas objetivo sin visibilidad todavía: ${missingList
        .slice(0, 4)
        .map((m) => `"${m.keyword}" (\`${m.targetPage}\`)`)
        .join(', ')}`
    );
  }
  const seoOpportunitySummary =
    oppParts.length > 0
      ? oppParts.join('. ') + '.'
      : 'Sin oportunidades detectadas todavía hasta que GSC consolide consultas.';

  return {
    geoInterestSentence,
    pages24Sentence,
    pagesAllSentence,
    clickedSummary,
    impressionsSummary,
    seoOpportunitySummary,
    arVsEs: {
      ar: {
        views24h: arViews24,
        viewsAll: arViewsAll,
        countrySessions24h: arSess24,
        countrySessionsAll: arSessAll,
        gscImpressions: gscGeo.ar.impressions,
        gscClicks: gscGeo.ar.clicks,
        gscCtrPct: gscGeo.ar.ctrPct,
        gscAvgPos: gscGeo.ar.avgPosition,
      },
      es: {
        views24h: esViews24,
        viewsAll: esViewsAll,
        countrySessions24h: esSess24,
        countrySessionsAll: esSessAll,
        gscImpressions: gscGeo.es.impressions,
        gscClicks: gscGeo.es.clicks,
        gscCtrPct: gscGeo.es.ctrPct,
        gscAvgPos: gscGeo.es.avgPosition,
      },
    },
  };
}

function mergeCountriesRows(ga4, ga4_24h) {
  const map24 = new Map();
  (ga4_24h.countries || []).forEach((c) => {
    map24.set(c.rawCountry || c.country, c);
  });
  const seen = new Set();
  const rows = [];
  (ga4.countries || []).forEach((c) => {
    const key = c.rawCountry || c.country;
    seen.add(key);
    const r24 = map24.get(key);
    rows.push({
      country: c.country,
      sessions24h: r24 ? r24.sessions : 0,
      sessionsAll: c.sessions,
      sharePct: c.sharePct,
      engagementRatePct: c.engagementRatePct,
      viewsAll: c.views,
    });
  });
  (ga4_24h.countries || []).forEach((c) => {
    const key = c.rawCountry || c.country;
    if (!seen.has(key)) {
      rows.push({
        country: c.country,
        sessions24h: c.sessions,
        sessionsAll: c.sessions,
        sharePct: c.sharePct,
        engagementRatePct: c.engagementRatePct,
        viewsAll: c.views,
      });
    }
  });
  return rows;
}

function mergeGeoSectionRows(ga4, ga4_24h) {
  const map24 = new Map();
  (ga4_24h.geoSections || []).forEach((s) => map24.set(s.key, s));
  return (ga4.geoSections || []).map((s) => {
    const s24 = map24.get(s.key);
    return {
      key: s.key,
      label: s.label,
      views24h: s24 ? s24.views : 0,
      viewsAll: s.views,
      sharePct: s.sharePct,
      activePages24h: s24 ? s24.pagesCount : 0,
      pagesCountAll: s.pagesCount,
      top24hPaths: s24 && Array.isArray(s24.topPages) ? s24.topPages : [],
    };
  });
}

function mergePagesTrafficRows(ga4, ga4_24h) {
  const pageMap = new Map();
  (ga4.pagesAndScreens || []).forEach((p) => {
    pageMap.set(p.path, {
      path: p.path,
      sectionLabel: (GEO_SECTION_META[classifyGeoSection(p.path)] || GEO_SECTION_META.otros).label,
      views24h: 0,
      viewsAll: p.views,
      usersAll: p.activeUsers,
      avgTimeAll: p.avgEngagementTime || '0 s',
      eventsAll: p.events,
    });
  });
  (ga4_24h.pagesAndScreens || []).forEach((p) => {
    const existing = pageMap.get(p.path);
    if (existing) {
      existing.views24h = p.views;
    } else {
      pageMap.set(p.path, {
        path: p.path,
        sectionLabel: (GEO_SECTION_META[classifyGeoSection(p.path)] || GEO_SECTION_META.otros).label,
        views24h: p.views,
        viewsAll: p.views,
        usersAll: p.activeUsers,
        avgTimeAll: p.avgEngagementTime || '0 s',
        eventsAll: p.events,
      });
    }
  });
  return Array.from(pageMap.values())
    .sort((a, b) => {
      if (b.views24h !== a.views24h) return b.views24h - a.views24h;
      return b.viewsAll - a.viewsAll;
    })
    .slice(0, 20);
}

function buildEmailReports(entry, prevEntry, project) {
  const { date, ga4, gsc, decision } = entry;
  const ga4_24h = entry.ga4Last24h || {
    activeUsers: 0,
    newUsers: 0,
    sessions: 0,
    engagedSessions: 0,
    engagementRatePct: 0,
    views: 0,
    avgEngagementTimeLabel: '0 s',
    organicSearchSessions: 0,
    aiReferralSessions: 0,
    aiSources: [],
    channels: [],
    countries: [],
    geoSections: [],
    pagesAndScreens: [],
    keyEventBreakdown: {},
    windowLabel: 'Últimas 24 horas',
  };
  const gsc_24h = entry.gscLast24h || {
    date: null,
    clicks: null,
    impressions: null,
    ctrPct: null,
    avgPosition: null,
    hasData: false,
    windowLabel: 'Sin datos diarios consolidados aún',
  };

  const launchDate = process.env.LAUNCH_DATE || project.launchDate || '2026-11-17';
  const prevGa4 = prevEntry ? prevEntry.ga4 : null;
  const prevGsc = prevEntry ? prevEntry.gsc : null;

  const daysToElection = project.electionDate
    ? Math.ceil(
        (new Date(`${project.electionDate}T09:00:00+01:00`).getTime() -
          new Date(`${date}T08:00:00+01:00`).getTime()) /
          86400000
      )
    : null;

  const deltaSessionsTxt =
    prevGa4 && prevGa4.sessions != null
      ? ` (${ga4.sessions - prevGa4.sessions >= 0 ? '+' : ''}${ga4.sessions - prevGa4.sessions} respecto al último reporte)`
      : '';

  const bestChannel24h = (ga4_24h.channels || [])
    .filter((c) => c.sessions > 0)
    .sort((a, b) => b.engagementRatePct - a.engagementRatePct)[0];
  const bestChannelAll = (ga4.channels || [])
    .filter((c) => c.sessions > 0)
    .sort((a, b) => b.engagementRatePct - a.engagementRatePct)[0];
  const bestChannel = bestChannel24h || bestChannelAll;

  const google24hSentence = gsc_24h.hasData
    ? `En el último día con datos en Search Console (${gsc_24h.date}): **${gsc_24h.impressions} impresiones**, **${gsc_24h.clicks} clics** (CTR **${gsc_24h.ctrPct} %**, posición media **${gsc_24h.avgPosition}**) y **${ga4_24h.organicSearchSessions} visitas** desde buscadores en las últimas 24 h.`
    : `En las últimas 24 h se registraron **${ga4_24h.organicSearchSessions} visitas** desde buscadores (Search Console aún no consolida impresiones del último día).`;

  const googleAllSentence =
    gsc.status === 'processing'
      ? `Desde el inicio (${launchDate}), Google ya detectó tus **${gsc.sitemap.discoveredUrls} páginas**, aunque sigue procesando las impresiones acumuladas (**${ga4.organicSearchSessions} visitas** orgánicas en total).`
      : `Desde el inicio (${launchDate}), tu web apareció **${gsc.impressions} veces** en Google y sumó **${gsc.clicks} clics** (CTR **${gsc.ctrPct} %**, posición media **${gsc.avgPosition}**; **${ga4.organicSearchSessions} visitas** orgánicas y **${gsc.indexedPages != null ? gsc.indexedPages : '?'} de ${gsc.sitemap.discoveredUrls} páginas** indexadas).`;

  const aiSentence =
    ga4.aiReferralSessions > 0 || ga4_24h.aiReferralSessions > 0
      ? `Últimas 24 h: **${ga4_24h.aiReferralSessions} visitas** desde asistentes de IA. Acumulado desde ${launchDate}: **${ga4.aiReferralSessions} visitas** (${(ga4.aiSources || []).map((s) => `${s.source}: ${s.sessions}`).join(', ') || 'motores de IA'}).`
      : `Tanto en las últimas 24 h como en el acumulado desde el ${launchDate}, todavía hay **0 visitas** registradas desde ChatGPT, Perplexity, Gemini o Claude.`;

  const verdictHeading =
    decision.status === 'monitoreo_estable'
      ? 'Todo en orden, no hace falta tocar nada hoy. Seguimos monitoreando automáticamente.'
      : 'Conviene revisar estas mejoras puntuales hoy:';

  const simpleActionsMd =
    decision.recommendations.length > 0
      ? decision.recommendations.map((r, i) => `${i + 1}. **${r.title}:** ${r.detail}`).join('\n')
      : '- Sin cambios necesarios; las métricas evolucionan según lo esperado.';

  const ev24 = ga4_24h.keyEventBreakdown || {};
  const evAll = ga4.keyEventBreakdown || {};

  const quizStart24h = ev24.quiz_start || 0;
  const quizDone24h = ev24.quiz_complete || 0;
  const blindDone24h = ev24.blind_reveal || 0;
  const sharesDone24h = ev24.share_result || 0;

  const quizStartAll = evAll.quiz_start || 0;
  const quizDoneAll = evAll.quiz_complete || 0;
  const blindDoneAll = evAll.blind_reveal || 0;
  const sharesDoneAll = evAll.share_result || 0;

  const channel24Map = new Map();
  (ga4_24h.channels || []).forEach((c) => {
    channel24Map.set(`${c.channel}||${c.sourceMedium}`, c.sessions);
  });

  const gsc24Label = gsc_24h.hasData
    ? `${gsc_24h.clicks} / ${gsc_24h.impressions} (${gsc_24h.date})`
    : 'Sin datos nuevos';
  const gscAllLabel =
    gsc.clicks != null ? `${gsc.clicks} / ${gsc.impressions}` : 'Procesando';

  const comparisonRows = [
    ['Usuarios activos', ga4_24h.activeUsers, ga4.activeUsers],
    ['Sesiones (visitas)', ga4_24h.sessions, ga4.sessions],
    ['% Interacción', `${ga4_24h.engagementRatePct} %`, `${ga4.engagementRatePct} %`],
    ['Tiempo medio', ga4_24h.avgEngagementTimeLabel, ga4.avgEngagementTimeLabel],
    ['Vistas de página', ga4_24h.views, ga4.views],
    ['Tests iniciados / completados', `${quizStart24h} / ${quizDone24h}`, `${quizStartAll} / ${quizDoneAll}`],
    ['Compartidos (share_result)', sharesDone24h, sharesDoneAll],
    ['Organic Search SEO (GA4)', ga4_24h.organicSearchSessions, ga4.organicSearchSessions],
    ['GEO / Motores de IA (GA4)', ga4_24h.aiReferralSessions, ga4.aiReferralSessions],
    ['Search Console: Clics / Impresiones', gsc24Label, gscAllLabel],
  ];

  const geoNotes = buildGeoExecutiveNotes(ga4, ga4_24h, gsc);
  const countryRows = mergeCountriesRows(ga4, ga4_24h);
  const geoSectionRows = mergeGeoSectionRows(ga4, ga4_24h);
  const pageTrafficRows = mergePagesTrafficRows(ga4, ga4_24h);
  const clickedQueries = (gsc.clickedQueries || (gsc.topQueries || []).filter((q) => q.clicks > 0)).slice(0, 20);
  const topImpressionQueries = (gsc.topImpressionQueries || gsc.topQueries || []).slice(0, 25);
  const seoOpportunities = (gsc.seoOpportunities || []).slice(0, 15);
  const missingTargetKeywords = (gsc.missingTargetKeywords || []).slice(0, 12);
  const { ar: arCmp, es: esCmp } = geoNotes.arVsEs;

  const md = `## Resumen ejecutivo (sin tecnicismos)

**1. Qué pasó en la web (Últimas 24 horas vs Acumulado desde el ${launchDate}):**
* **Últimas 24 horas (${ga4_24h.windowLabel}):** Entraron **${ga4_24h.activeUsers} personas** (**${ga4_24h.sessions} visitas**) y **el ${ga4_24h.engagementRatePct} % interactuó activamente**, pasando una media de **${ga4_24h.avgEngagementTimeLabel}** en la página.${quizDone24h || blindDone24h || sharesDone24h ? ` Se completaron **${quizDone24h} tests**, **${blindDone24h} lecturas a ciegas** y se compartió **${sharesDone24h} veces**.` : ''}${bestChannel24h ? ` El canal más comprometido de las últimas 24 h fue **${bestChannel24h.sourceMedium}** (${bestChannel24h.engagementRatePct} % de interacción).` : ''}
* **Acumulado desde el inicio (${launchDate} – ${date}):** Suman **${ga4.activeUsers} personas** (**${ga4.sessions} visitas**${deltaSessionsTxt}) con **${ga4.engagementRatePct} % de interacción** y **${ga4.avgEngagementTimeLabel}** de media.${quizDoneAll || blindDoneAll || sharesDoneAll ? ` En total van **${quizDoneAll} tests completados**, **${blindDoneAll} lecturas a ciegas** y **${sharesDoneAll} compartidos**.` : ''}${!bestChannel24h && bestChannel ? ` Canal destacado: **${bestChannel.sourceMedium}** (${bestChannel.engagementRatePct} %).` : ''}

**2. Geografías (\`/ar\` vs \`/es\`) y páginas con tráfico:**
* ${geoNotes.geoInterestSentence}
* **Páginas con tráfico (últimas 24 h):** ${geoNotes.pages24Sentence}
* **Páginas con más visitas acumuladas:** ${geoNotes.pagesAllSentence}

**3. Qué buscan en Google, en qué nos clickean y dónde mejorar el SEO (${gsc.totalUniqueQueries || topImpressionQueries.length} búsquedas detectadas):**
* **Resumen Google:** Último día: ${google24hSentence} Acumulado: ${googleAllSentence}
* **Búsquedas en las que nos clickean:** ${geoNotes.clickedSummary}
* **Búsquedas donde más aparecemos:** ${geoNotes.impressionsSummary}
* **Dónde podemos aparecer mejor trabajando el SEO:** ${geoNotes.seoOpportunitySummary}
* **Asistentes de IA:** ${aiSentence}

**4. Qué hay que hacer hoy:**
${verdictHeading}
${simpleActionsMd}

*(Más abajo tienes el anexo técnico completo con la comparativa \`/ar\` vs \`/es\`, las 4 listas de búsquedas en Google y las páginas con tráfico).*

---

# Anexo técnico — ${project.name || 'PolitiFácil Internacional'} (${date})

- **Web:** ${project.siteUrl}
- **Edición:** ${daysToElection != null && daysToElection > 0 ? `Faltan ${daysToElection} días para el 29-N` : 'Portal Internacional (ES + AR)'}
- **Ventanas consultadas:** ${entry.dateRangeNote}

### Comparativa directa \`/ar\` (Argentina) vs \`/es\` (España)
- **Vistas en la web (24 h):** \`/ar\`: **${arCmp.views24h}** | \`/es\`: **${esCmp.views24h}**
- **Vistas en la web (Acumulado):** \`/ar\`: **${arCmp.viewsAll}** | \`/es\`: **${esCmp.viewsAll}**
- **Sesiones por país del visitante (24 h / Acumulado):** Argentina: **${arCmp.countrySessions24h} / ${arCmp.countrySessionsAll}** | España: **${esCmp.countrySessions24h} / ${esCmp.countrySessionsAll}**
- **Google Search Console (Impresiones / Clics / CTR / Pos. media):** \`/ar\`: **${arCmp.gscImpressions} imp · ${arCmp.gscClicks} clics · ${arCmp.gscCtrPct} % CTR · Pos ${arCmp.gscAvgPos != null ? arCmp.gscAvgPos : '—'}** | \`/es\`: **${esCmp.gscImpressions} imp · ${esCmp.gscClicks} clics · ${esCmp.gscCtrPct} % CTR · Pos ${esCmp.gscAvgPos != null ? esCmp.gscAvgPos : '—'}**

### Búsquedas en Google donde nos clickean (${clickedQueries.length})
${
  clickedQueries.length > 0
    ? clickedQueries
        .map(
          (q) =>
            `  - "${q.query}" [${geoBadgeLabel(q.geo)}]: **${q.clicks} clics** · ${q.impressions} imp · CTR ${q.ctrPct} % · Pos ${q.position}${q.page ? ` → \`${q.page}\`` : ''}`
        )
        .join('\n')
    : '  - Sin clics registrados todavía por búsqueda individual.'
}

### Búsquedas en Google donde más aparecemos (${topImpressionQueries.length} de ${gsc.totalUniqueQueries || topImpressionQueries.length})
${
  topImpressionQueries.length > 0
    ? topImpressionQueries
        .map(
          (q) =>
            `  - "${q.query}" [${geoBadgeLabel(q.geo)}]: **${q.impressions} imp** · ${q.clicks} clics · CTR ${q.ctrPct} % · Pos ${q.position}${q.page ? ` → \`${q.page}\`` : ''}`
        )
        .join('\n')
    : '  - Sin consultas consolidadas todavía.'
}

### Oportunidades SEO: búsquedas donde podemos subir o captar clics (${seoOpportunities.length})
${
  seoOpportunities.length > 0
    ? seoOpportunities
        .map(
          (o) =>
            `  - "${o.query}" [${geoBadgeLabel(o.geo)}] · ${o.impressions} imp · Pos **${o.position}** (\`${o.page}\`): **${o.opportunityType}** — ${o.action}`
        )
        .join('\n')
    : '  - Sin oportunidades detectadas todavía.'
}

### Búsquedas objetivo donde aún no aparecemos (${missingTargetKeywords.length})
${
  missingTargetKeywords.length > 0
    ? missingTargetKeywords
        .map(
          (m) =>
            `  - "${m.keyword}" [${geoBadgeLabel(m.geo)}] → \`${m.targetPage}\` (${m.angle})`
        )
        .join('\n')
    : '  - Ya tienes visibilidad inicial en todas las búsquedas objetivo monitorizadas.'
}

### Comparativa rápida: Últimas 24 horas vs Acumulado desde el inicio (${launchDate})
${comparisonRows.map(([label, v24, vAll]) => `- **${label}:** ${v24} *(últimas 24 h)* | **${vAll}** *(acumulado)*`).join('\n')}

### Tráfico por país del visitante (Últimas 24 h vs Acumulado)
${
  countryRows.length > 0
    ? countryRows
        .map(
          (c) =>
            `  - **${c.country}:** **${c.sessions24h}** ses. *(24 h)* · **${c.sessionsAll}** ses. *(acum., ${c.sharePct} % · ${c.engagementRatePct} % interacción · ${c.viewsAll} vistas)*`
        )
        .join('\n')
    : '  - Sin datos de países todavía.'
}

### Tráfico por sección / geografía de la web (Últimas 24 h vs Acumulado)
${
  geoSectionRows.length > 0
    ? geoSectionRows
        .map(
          (s) =>
            `  - **${s.label}:** **${s.views24h}** vistas *(24 h)* · **${s.viewsAll}** vistas *(acum., ${s.sharePct} % · ${s.activePages24h} rutas activas en 24 h)*`
        )
        .join('\n')
    : '  - Sin datos por sección todavía.'
}

### Páginas con tráfico (Últimas 24 h y Acumulado)
${
  pageTrafficRows.length > 0
    ? pageTrafficRows
        .map(
          (p) =>
            `  - \`${p.path}\` (${p.sectionLabel}): **${p.views24h}** vistas *(24 h)* · **${p.viewsAll}** vistas *(acum., ${p.usersAll} usuarios · ${p.avgTimeAll})*`
        )
        .join('\n')
    : '  - Sin páginas registradas todavía.'
}

### Canales (Últimas 24 h y Acumulado)
${(ga4.channels || [])
  .map((c) => {
    const s24 = channel24Map.get(`${c.channel}||${c.sourceMedium}`) || 0;
    return `  - \`${c.channel}\` (${c.sourceMedium}): **${s24}** *(24 h)* · **${c.sessions}** *(acum., ${c.sharePct} % · ${c.engagementRatePct} % interacción · ${c.avgEngagementTime})*`;
  })
  .join('\n')}

### Google Search Console (${project.gscProperty})
- **Último día con datos:** ${gsc_24h.hasData ? `${gsc_24h.date} — ${gsc_24h.clicks} clics · ${gsc_24h.impressions} impresiones · CTR ${gsc_24h.ctrPct} % · Pos ${gsc_24h.avgPosition}` : gsc_24h.windowLabel}
- **Acumulado (${launchDate} – ${date}):** ${gsc.statusMessage}
- **Clics:** ${gsc.clicks != null ? gsc.clicks : 'Procesando'}${prevGsc && prevGsc.clicks != null && gsc.clicks != null ? ` (${gsc.clicks - prevGsc.clicks >= 0 ? '+' : ''}${gsc.clicks - prevGsc.clicks} vs previo)` : ''} | **Impresiones:** ${gsc.impressions != null ? gsc.impressions : 'Procesando'} | **CTR:** ${gsc.ctrPct != null ? `${gsc.ctrPct} %` : 'Procesando'} | **Posición media:** ${gsc.avgPosition != null ? gsc.avgPosition : 'Procesando'}
- **Sitemap:** ${gsc.sitemap.status} (${gsc.sitemap.discoveredUrls} URLs descubiertas${gsc.indexedPages != null ? `, ${gsc.indexedPages} indexadas` : ''})
- **Países en Google (GSC):**
${gsc.topCountries && gsc.topCountries.length > 0 ? gsc.topCountries.slice(0, 8).map((c) => `  - ${c.country} (\`${c.code}\`): ${c.clicks} clics · ${c.impressions} imp · CTR ${c.ctrPct} % · Pos ${c.position}`).join('\n') : '  - Sin desglose por país en GSC todavía.'}
- **Top páginas en Google (GSC):**
${gsc.topPages && gsc.topPages.length > 0 ? gsc.topPages.slice(0, 12).map((p) => `  - \`${p.page}\`: ${p.clicks} clics · ${p.impressions} imp · Pos ${p.position}`).join('\n') : '  - Sin páginas con impresiones en GSC todavía.'}
`;

  const formatRichMd = (str) =>
    escapeHtml(str)
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code style="background:#e2e8f0;padding:1px 5px;border-radius:4px;font-size:0.9em;">$1</code>');

  const html = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8" /></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;line-height:1.55;max-width:780px;margin:0 auto;padding:16px;">
  <div style="background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid ${decision.status === 'monitoreo_estable' ? '#16a34a' : '#d97706'};border-radius:10px;padding:16px 18px;margin-bottom:20px;">
    <h2 style="margin:0 0 12px;font-size:18px;color:#0f172a;">Resumen ejecutivo (sin tecnicismos) — ${escapeHtml(date)}</h2>
    <p style="margin:0 0 6px;"><strong>1. Qué pasó en la web:</strong></p>
    <ul style="margin:0 0 12px;padding-left:20px;">
      <li><strong>Últimas 24 horas (${escapeHtml(ga4_24h.windowLabel)}):</strong> Entraron <strong>${ga4_24h.activeUsers} personas</strong> (<strong>${ga4_24h.sessions} visitas</strong>) y <strong>el ${ga4_24h.engagementRatePct} % interactuó activamente</strong>, pasando una media de <strong>${escapeHtml(ga4_24h.avgEngagementTimeLabel)}</strong>.${quizDone24h || blindDone24h || sharesDone24h ? ` Se completaron <strong>${quizDone24h} tests</strong>, <strong>${blindDone24h} lecturas a ciegas</strong> y se compartió <strong>${sharesDone24h} veces</strong>.` : ''}${bestChannel24h ? ` Canal destacado: <strong>${escapeHtml(bestChannel24h.sourceMedium)}</strong> (${bestChannel24h.engagementRatePct} %).` : ''}</li>
      <li><strong>Acumulado desde el inicio (${escapeHtml(launchDate)}):</strong> Suman <strong>${ga4.activeUsers} personas</strong> (<strong>${ga4.sessions} visitas</strong>${escapeHtml(deltaSessionsTxt)}) con <strong>${ga4.engagementRatePct} % de interacción</strong> y <strong>${escapeHtml(ga4.avgEngagementTimeLabel)}</strong> de media.${quizDoneAll || blindDoneAll || sharesDoneAll ? ` En total van <strong>${quizDoneAll} tests completados</strong>, <strong>${blindDoneAll} lecturas a ciegas</strong> y <strong>${sharesDoneAll} compartidos</strong>.` : ''}</li>
    </ul>
    <p style="margin:0 0 6px;"><strong>2. Geografías (<code>/ar</code> vs <code>/es</code>) y páginas con tráfico:</strong></p>
    <ul style="margin:0 0 12px;padding-left:20px;">
      <li>${formatRichMd(geoNotes.geoInterestSentence)}</li>
      <li><strong>Páginas con tráfico (últimas 24 h):</strong> ${formatRichMd(geoNotes.pages24Sentence)}</li>
      <li><strong>Páginas con más visitas acumuladas:</strong> ${formatRichMd(geoNotes.pagesAllSentence)}</li>
    </ul>
    <p style="margin:0 0 6px;"><strong>3. Búsquedas en Google y oportunidades SEO (${gsc.totalUniqueQueries || topImpressionQueries.length} consultas detectadas):</strong></p>
    <ul style="margin:0 0 12px;padding-left:20px;">
      <li><strong>Google (último día / acumulado):</strong> ${formatRichMd(google24hSentence)} ${formatRichMd(googleAllSentence)}</li>
      <li><strong>En qué búsquedas nos clickean:</strong> ${formatRichMd(geoNotes.clickedSummary)}</li>
      <li><strong>En qué búsquedas más aparecemos:</strong> ${formatRichMd(geoNotes.impressionsSummary)}</li>
      <li><strong>Dónde podemos aparecer mejor trabajando el SEO:</strong> ${formatRichMd(geoNotes.seoOpportunitySummary)}</li>
      <li><strong>Asistentes de IA:</strong> ${formatRichMd(aiSentence)}</li>
    </ul>
    <p style="margin:0 0 6px;"><strong>4. Qué hay que hacer hoy:</strong> ${escapeHtml(verdictHeading)}</p>
    ${
      decision.recommendations.length > 0
        ? `<ol style="margin:0;padding-left:20px;">${decision.recommendations
            .map((r) => `<li><strong>${escapeHtml(r.title)}:</strong> ${escapeHtml(r.detail)}</li>`)
            .join('')}</ol>`
        : '<p style="margin:0;color:#15803d;"><strong>Todo en orden.</strong> No hace falta aplicar cambios hoy; seguimos monitoreando.</p>'
    }
  </div>

  <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;" />

  <h3 style="margin:0 0 6px;font-size:15px;color:#334155;">Anexo técnico — ${escapeHtml(project.name || 'PolitiFácil Internacional')} (${escapeHtml(date)})</h3>
  <p style="margin:0 0 14px;font-size:13px;color:#475569;">${escapeHtml(project.siteUrl)} · ${daysToElection != null && daysToElection > 0 ? `Faltan ${daysToElection} días para el 29-N` : 'Portal Internacional (ES + AR)'} · ${escapeHtml(entry.dateRangeNote)}</p>

  <h4 style="margin:0 0 8px;font-size:14px;color:#1e293b;">Comparativa directa /ar (Argentina) vs /es (España)</h4>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
    <thead>
      <tr style="background:#f1f5f9;">
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Indicador</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">🇦🇷 Argentina (/ar)</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">🇪🇸 España (/es)</th>
      </tr>
    </thead>
    <tbody>
      <tr><td style="padding:7px 8px;border:1px solid #e2e8f0;">Vistas web en sección (24 h)</td><td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;font-weight:600;">${arCmp.views24h}</td><td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;font-weight:600;">${esCmp.views24h}</td></tr>
      <tr><td style="padding:7px 8px;border:1px solid #e2e8f0;">Vistas web en sección (Acumulado)</td><td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${arCmp.viewsAll}</td><td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${esCmp.viewsAll}</td></tr>
      <tr><td style="padding:7px 8px;border:1px solid #e2e8f0;">Sesiones desde el país (24 h / Acum.)</td><td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${arCmp.countrySessions24h} / ${arCmp.countrySessionsAll}</td><td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${esCmp.countrySessions24h} / ${esCmp.countrySessionsAll}</td></tr>
      <tr><td style="padding:7px 8px;border:1px solid #e2e8f0;">Impresiones en Google (GSC)</td><td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;font-weight:600;">${arCmp.gscImpressions}</td><td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;font-weight:600;">${esCmp.gscImpressions}</td></tr>
      <tr><td style="padding:7px 8px;border:1px solid #e2e8f0;">Clics en Google (GSC)</td><td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;font-weight:600;">${arCmp.gscClicks}</td><td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;font-weight:600;">${esCmp.gscClicks}</td></tr>
      <tr><td style="padding:7px 8px;border:1px solid #e2e8f0;">CTR / Posición media (GSC)</td><td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${arCmp.gscCtrPct} % · Pos ${arCmp.gscAvgPos != null ? arCmp.gscAvgPos : '—'}</td><td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${esCmp.gscCtrPct} % · Pos ${esCmp.gscAvgPos != null ? esCmp.gscAvgPos : '—'}</td></tr>
    </tbody>
  </table>

  <h4 style="margin:0 0 8px;font-size:14px;color:#1e293b;">Búsquedas en Google donde nos clickean (${clickedQueries.length})</h4>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
    <thead>
      <tr style="background:#f1f5f9;">
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Búsqueda</th>
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Geo</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Clics</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Imp.</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">CTR</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Pos.</th>
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Página</th>
      </tr>
    </thead>
    <tbody>
      ${
        clickedQueries.length > 0
          ? clickedQueries
              .map(
                (q) => `<tr>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;"><strong>${escapeHtml(q.query)}</strong></td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;">${escapeHtml(geoBadgeLabel(q.geo))}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;font-weight:600;">${q.clicks}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${q.impressions}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${q.ctrPct} %</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${q.position != null ? q.position : '—'}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;"><code>${escapeHtml(q.page || '—')}</code></td>
          </tr>`
              )
              .join('')
          : '<tr><td colspan="7" style="padding:8px;border:1px solid #e2e8f0;color:#64748b;">Todavía no hay clics registrados por consulta individual.</td></tr>'
      }
    </tbody>
  </table>

  <h4 style="margin:0 0 8px;font-size:14px;color:#1e293b;">Búsquedas en Google donde más aparecemos (Top ${topImpressionQueries.length} de ${gsc.totalUniqueQueries || topImpressionQueries.length})</h4>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
    <thead>
      <tr style="background:#f1f5f9;">
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Búsqueda</th>
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Geo</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Imp.</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Clics</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">CTR</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Pos.</th>
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Página</th>
      </tr>
    </thead>
    <tbody>
      ${
        topImpressionQueries.length > 0
          ? topImpressionQueries
              .map(
                (q) => `<tr>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;">${escapeHtml(q.query)}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;">${escapeHtml(geoBadgeLabel(q.geo))}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;font-weight:600;">${q.impressions}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${q.clicks}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${q.ctrPct} %</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${q.position != null ? q.position : '—'}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;"><code>${escapeHtml(q.page || '—')}</code></td>
          </tr>`
              )
              .join('')
          : '<tr><td colspan="7" style="padding:8px;border:1px solid #e2e8f0;color:#64748b;">Sin consultas consolidadas todavía.</td></tr>'
      }
    </tbody>
  </table>

  <h4 style="margin:0 0 8px;font-size:14px;color:#1e293b;">Oportunidades SEO: dónde podemos subir o captar clics (${seoOpportunities.length})</h4>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
    <thead>
      <tr style="background:#f1f5f9;">
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Búsqueda</th>
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Geo</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Imp.</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Pos.</th>
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Página</th>
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Cómo aprovecharla</th>
      </tr>
    </thead>
    <tbody>
      ${
        seoOpportunities.length > 0
          ? seoOpportunities
              .map(
                (o) => `<tr>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;"><strong>${escapeHtml(o.query)}</strong></td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;">${escapeHtml(geoBadgeLabel(o.geo))}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${o.impressions}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;font-weight:600;">${o.position != null ? o.position : '—'}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;"><code>${escapeHtml(o.page)}</code></td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;"><strong>${escapeHtml(o.opportunityType)}:</strong> ${escapeHtml(o.action)}</td>
          </tr>`
              )
              .join('')
          : '<tr><td colspan="6" style="padding:8px;border:1px solid #e2e8f0;color:#64748b;">Sin oportunidades detectadas todavía.</td></tr>'
      }
    </tbody>
  </table>

  <h4 style="margin:0 0 8px;font-size:14px;color:#1e293b;">Búsquedas objetivo donde aún no aparecemos (${missingTargetKeywords.length})</h4>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
    <thead>
      <tr style="background:#f1f5f9;">
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Búsqueda objetivo</th>
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Geo</th>
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Página a trabajar</th>
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Enfoque SEO</th>
      </tr>
    </thead>
    <tbody>
      ${
        missingTargetKeywords.length > 0
          ? missingTargetKeywords
              .map(
                (m) => `<tr>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;"><strong>${escapeHtml(m.keyword)}</strong></td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;">${escapeHtml(geoBadgeLabel(m.geo))}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;"><code>${escapeHtml(m.targetPage)}</code></td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;">${escapeHtml(m.angle)}</td>
          </tr>`
              )
              .join('')
          : '<tr><td colspan="4" style="padding:8px;border:1px solid #e2e8f0;color:#15803d;">Ya apareces en todas las búsquedas objetivo monitorizadas.</td></tr>'
      }
    </tbody>
  </table>

  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
    <thead>
      <tr style="background:#f1f5f9;">
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Métrica</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Últimas 24 horas</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Acumulado (desde ${escapeHtml(launchDate)})</th>
      </tr>
    </thead>
    <tbody>
      ${comparisonRows
        .map(
          ([label, v24, vAll]) => `<tr>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;">${escapeHtml(label)}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;font-weight:600;">${escapeHtml(String(v24))}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${escapeHtml(String(vAll))}</td>
          </tr>`
        )
        .join('')}
    </tbody>
  </table>

  <h4 style="margin:0 0 8px;font-size:14px;color:#1e293b;">Tráfico por país del visitante (Últimas 24 h vs Acumulado)</h4>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
    <thead>
      <tr style="background:#f1f5f9;">
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">País</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Sesiones (24h)</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Sesiones (Acum.)</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Cuota</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">% Interacción</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Vistas (Acum.)</th>
      </tr>
    </thead>
    <tbody>
      ${
        countryRows.length > 0
          ? countryRows
              .map(
                (c) => `<tr>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;"><strong>${escapeHtml(c.country)}</strong></td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;font-weight:600;">${c.sessions24h}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${c.sessionsAll}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${c.sharePct} %</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${c.engagementRatePct} %</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${c.viewsAll}</td>
          </tr>`
              )
              .join('')
          : '<tr><td colspan="6" style="padding:8px;border:1px solid #e2e8f0;color:#64748b;">Sin datos de países todavía.</td></tr>'
      }
    </tbody>
  </table>

  <h4 style="margin:0 0 8px;font-size:14px;color:#1e293b;">Tráfico por sección / geografía de la web (Últimas 24 h vs Acumulado)</h4>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
    <thead>
      <tr style="background:#f1f5f9;">
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Sección / Geografía</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Vistas (24h)</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Vistas (Acum.)</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Cuota</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Rutas activas (24h)</th>
      </tr>
    </thead>
    <tbody>
      ${
        geoSectionRows.length > 0
          ? geoSectionRows
              .map(
                (s) => `<tr>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;"><strong>${escapeHtml(s.label)}</strong></td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;font-weight:600;">${s.views24h}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${s.viewsAll}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${s.sharePct} %</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${s.activePages24h}</td>
          </tr>`
              )
              .join('')
          : '<tr><td colspan="5" style="padding:8px;border:1px solid #e2e8f0;color:#64748b;">Sin datos por sección todavía.</td></tr>'
      }
    </tbody>
  </table>

  <h4 style="margin:0 0 8px;font-size:14px;color:#1e293b;">Páginas con tráfico (Últimas 24 h y Acumulado)</h4>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
    <thead>
      <tr style="background:#f1f5f9;">
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Ruta</th>
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Sección</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Vistas (24h)</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Vistas (Acum.)</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Usuarios</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Tiempo</th>
      </tr>
    </thead>
    <tbody>
      ${
        pageTrafficRows.length > 0
          ? pageTrafficRows
              .map(
                (p) => `<tr>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;"><code>${escapeHtml(p.path)}</code></td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;">${escapeHtml(p.sectionLabel)}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;font-weight:600;">${p.views24h}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${p.viewsAll}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${p.usersAll}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${escapeHtml(p.avgTimeAll)}</td>
          </tr>`
              )
              .join('')
          : '<tr><td colspan="6" style="padding:8px;border:1px solid #e2e8f0;color:#64748b;">Sin páginas con visitas registradas todavía.</td></tr>'
      }
    </tbody>
  </table>

  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
    <thead>
      <tr style="background:#f1f5f9;">
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Canal</th>
        <th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Fuente / Medio</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Sesiones (24h)</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Sesiones (Acum.)</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">% Interacción</th>
        <th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Tiempo</th>
      </tr>
    </thead>
    <tbody>
      ${(ga4.channels || [])
        .map((c) => {
          const s24 = channel24Map.get(`${c.channel}||${c.sourceMedium}`) || 0;
          return `<tr>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;">${escapeHtml(c.channel)}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;"><code>${escapeHtml(c.sourceMedium)}</code></td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;font-weight:600;">${s24}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${c.sessions}</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${c.engagementRatePct} %</td>
            <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;">${escapeHtml(c.avgEngagementTime)}</td>
          </tr>`;
        })
        .join('')}
    </tbody>
  </table>

  <p style="font-size:13px;color:#334155;"><strong>Search Console:</strong> Último día: ${escapeHtml(gsc24Label)} · Acumulado: Clics: ${gsc.clicks != null ? gsc.clicks : 'Procesando'} · Impresiones: ${gsc.impressions != null ? gsc.impressions : 'Procesando'} · CTR: ${gsc.ctrPct != null ? `${gsc.ctrPct} %` : 'Procesando'} · Sitemap: ${escapeHtml(gsc.sitemap.status)} (${gsc.sitemap.discoveredUrls} URLs${gsc.indexedPages != null ? `, ${gsc.indexedPages} indexadas` : ''}).${gsc.topCountries && gsc.topCountries.length > 0 ? ` Países GSC: ${gsc.topCountries.slice(0, 5).map((c) => `${escapeHtml(c.country)} (${c.impressions} imp / ${c.clicks} clics)`).join(' · ')}.` : ''}</p>
</body>
</html>`;

  return { md, html };
}

function writeGithubOutput(shouldSend, reportDate) {
  if (!process.env.GITHUB_OUTPUT) return;
  fs.appendFileSync(
    process.env.GITHUB_OUTPUT,
    `should_send=${shouldSend ? 'true' : 'false'}\nreport_date=${reportDate}\n`,
    'utf8'
  );
}

async function main() {
  if (!fs.existsSync(HISTORY_PATH)) {
    throw new Error(`No existe ${HISTORY_PATH}`);
  }

  const history = JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf8'));
  const project = history.project || {};
  const entries = Array.isArray(history.entries) ? history.entries.slice() : [];
  const todayMadrid = getMadridDate(0);
  const yesterdayMadrid = getMadridDate(-1);
  const launchDate = process.env.LAUNCH_DATE || project.launchDate || '2026-11-17';

  if (process.env.SKIP_IF_TODAY_EXISTS === 'true' && entries.some((e) => e.date === todayMadrid)) {
    console.log(`REPORTE DEL DÍA ${todayMadrid} YA EXISTE; SE OMITE ENVÍO DUPLICADO.`);
    writeGithubOutput(false, todayMadrid);
    return;
  }

  const propertyId = process.env.GA4_PROPERTY_ID || project.ga4PropertyId || '564800083';
  const siteUrl = process.env.GSC_SITE_URL || project.gscProperty || 'https://politifacil.com/';

  const creds = loadServiceAccountCredentials();
  const token = await getGoogleAccessToken(creds);

  const [ga4, ga4Last24h, gsc, gscLast24h] = await Promise.all([
    fetchGa4Metrics(propertyId, token, launchDate, todayMadrid),
    fetchGa4Last24h(propertyId, token, yesterdayMadrid, todayMadrid),
    fetchGscMetrics(siteUrl, token, launchDate, todayMadrid, project.expectedSitemapUrls || 40),
    fetchGscLast24h(siteUrl, token, todayMadrid),
  ]);

  const prevEntry =
    entries
      .filter((e) => e.date !== todayMadrid)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .pop() || null;

  const decision = evaluateDailyDecision(ga4, gsc, prevEntry, project, todayMadrid, ga4Last24h);

  const newEntry = {
    date: todayMadrid,
    checkedAt: getMadridIsoNow(),
    dateRangeNote: `24h (${ga4Last24h.windowLabel}) · Acumulado (${launchDate} – ${todayMadrid})`,
    ga4,
    ga4Last24h,
    gsc,
    gscLast24h,
    decision,
  };

  const existingIdx = entries.findIndex((e) => e.date === todayMadrid);
  if (existingIdx >= 0) {
    entries[existingIdx] = newEntry;
  } else {
    entries.push(newEntry);
  }
  entries.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  history.entries = entries;

  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  fs.writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2) + '\n', 'utf8');

  execFileSync(process.execPath, [DASHBOARD_SCRIPT], { stdio: 'inherit' });

  const { md, html } = buildEmailReports(newEntry, prevEntry, project);
  fs.writeFileSync(EMAIL_MD_PATH, md, 'utf8');
  fs.writeFileSync(EMAIL_HTML_PATH, html, 'utf8');

  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n', 'utf8');
  }

  writeGithubOutput(true, todayMadrid);

  console.log('CLOUD SEO/GEO REPORT COMPLETADO:', {
    date: todayMadrid,
    sessionsLast24h: ga4Last24h.sessions,
    sessionsCumulative: ga4.sessions,
    organicSearchSessions: ga4.organicSearchSessions,
    aiReferralSessions: ga4.aiReferralSessions,
    gscStatus: gsc.status,
    decisionStatus: decision.status,
  });
}

if (require.main === module) {
  main().catch((err) => {
    console.error('ERROR EN REPORTE CLOUD SEO/GEO:', err.message || err);
    process.exit(1);
  });
}

module.exports = {
  SEO_TARGET_KEYWORDS,
  classifyGeoSection,
  classifyGscPageGeo,
  classifyQueryGeo,
  aggregateGeoSections,
  buildGscQueryInsights,
  formatGa4Country,
  formatGscCountry,
  evaluateDailyDecision,
  buildEmailReports,
};
