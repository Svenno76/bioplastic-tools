// Phase 2: News Page Discovery
// Per CONTEXT.md D-01, D-04, D-08, D-10, D-11, D-12, D-14, D-15
// Run: node discover-news-pages.js
const { chromium } = require('playwright');
const { createClient } = require('@supabase/supabase-js');
// p-limit@4 uses ESM->CJS bridge — must destructure .default (see 02-01-SUMMARY deviation note)
const { default: pLimit } = require('p-limit');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: '.env.local' });

// Firecrawl — 3rd-tier fallback (D-04, Q2=A). Skipped gracefully if key absent.
const fcModule = require('firecrawl');
const FirecrawlApp = fcModule.default || fcModule.FirecrawlApp || fcModule;
const FIRECRAWL_API_KEY = process.env.FIRECRAWL_API_KEY || null;

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Heuristic paths to probe before launching Playwright (D-11)
const HEURISTIC_PATHS = [
  '/news', '/press', '/newsroom', '/news-room',
  '/blog', '/press-releases', '/press-release',
  '/media', '/media-centre', '/media-center',
  '/company/news', '/about/news', '/resources/news',
  '/updates', '/insights', '/stories'
];

// Keywords for Playwright nav-link scan fallback
const NAV_KEYWORDS = ['/news', '/press', '/newsroom', '/blog', '/media', '/press-release', '/insight', '/stor'];

const HTTP_TIMEOUT_MS = 5000;
const PAGE_TIMEOUT_MS = 10000;
const CONCURRENCY = 3;
const USER_AGENT = 'Mozilla/5.0 (Bioplasticsportal-NewsBot/1.0; +https://bioplasticsportal.com)';

async function probeHeuristicPaths(baseUrl) {
  for (const p of HEURISTIC_PATHS) {
    let url;
    try { url = new URL(p, baseUrl).href; } catch { continue; }
    try {
      const res = await fetch(url, {
        method: 'HEAD',
        signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
        redirect: 'follow',
        headers: { 'User-Agent': USER_AGENT }
      });
      if (res.ok) return url;
      if (res.status === 405) {
        // Pitfall 2: server rejects HEAD — retry with GET
        const res2 = await fetch(url, {
          method: 'GET',
          signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
          redirect: 'follow',
          headers: { 'User-Agent': USER_AGENT }
        });
        if (res2.ok) return url;
      }
    } catch { /* timeout, DNS, TLS — try next path */ }
  }
  return null;
}

async function findNewsViaPlaywright(browser, baseUrl) {
  const page = await browser.newPage({ userAgent: USER_AGENT });
  page.setDefaultTimeout(PAGE_TIMEOUT_MS);
  try {
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: PAGE_TIMEOUT_MS });
    return await page.evaluate((keywords) => {
      const links = Array.from(document.querySelectorAll('a[href]'));
      for (const link of links) {
        const href = (link.href || '').toLowerCase();
        if (!href || href.startsWith('mailto:') || href.startsWith('tel:')) continue;
        if (keywords.some(k => href.includes(k))) return link.href;
      }
      return null;
    }, NAV_KEYWORDS);
  } catch { return null; }
  finally { await page.close(); }
}

async function findNewsViaFirecrawl(baseUrl) {
  if (!FIRECRAWL_API_KEY) return null;
  try {
    const app = new FirecrawlApp({ apiKey: FIRECRAWL_API_KEY });
    const result = await app.scrapeUrl(baseUrl, { formats: ['html'] });
    if (!result.html) return null;
    const matches = [...result.html.matchAll(/href=["']([^"']*(?:\/news|\/press|\/newsroom|\/blog|\/media|\/press-release|\/insight|\/stor)[^"']*?)["']/gi)];
    if (matches.length > 0) {
      const href = matches[0][1];
      try { return new URL(href, baseUrl).href; } catch { return null; }
    }
    return null;
  } catch { return null; }
}

async function detectNativeRss(browser, newsPageUrl) {
  // D-12: native RSS only. RSS-Bridge generation deferred to Phase 3.
  const page = await browser.newPage({ userAgent: USER_AGENT });
  page.setDefaultTimeout(PAGE_TIMEOUT_MS);
  try {
    await page.goto(newsPageUrl, { waitUntil: 'domcontentloaded', timeout: PAGE_TIMEOUT_MS });
    return await page.evaluate(() => {
      const rssLink = document.querySelector(
        'link[rel="alternate"][type*="rss"], link[rel="alternate"][type*="atom"]'
      );
      if (rssLink && rssLink.href) return rssLink.href;
      const rssAnchor = Array.from(document.querySelectorAll('a[href]'))
        .find(a => /\/(rss|feed|atom)(\.xml)?(\/|$|\?)/i.test(a.href));
      return rssAnchor ? rssAnchor.href : null;
    });
  } catch { return null; }
  finally { await page.close(); }
}

async function processCompany(browser, company) {
  const startedAt = Date.now();
  try {
    // Phase A: heuristic path probing
    let newsPageUrl = await probeHeuristicPaths(company.url);

    // Phase B: Playwright nav-link fallback
    if (!newsPageUrl) newsPageUrl = await findNewsViaPlaywright(browser, company.url);

    // Phase C: Firecrawl fallback for JS-heavy sites (D-04, Q2=A)
    if (!newsPageUrl) newsPageUrl = await findNewsViaFirecrawl(company.url);

    let rssFeedUrl = null;
    if (newsPageUrl) rssFeedUrl = await detectNativeRss(browser, newsPageUrl);

    const status = newsPageUrl ? 'found' : 'not_found'; // D-14

    const { error } = await supabase
      .from('companies')
      .update({ news_page_url: newsPageUrl, rss_feed_url: rssFeedUrl, discovery_status: status })
      .eq('id', company.id); // Pitfall 7: use id, not url

    if (error) {
      console.error(`  [DB ERR] ${company.name}: ${error.message}`);
      return { name: company.name, status: 'error', error: error.message };
    }

    const elapsed = Date.now() - startedAt;
    console.log(`  [${status.toUpperCase()}] ${company.name} (${elapsed}ms) ${newsPageUrl || ''}${rssFeedUrl ? ' [RSS]' : ''}`);
    return { name: company.name, newsPageUrl, rssFeedUrl, status };
  } catch (err) {
    // Leave as 'pending' so re-runs retry. Per D-15.
    console.error(`  [EXCEPTION] ${company.name}: ${err.message}`);
    return { name: company.name, status: 'error', error: err.message };
  }
}

async function main() {
  // D-15: only process pending rows
  const { data: companies, error } = await supabase
    .from('companies')
    .select('id, name, url')
    .eq('discovery_status', 'pending')
    .order('name');

  if (error) { console.error('Failed to fetch companies:', error.message); process.exit(1); }
  if (!companies || companies.length === 0) { console.log('No pending companies -- nothing to do.'); return; }

  console.log(`Processing ${companies.length} pending companies (concurrency=${CONCURRENCY})...\n`);

  const browser = await chromium.launch({ headless: true });
  const limit = pLimit(CONCURRENCY);

  let results;
  try {
    results = await Promise.all(companies.map(c => limit(() => processCompany(browser, c))));
  } finally {
    await browser.close(); // Pitfall 3: always close browser
  }

  const found = results.filter(r => r.status === 'found').length;
  const notFound = results.filter(r => r.status === 'not_found').length;
  const errored = results.filter(r => r.status === 'error').length;
  const total = results.length;
  const percentage = total > 0 ? Math.round((found / total) * 100) : 0;

  console.log(`\n=== Coverage ===`);
  console.log(`Total processed: ${total}`);
  console.log(`Found:           ${found} (${percentage}%)`);
  console.log(`Not found:       ${notFound}`);
  console.log(`Errored:         ${errored} (still 'pending', re-run to retry)`);
  console.log(`Target (D-13):   60% -- ${percentage >= 60 ? 'MET' : 'NOT MET'}`);

  const report = {
    timestamp: new Date().toISOString(),
    total, found, not_found: notFound, errored, percentage,
    target_percentage: 60, target_met: percentage >= 60
  };
  const reportDir = '.planning/phases/02-news-page-discovery';
  fs.mkdirSync(reportDir, { recursive: true });
  fs.writeFileSync(path.join(reportDir, 'coverage-report.json'), JSON.stringify(report, null, 2));
  console.log(`\nReport written: ${reportDir}/coverage-report.json`);
}

main().catch(err => { console.error('Fatal:', err); process.exit(1); });
