// smoke-test-scraper.js
// Phase 3, Plan 03: 10-company sample run + Phase 4 contract verification
// Run: node smoke-test-scraper.js
const { chromium } = require('playwright');
const { createClient } = require('@supabase/supabase-js');
const { default: pLimit } = require('p-limit');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: '/home/sven/Claude/.env.local' });

const {
  processCompany,
  CONCURRENCY,
  DELAY_BETWEEN_COMPANIES_MS,
  FRESHNESS_CUTOFF_DAYS
} = require('./scrape-news-articles');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const SUCCESS_THRESHOLD = 5;       // >=5 of 10 must yield >=1 article (must_haves)
const SAMPLE_RSS = 5;
const SAMPLE_DOM = 4;
const SAMPLE_NOT_FOUND = 1;

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function pickSample() {
  // 5 RSS-equipped companies
  const { data: rssCompanies, error: e1 } = await supabase
    .from('companies')
    .select('id, name, url, news_page_url, rss_feed_url, discovery_status')
    .not('rss_feed_url', 'is', null)
    .order('name').limit(SAMPLE_RSS);
  if (e1) throw new Error('Sample RSS query: ' + e1.message);

  // 4 DOM-only companies (news_page_url present, rss_feed_url null)
  const { data: domCompanies, error: e2 } = await supabase
    .from('companies')
    .select('id, name, url, news_page_url, rss_feed_url, discovery_status')
    .not('news_page_url', 'is', null)
    .is('rss_feed_url', null)
    .order('name').limit(SAMPLE_DOM);
  if (e2) throw new Error('Sample DOM query: ' + e2.message);

  // 1 not_found company (Google News fallback)
  const { data: nfCompanies, error: e3 } = await supabase
    .from('companies')
    .select('id, name, url, news_page_url, rss_feed_url, discovery_status')
    .eq('discovery_status', 'not_found')
    .order('name').limit(SAMPLE_NOT_FOUND);
  if (e3) throw new Error('Sample not_found query: ' + e3.message);

  return [...(rssCompanies || []), ...(domCompanies || []), ...(nfCompanies || [])];
}

async function runSample(sample) {
  console.log(`\n=== Phase 3 smoke test: ${sample.length} companies ===\n`);
  console.log(`  Concurrency: ${CONCURRENCY}, Delay: ${DELAY_BETWEEN_COMPANIES_MS}ms, Freshness cutoff: ${FRESHNESS_CUTOFF_DAYS} days\n`);
  const browser = await chromium.launch({ headless: true });
  const limit = pLimit(CONCURRENCY);
  const googleNewsErrorCounter = { consecutive: 0 };
  const runStartIso = new Date().toISOString();
  const results = [];
  try {
    await Promise.all(sample.map(c => limit(async () => {
      const r = await processCompany(browser, c, googleNewsErrorCounter);
      results.push(r);
      await sleep(DELAY_BETWEEN_COMPANIES_MS);
    })));
  } finally {
    await browser.close();
  }
  return { results, runStartIso };
}

async function verifyPhase4Contract(sample, runStartIso) {
  // Confirm rows exist with change_status='new' for sample companies inserted in this run
  const sampleNames = sample.map(c => c.name);
  const { data: newRows, error: e1 } = await supabase
    .from('news')
    .select('id, source_name, change_status, published_at, created_at')
    .in('source_name', sampleNames)
    .gte('created_at', runStartIso);
  if (e1) throw new Error('Phase 4 verify (new): ' + e1.message);

  const newCount = (newRows || []).filter(r => r.change_status === 'new').length;
  const unchangedCount = (newRows || []).filter(r => r.change_status === 'unchanged').length;

  // Audit: any 'unchanged' row should be older than FRESHNESS_CUTOFF_DAYS
  const now = Date.now();
  const cutoffMs = FRESHNESS_CUTOFF_DAYS * 86400000;
  let freshnessViolations = 0;
  for (const row of newRows || []) {
    if (row.change_status === 'unchanged' && row.published_at) {
      const age = now - new Date(row.published_at).getTime();
      if (age < cutoffMs) freshnessViolations++;
    }
  }
  return { newCount, unchangedCount, totalInRun: (newRows || []).length, freshnessViolations };
}

async function main() {
  const sample = await pickSample();
  if (sample.length < 6) {
    console.error(`Sample too small: only ${sample.length} companies available. Aborting.`);
    process.exit(1);
  }
  console.log(`Sample selected (${sample.length} companies):`);
  for (const c of sample) console.log(`  - ${c.name} [${c.rss_feed_url ? 'RSS' : c.news_page_url ? 'DOM' : 'NOT_FOUND'}]`);

  const { results, runStartIso } = await runSample(sample);
  const phase4 = await verifyPhase4Contract(sample, runStartIso);

  const companiesWithArticles = results.filter(r => r.inserted > 0).length;
  const tierTotals = {
    rss: results.reduce((s, r) => s + r.rss_count, 0),
    dom: results.reduce((s, r) => s + r.dom_count, 0),
    google_news: results.reduce((s, r) => s + r.google_news_count, 0)
  };

  const report = {
    timestamp: new Date().toISOString(),
    run_start: runStartIso,
    sample_size: sample.length,
    sample_breakdown: {
      rss: sample.filter(c => c.rss_feed_url).length,
      dom: sample.filter(c => c.news_page_url && !c.rss_feed_url).length,
      not_found: sample.filter(c => c.discovery_status === 'not_found').length
    },
    companies_with_articles: companiesWithArticles,
    success_threshold: SUCCESS_THRESHOLD,
    success: companiesWithArticles >= SUCCESS_THRESHOLD,
    tier_totals: tierTotals,
    phase4_contract: {
      rows_with_change_status_new: phase4.newCount,
      rows_with_change_status_unchanged: phase4.unchangedCount,
      total_inserted_in_run: phase4.totalInRun,
      freshness_cutoff_days: FRESHNESS_CUTOFF_DAYS,
      freshness_violations: phase4.freshnessViolations
    },
    per_company: results
  };

  const outDir = '.planning/phases/03-daily-article-scraper';
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'coverage-report-articles.json'), JSON.stringify(report, null, 2));

  console.log('\n=== Coverage Report ===');
  console.log(`Sample:                  ${sample.length}`);
  console.log(`Companies w/ articles:   ${companiesWithArticles} / ${sample.length}`);
  console.log(`Success threshold:       ${SUCCESS_THRESHOLD}`);
  console.log(`Success:                 ${report.success ? 'YES' : 'NO'}`);
  console.log(`Tier -- RSS:              ${tierTotals.rss}`);
  console.log(`Tier -- DOM:              ${tierTotals.dom}`);
  console.log(`Tier -- Google News:      ${tierTotals.google_news}`);
  console.log(`Phase 4 -- change_status='new':       ${phase4.newCount}`);
  console.log(`Phase 4 -- change_status='unchanged': ${phase4.unchangedCount}`);
  console.log(`Freshness violations:    ${phase4.freshnessViolations} (must be 0)`);
  console.log(`Report:                  ${outDir}/coverage-report-articles.json`);

  if (!report.success) {
    console.error('\nFAIL: success threshold not met.');
    process.exit(1);
  }
  if (phase4.freshnessViolations > 0) {
    console.error('\nFAIL: freshness cutoff was violated (a fresh article was marked unchanged).');
    process.exit(1);
  }
}

main().catch(err => { console.error('Fatal:', err); process.exit(1); });
