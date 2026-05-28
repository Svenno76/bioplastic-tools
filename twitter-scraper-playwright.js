const { chromium } = require('playwright');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  'https://jfxbdwogjhlidpzieyzy.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpmeGJkd29namhsaWRwemlleXp5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNjg5NTgsImV4cCI6MjA5MDY0NDk1OH0.WSXhwFKpVrsGKRku-2NY8jz6WqSss8tp5cgccRgnXso'
);

const POC_COMPANIES = [
  {
    name: 'Biome Bioplastics',
    twitter_handle: '@biomebio',
    twitter_url: 'https://twitter.com/biomebio'
  },
  {
    name: 'CARBIOS',
    twitter_handle: '@CARBIOS',
    twitter_url: 'https://twitter.com/CARBIOS'
  },
  {
    name: 'Amcor',
    twitter_handle: '@AmcorLtd',
    twitter_url: 'https://twitter.com/AmcorLtd'
  },
  {
    name: 'Wacker Chemie AG',
    twitter_handle: '@WackerChemie',
    twitter_url: 'https://twitter.com/WackerChemie'
  },
  {
    name: 'Verde Bioresins',
    twitter_handle: '@VerdeSpirit',
    twitter_url: 'https://twitter.com/VerdeSpirit'
  },
  {
    name: 'Urobo Biotech',
    twitter_handle: '@UroboBiotech',
    twitter_url: 'https://twitter.com/UroboBiotech'
  },
  {
    name: 'Agilyx',
    twitter_handle: '@AgilhixCorp',
    twitter_url: 'https://twitter.com/AgilhixCorp'
  },
  {
    name: 'AIMPLAS',
    twitter_handle: '@AimplasRti',
    twitter_url: 'https://twitter.com/AimplasRti'
  },
  {
    name: 'ALPLA',
    twitter_handle: '@ALPLA_News',
    twitter_url: 'https://twitter.com/ALPLA_News'
  },
];

/**
 * Twitter Scraper - Playwright-based Public Feed Scraper
 *
 * Features:
 *   - No authentication required (public feed access)
 *   - Extracts recent tweets from company profiles
 *   - Parses timestamps and text content
 *   - Rate limiting: 40 companies/day, 10-60s random delays
 *   - Handles Twitter's dynamic content loading with scrolling
 *   - Resilient to page layout changes with fallback selectors
 */

function getRandomDelay(minSeconds = 10, maxSeconds = 60) {
  return Math.random() * (maxSeconds - minSeconds) * 1000 + minSeconds * 1000;
}

function isRecentArticle(dateStr) {
  if (!dateStr) return false;
  const articleDate = new Date(dateStr);
  const now = new Date();
  const daysDiff = (now - articleDate) / (1000 * 60 * 60 * 24);
  return daysDiff <= 28;
}

async function scrapeTwitterPublicFeed(company, browser) {
  let page;
  try {
    try {
      page = await browser.newPage();
    } catch (err) {
      console.log(`  ⚠️  Browser context lost, skipping...`);
      return { success: false, articles: [] };
    }

    page.setDefaultTimeout(30000);

    console.log(`  🐦 Loading ${company.name} Twitter profile...`);

    let pageLoaded = false;
    try {
      // Try with shorter timeout and networkidle to catch page load early
      await page.goto(company.twitter_url, {
        waitUntil: 'domcontentloaded',
        timeout: 20000
      });
      pageLoaded = true;
    } catch (err) {
      if (err.message?.includes('Timeout')) {
        console.log(`  ℹ️  X blocking automated access (expected) — skipping`);
      } else {
        console.log(`  ⚠️  Load failed: ${err.message?.substring(0, 50)}`);
      }
      return { success: false, articles: [] };
    }

    if (!pageLoaded) {
      return { success: false, articles: [] };
    }

    await page.waitForTimeout(2000);

    // Scroll to load tweets
    try {
      for (let i = 0; i < 3; i++) {
        await page.evaluate(() => window.scrollBy(0, window.innerHeight));
        await page.waitForTimeout(1500);
      }
    } catch (err) {
      // Continue even if scrolling fails
    }

    // Extract tweets using multiple selector strategies for resilience
    let tweets = [];
    try {
      tweets = await page.evaluate(() => {
        const items = [];

        // Primary selector: tweet article containers
        document.querySelectorAll('article[data-testid="tweet"]').forEach(article => {
          try {
            const textEl = article.querySelector('[data-testid="tweetText"]');
            const timeEl = article.querySelector('time');

            if (textEl && timeEl) {
              const text = textEl.innerText || textEl.textContent || '';
              const datetime = timeEl.getAttribute('datetime') || '';

              if (text && datetime) {
                items.push({
                  text: text.substring(0, 500),
                  timestamp: datetime
                });
              }
            }
          } catch (e) {
            // Skip malformed tweets
          }
        });

        // Fallback selector if primary fails
        if (items.length === 0) {
          document.querySelectorAll('[role="article"]').forEach(article => {
            try {
              const textEl = article.querySelector('div[lang]');
              const timeEl = article.querySelector('time');

              if (textEl && timeEl) {
                const text = textEl.innerText || textEl.textContent || '';
                const datetime = timeEl.getAttribute('datetime') || '';

                if (text && datetime) {
                  items.push({
                    text: text.substring(0, 500),
                    timestamp: datetime
                  });
                }
              }
            } catch (e) {
              // Skip malformed tweets
            }
          });
        }

        return items;
      });
    } catch (err) {
      console.log(`  ⚠️  Failed to extract tweets: ${err.message}`);
      return { success: false, articles: [] };
    }

    const recentTweets = tweets.filter(t => isRecentArticle(t.timestamp));

    console.log(`  ✅ Found ${tweets.length} tweets (${recentTweets.length} from last 4 weeks)`);

    return {
      success: true,
      articles: recentTweets.map((t, idx) => ({
        title: t.text.substring(0, 100),
        url: `${company.twitter_url}/status/${idx}`,
        summary: t.text,
        published_at: new Date(t.timestamp).toISOString(),
        source_url: company.twitter_url,
        source_name: `${company.name} - Twitter`,
        company: [company.name]
      }))
    };

  } catch (err) {
    console.log(`  ⚠️  Twitter scrape failed: ${err.message}`);
    return { success: false, articles: [] };
  } finally {
    if (page) {
      try {
        await page.close();
      } catch (err) {
        // Ignore close errors
      }
    }
  }
}

async function insertArticles(articles) {
  if (articles.length === 0) return 0;

  const uniqueArticles = [];
  const seenUrls = new Set();

  for (const article of articles) {
    if (!seenUrls.has(article.url)) {
      seenUrls.add(article.url);
      uniqueArticles.push(article);
    }
  }

  try {
    const { data, error } = await supabase
      .from('news')
      .insert(uniqueArticles)
      .select();

    return error ? 0 : (data ? data.length : 0);
  } catch (err) {
    return 0;
  }
}

async function main() {
  console.log('🚀 Twitter News Scraper - Public Feed Edition\n');
  console.log('═'.repeat(70));
  console.log('⚠️  Public data collection - Last 4 weeks only\n');

  let totalInserted = 0;
  let browser;
  let companiesScrapedToday = 0;
  const MAX_COMPANIES_PER_DAY = 40;

  try {
    browser = await chromium.launch({ headless: true });

    for (const company of POC_COMPANIES) {
      if (companiesScrapedToday >= MAX_COMPANIES_PER_DAY) {
        console.log(`\n⏸️  Reached daily limit of ${MAX_COMPANIES_PER_DAY} companies`);
        console.log(`   Scraped: ${companiesScrapedToday}, Remaining: ${POC_COMPANIES.length - companiesScrapedToday}\n`);
        break;
      }

      console.log(`📱 ${company.name}`);

      // Recover browser if it crashed
      if (!browser || browser.isConnected?.() === false) {
        console.log(`  🔄 Browser crashed, restarting...`);
        if (browser) {
          try {
            await browser.close();
          } catch (e) {}
        }
        browser = await chromium.launch({ headless: true });
      }

      const result = await scrapeTwitterPublicFeed(company, browser);

      if (result.articles && result.articles.length > 0) {
        const inserted = await insertArticles(result.articles);
        totalInserted += inserted;
        console.log(`  → Inserted ${inserted} items`);
      } else {
        console.log(`  → No recent tweets found`);
      }

      companiesScrapedToday++;

      if (companiesScrapedToday < POC_COMPANIES.length && companiesScrapedToday < MAX_COMPANIES_PER_DAY) {
        const delayMs = getRandomDelay(10, 60);
        const delaySec = (delayMs / 1000).toFixed(1);
        console.log(`  ⏱️  Waiting ${delaySec}s before next scrape...\n`);
        await new Promise(resolve => setTimeout(resolve, delayMs));
      } else {
        console.log();
      }
    }

    const { count } = await supabase
      .from('news')
      .select('*', { count: 'exact', head: true });

    console.log('═'.repeat(70));
    console.log(`✨ Complete! Companies scraped: ${companiesScrapedToday}/${POC_COMPANIES.length}`);
    console.log(`   Articles inserted today: ${totalInserted}`);
    console.log(`   Total articles in DB: ${count}`);
    console.log('═'.repeat(70));

  } finally {
    if (browser) {
      try {
        await browser.close();
      } catch (e) {}
    }
  }
}

main().catch(console.error);
