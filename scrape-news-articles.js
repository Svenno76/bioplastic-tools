// scrape-news-articles.js
// Phase 3: Daily Article Scraper — three-tier extraction (RSS → DOM → Google News)
// Run: node scrape-news-articles.js
// Per 03-RESEARCH.md (HIGH confidence)

const { chromium } = require('playwright');
const { createClient } = require('@supabase/supabase-js');
const { default: pLimit } = require('p-limit');  // ESM bridge — see discover-news-pages.js line 7
const Parser = require('rss-parser');
const cheerio = require('cheerio');
const chrono = require('chrono-node');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: '.env.local' });

// === Constants ===
const USER_AGENT = 'Mozilla/5.0 (Bioplasticsportal-NewsBot/1.0; +https://bioplasticsportal.com)';
const PLAYWRIGHT_TIMEOUT_MS = 12000;
const RSS_TIMEOUT_MS = 10000;
const CONCURRENCY = 4;                       // p-limit cap (CONTEXT)
const DELAY_BETWEEN_COMPANIES_MS = 3000;     // 3s respectful delay (CONTEXT)
const FRESHNESS_CUTOFF_DAYS = 14;            // first-run cutoff for change_status='unchanged'
const SUMMARY_MAX_CHARS = 500;
const FULL_CONTENT_MAX_CHARS = 10000;
const ARTICLE_LIMIT_PER_PAGE = 30;           // cap candidates per news page
const GOOGLE_NEWS_ERROR_LIMIT = 5;           // stop Google News after 5 consecutive errors

// Lazy Supabase client — initialized only when main() runs (not at require time for tests)
let supabase = null;
function getSupabase() {
  if (!supabase) {
    supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );
  }
  return supabase;
}

const rssParser = new Parser({
  timeout: RSS_TIMEOUT_MS,
  headers: { 'User-Agent': USER_AGENT }
});

// === Pure helper functions (exported for tests) ===

function normalizeUrl(rawUrl) {
  if (rawUrl === null || rawUrl === undefined) return null;
  try {
    const u = new URL(rawUrl);
    u.hash = '';
    for (const key of [...u.searchParams.keys()]) {
      if (key.startsWith('utm_') || key === 'ref' || key === 'src' || key === 'fbclid' || key === 'gclid') {
        u.searchParams.delete(key);
      }
    }
    let url = u.toString();
    if (url.endsWith('/')) url = url.slice(0, -1);
    // Force https
    url = url.replace(/^http:\/\//i, 'https://');
    return url;
  } catch {
    return rawUrl; // malformed — return as-is
  }
}

function parseDate(rawDate) {
  if (!rawDate) return null;
  const iso = new Date(rawDate);
  if (!isNaN(iso.getTime())) return iso.toISOString();
  const parsed = chrono.parseDate(rawDate, new Date(), { forwardDate: false });
  if (parsed && !isNaN(parsed.getTime())) return parsed.toISOString();
  return null;
}

function isStale(publishedAtIso, now, cutoffDays) {
  if (!publishedAtIso) return false;
  const pub = new Date(publishedAtIso);
  if (isNaN(pub.getTime())) return false;
  const diffDays = (now.getTime() - pub.getTime()) / 86400000;
  return diffDays > cutoffDays;
}

// Normalized title for dedup: lowercase alphanumeric only, capped at 100 chars
const MIN_TITLE_NORM_LEN = 20; // titles shorter than this after normalization are generic noise
function normalizeTitle(title) {
  return (title || '').toLowerCase().replace(/[^a-z0-9]/g, '').substring(0, 100);
}

// === Tier 1: RSS extraction ===
async function scrapeRssFeed(rssFeedUrl, sourceName) {
  try {
    const feed = await rssParser.parseURL(rssFeedUrl);
    return feed.items.map(item => ({
      title: (item.title || '').trim().slice(0, 500) || null,
      url: normalizeUrl(item.link),
      published_at: parseDate(item.pubDate || item.isoDate),
      summary: (item.contentSnippet || '').slice(0, SUMMARY_MAX_CHARS) || null,
      full_content: (item.content && item.content.length > SUMMARY_MAX_CHARS)
        ? item.content.slice(0, FULL_CONTENT_MAX_CHARS) : null,
      source_url: rssFeedUrl,
      source_name: sourceName,
      company: [sourceName]
    })).filter(a => a.url && a.title);
  } catch {
    return [];
  }
}

// === Tier 2: Playwright + cheerio DOM extraction ===
async function scrapeNewsPageDom(browser, newsPageUrl, sourceName) {
  const page = await browser.newPage({ userAgent: USER_AGENT });
  page.setDefaultTimeout(PLAYWRIGHT_TIMEOUT_MS);
  try {
    await page.goto(newsPageUrl, { waitUntil: 'domcontentloaded', timeout: PLAYWRIGHT_TIMEOUT_MS });
    const html = await page.content();
    const $ = cheerio.load(html);
    const articleRegex = /\/(202[0-9]\/\d{2}|article|post|news\/[a-z]|release|story|press)/i;
    const seen = new Set();
    const results = [];
    $('a[href]').each((_, a) => {
      if (results.length >= ARTICLE_LIMIT_PER_PAGE) return false;
      let href = $(a).attr('href') || '';
      try { href = new URL(href, newsPageUrl).href; } catch { return; }
      if (seen.has(href) || !articleRegex.test(href)) return;
      if (href.includes('#') && !href.includes('/news/')) return;
      seen.add(href);
      const title = ($(a).text() || $(a).attr('aria-label') || '').trim().slice(0, 200);
      if (title.length < 10) return;
      // Date — look for time element in nearest article/li/div ancestor
      const ancestor = $(a).closest('article, li, div').first();
      const timeEl = ancestor.find('time').first();
      const dateStr = timeEl.attr('datetime') || timeEl.text() || null;
      results.push({
        title,
        url: normalizeUrl(href),
        published_at: parseDate(dateStr),
        summary: null,
        full_content: null,
        source_url: newsPageUrl,
        source_name: sourceName,
        company: [sourceName]
      });
    });
    return results.filter(a => a.url && a.title);
  } catch {
    return [];
  } finally {
    await page.close();
  }
}

// === Tier 3: Google News RSS fallback ===
async function scrapeGoogleNewsRss(companyName) {
  const q = encodeURIComponent(`"${companyName}"`);
  const url = `https://news.google.com/rss/search?q=${q}&hl=en-US&gl=US&ceid=US:en`;
  try {
    const feed = await rssParser.parseURL(url);
    return feed.items.map(item => ({
      title: (item.title || '').trim().slice(0, 500) || null,
      // CBMi... links do NOT resolve — store as-is per research
      url: normalizeUrl(item.link),
      published_at: parseDate(item.pubDate || item.isoDate),
      summary: (item.contentSnippet || '').slice(0, SUMMARY_MAX_CHARS) || null,
      full_content: null,
      source_url: url,
      source_name: companyName,
      company: [companyName]
    })).filter(a => a.url && a.title);
  } catch {
    return null; // signal error to caller for circuit breaker
  }
}

// === Insert with first-run freshness cutoff ===
async function insertArticles(articles, sourceName, isFirstRunForCompany) {
  if (articles.length === 0) return { inserted: 0, skipped: 0 };
  const now = new Date();
  // Split into fresh/stale buckets — only matters on first run
  const rows = articles.map(a => {
    const row = { ...a };
    if (isFirstRunForCompany && isStale(a.published_at, now, FRESHNESS_CUTOFF_DAYS)) {
      row.change_status = 'unchanged';
    }
    // Otherwise: omit change_status — DB default 'new' applies
    return row;
  });
  const { data, error } = await getSupabase()
    .from('news')
    .upsert(rows, { onConflict: 'url', ignoreDuplicates: true })
    .select('id');
  if (error) {
    console.error(`  [DB ERR] ${sourceName}: ${error.message}`);
    return { inserted: 0, skipped: 0, error: error.message };
  }
  const inserted = (data || []).length;
  return { inserted, skipped: rows.length - inserted };
}

// === First-run detection ===
async function isFirstRunForCompany(sourceName) {
  const { count, error } = await getSupabase()
    .from('news')
    .select('id', { count: 'exact', head: true })
    .eq('source_name', sourceName);
  if (error) return true; // if we cannot tell, assume first run (safer = more 'unchanged' marks)
  return (count || 0) === 0;
}

// === Fetch existing normalized titles for a company (for title-based dedup) ===
async function fetchExistingTitles(sourceName) {
  const existing = new Set();
  let from = 0;
  while (true) {
    const { data, error } = await getSupabase()
      .from('news')
      .select('title')
      .eq('source_name', sourceName)
      .range(from, from + 999);
    if (error || !data || data.length === 0) break;
    for (const row of data) {
      const n = normalizeTitle(row.title);
      if (n.length >= MIN_TITLE_NORM_LEN) existing.add(n);
    }
    if (data.length < 1000) break;
    from += 1000;
  }
  return existing;
}

// === Process one company ===
async function processCompany(browser, company, googleNewsErrorCounter) {
  const startedAt = Date.now();
  const result = {
    name: company.name,
    rss_count: 0,
    dom_count: 0,
    google_news_count: 0,
    inserted: 0,
    skipped: 0,
    errored: false,
    error: null
  };
  try {
    const firstRun = await isFirstRunForCompany(company.name);
    let articles = [];

    // Tier 1: RSS
    if (company.rss_feed_url) {
      const rssArticles = await scrapeRssFeed(company.rss_feed_url, company.name);
      result.rss_count = rssArticles.length;
      articles.push(...rssArticles);
    }

    // Tier 2: DOM (only if RSS yielded nothing AND we have a news page)
    if (articles.length === 0 && company.news_page_url) {
      const domArticles = await scrapeNewsPageDom(browser, company.news_page_url, company.name);
      result.dom_count = domArticles.length;
      articles.push(...domArticles);
    }

    // Tier 3: Google News fallback (for not_found OR if other tiers were empty)
    const needsFallback = articles.length === 0 || company.discovery_status === 'not_found';
    if (needsFallback && googleNewsErrorCounter.consecutive < GOOGLE_NEWS_ERROR_LIMIT) {
      const gnArticles = await scrapeGoogleNewsRss(company.name);
      if (gnArticles === null) {
        googleNewsErrorCounter.consecutive++;
      } else {
        googleNewsErrorCounter.consecutive = 0;
        result.google_news_count = gnArticles.length;
        articles.push(...gnArticles);
      }
    }

    // Dedupe within batch by URL
    const uniq = new Map();
    for (const a of articles) {
      if (a.url && !uniq.has(a.url)) uniq.set(a.url, a);
    }

    // Title-based dedup: filter out articles whose normalized title already exists for this company
    const existingTitles = await fetchExistingTitles(company.name);
    const titleSeen = new Set(existingTitles);
    const titleFiltered = [];
    let titleDupes = 0;
    for (const a of uniq.values()) {
      const n = normalizeTitle(a.title);
      if (n.length < MIN_TITLE_NORM_LEN || titleSeen.has(n)) {
        titleDupes++;
        continue;
      }
      titleSeen.add(n);
      titleFiltered.push(a);
    }
    result.title_dupes = titleDupes;

    const ins = await insertArticles(titleFiltered, company.name, firstRun);
    result.inserted = ins.inserted;
    result.skipped = ins.skipped;
    if (ins.error) { result.errored = true; result.error = ins.error; }

    const elapsed = Date.now() - startedAt;
    console.log(`  [OK] ${company.name} (${elapsed}ms) RSS=${result.rss_count} DOM=${result.dom_count} GN=${result.google_news_count} → +${result.inserted} new, ${result.skipped} url-dup, ${result.title_dupes} title-dup`);
  } catch (err) {
    result.errored = true;
    result.error = err.message;
    console.error(`  [EXCEPTION] ${company.name}: ${err.message}`);
  }
  return result;
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// === Main ===
async function main() {
  const { data: companies, error } = await getSupabase()
    .from('companies')
    .select('id, name, url, news_page_url, rss_feed_url, discovery_status')
    .or('news_page_url.not.is.null,rss_feed_url.not.is.null,discovery_status.eq.not_found')
    .order('name');

  if (error) {
    console.error('Failed to fetch companies:', error.message);
    process.exit(1);
  }
  if (!companies || companies.length === 0) {
    console.log('No companies eligible for scraping.');
    return;
  }
  console.log(`Scraping ${companies.length} companies (concurrency=${CONCURRENCY}, delay=${DELAY_BETWEEN_COMPANIES_MS}ms)...\n`);

  const browser = await chromium.launch({ headless: true });
  const limit = pLimit(CONCURRENCY);
  const googleNewsErrorCounter = { consecutive: 0 };

  const results = [];
  try {
    await Promise.all(companies.map(c => limit(async () => {
      const r = await processCompany(browser, c, googleNewsErrorCounter);
      results.push(r);
      await sleep(DELAY_BETWEEN_COMPANIES_MS);
    })));
  } finally {
    await browser.close();
  }

  const totals = {
    timestamp: new Date().toISOString(),
    total_companies: results.length,
    rss_articles: results.reduce((s, r) => s + r.rss_count, 0),
    dom_articles: results.reduce((s, r) => s + r.dom_count, 0),
    google_news_articles: results.reduce((s, r) => s + r.google_news_count, 0),
    total_inserted: results.reduce((s, r) => s + r.inserted, 0),
    total_skipped: results.reduce((s, r) => s + r.skipped, 0),
    total_title_dupes: results.reduce((s, r) => s + (r.title_dupes || 0), 0),
    total_errored: results.filter(r => r.errored).length,
    per_company: results
  };

  const outDir = '.planning/phases/03-daily-article-scraper';
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'scrape-results.json'), JSON.stringify(totals, null, 2));

  console.log('\n=== Summary ===');
  console.log(`Companies:        ${totals.total_companies}`);
  console.log(`RSS articles:     ${totals.rss_articles}`);
  console.log(`DOM articles:     ${totals.dom_articles}`);
  console.log(`Google News:      ${totals.google_news_articles}`);
  console.log(`Inserted (new):   ${totals.total_inserted}`);
  console.log(`Skipped (url-dup):${totals.total_skipped}`);
  console.log(`Skipped (title-dup):${totals.total_title_dupes}`);
  console.log(`Errored:          ${totals.total_errored}`);
  console.log(`Report: ${outDir}/scrape-results.json`);
}

// Export pure helpers for tests + integration surface for smoke-test-scraper.js (Plan 03)
module.exports = {
  // Pure helpers (Plan 02 contract — used by scrape-news-articles.test.js)
  normalizeUrl,
  parseDate,
  isStale,
  normalizeTitle,
  MIN_TITLE_NORM_LEN,
  // Tier extractors (Plan 03 sample-mode integration)
  scrapeRssFeed,
  scrapeNewsPageDom,
  scrapeGoogleNewsRss,
  processCompany,
  isFirstRunForCompany,
  // Constants exposed for assertions in smoke test
  FRESHNESS_CUTOFF_DAYS,
  CONCURRENCY,
  DELAY_BETWEEN_COMPANIES_MS
};

// Run when invoked directly
if (require.main === module) {
  main().catch(err => { console.error('Fatal:', err); process.exit(1); });
}
