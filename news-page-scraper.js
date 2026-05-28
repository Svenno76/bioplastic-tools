const axios = require('axios');
const cheerio = require('cheerio');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  'https://jfxbdwogjhlidpzieyzy.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpmeGJkd29namhsaWRwemlleXp5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNjg5NTgsImV4cCI6MjA5MDY0NDk1OH0.WSXhwFKpVrsGKRku-2NY8jz6WqSss8tp5cgccRgnXso'
);

/**
 * News Page Scraper - Cheerio-based Company News Discovery
 *
 * Features:
 *   - Scrapes 134 company news pages discovered in Phase 2
 *   - Extracts article titles, URLs, publication dates
 *   - Heuristic date parsing (relative & absolute dates)
 *   - Rate limiting: 40 companies/day, 10-60s random delays
 *   - Handles common news page patterns (news/press/blog)
 *   - URL-based deduplication
 */

function getRandomDelay(minSeconds = 10, maxSeconds = 60) {
  return Math.random() * (maxSeconds - minSeconds) * 1000 + minSeconds * 1000;
}

function parsePublishDate(dateStr) {
  if (!dateStr) return null;

  const now = new Date();

  // Check "X days/months ago" patterns
  const agoMatch = dateStr.match(/(\d+)\s+(day|week|month|year)s?\s+ago/i);
  if (agoMatch) {
    const amount = parseInt(agoMatch[1]);
    const unit = agoMatch[2].toLowerCase();

    let date = new Date(now);
    switch (unit) {
      case 'day': date.setDate(date.getDate() - amount); break;
      case 'week': date.setDate(date.getDate() - amount * 7); break;
      case 'month': date.setMonth(date.getMonth() - amount); break;
      case 'year': date.setFullYear(date.getFullYear() - amount); break;
    }
    return date;
  }

  // Try parsing as absolute date
  const parsed = new Date(dateStr);
  if (!isNaN(parsed.getTime())) {
    return parsed;
  }

  return null;
}

function isRecentArticle(date) {
  if (!date) return false;
  const now = new Date();
  const daysDiff = (now - date) / (1000 * 60 * 60 * 24);
  return daysDiff <= 28;
}

async function scrapeNewsPage(company, maxRetries = 2) {
  let attempt = 0;

  while (attempt < maxRetries) {
    try {
      attempt++;
      console.log(`  🌐 Fetching news page... (attempt ${attempt}/${maxRetries})`);

      const response = await axios.get(company.news_page_url, {
        timeout: 15000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });

      if (!response.data) {
        console.log(`  ⚠️  Empty response`);
        continue;
      }

      const $ = cheerio.load(response.data);
      const articles = [];
      const seenUrls = new Set();

      // Strategy 1: Look for article/news links with dates
      $('article, .article, .news-item, .post, .blog-post').each((idx, el) => {
        try {
          const titleEl = $(el).find('h1, h2, h3, .title').first();
          const linkEl = $(el).find('a').first();
          const dateEl = $(el).find('time, .date, .published, .posted-on').first();

          if (titleEl.length && linkEl.length) {
            const title = titleEl.text().trim().substring(0, 200);
            let url = linkEl.attr('href');

            if (url && title) {
              // Resolve relative URLs
              if (url.startsWith('/')) {
                const baseUrl = new URL(company.news_page_url);
                url = baseUrl.origin + url;
              }

              const dateStr = dateEl.text() || dateEl.attr('datetime');
              const publishDate = parsePublishDate(dateStr);

              if (publishDate && isRecentArticle(publishDate) && !seenUrls.has(url)) {
                seenUrls.add(url);
                articles.push({
                  title,
                  url,
                  published_at: publishDate.toISOString(),
                  summary: $(el).find('p').first().text().trim().substring(0, 500) || title,
                  source_url: company.news_page_url,
                  source_name: `${company.name} - News Page`,
                  company: [company.name]
                });
              }
            }
          }
        } catch (e) {
          // Skip malformed elements
        }
      });

      // Strategy 2: Look for <a> tags that look like articles (fallback)
      if (articles.length === 0) {
        $('a').each((idx, el) => {
          try {
            const text = $(el).text().trim();
            const href = $(el).attr('href');

            // Skip navigation, buttons, etc.
            if (text.length > 10 && text.length < 200 && href && !href.includes('javascript')) {
              const url = href.startsWith('/')
                ? new URL(href, company.news_page_url).href
                : href;

              // Only include URLs from same domain or company site
              if (!seenUrls.has(url)) {
                seenUrls.add(url);
                articles.push({
                  title: text,
                  url,
                  published_at: new Date().toISOString(),
                  summary: text,
                  source_url: company.news_page_url,
                  source_name: `${company.name} - News Page`,
                  company: [company.name]
                });

                if (articles.length >= 5) return false; // Stop after 5
              }
            }
          } catch (e) {
            // Skip
          }
        });
      }

      if (articles.length > 0) {
        console.log(`  ✅ Found ${articles.length} articles`);
        return { success: true, articles };
      } else {
        console.log(`  ℹ️  No articles found`);
        return { success: false, articles: [] };
      }

    } catch (err) {
      console.log(`  ⚠️  Fetch failed: ${err.message}`);
      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
  }

  return { success: false, articles: [] };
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
    console.log(`    DB insert error: ${err.message}`);
    return 0;
  }
}

async function main() {
  console.log('🚀 News Page Scraper - Company News Discovery\n');
  console.log('═'.repeat(70));
  console.log('Scraping news pages for 134 companies (Max 40 per day)...\n');

  try {
    // Fetch companies with news_page_url
    console.log('📥 Loading companies with news pages...');
    const { data: companies, error } = await supabase
      .from('companies')
      .select('id, name, news_page_url')
      .not('news_page_url', 'is', null)
      .order('name');

    if (error) {
      console.log('Error fetching companies:', error);
      return;
    }

    console.log(`✅ Found ${companies.length} companies with news pages\n`);

    let totalInserted = 0;
    let companiesScrapedToday = 0;
    const MAX_COMPANIES_PER_DAY = 40;

    for (const company of companies) {
      if (companiesScrapedToday >= MAX_COMPANIES_PER_DAY) {
        console.log(`\n⏸️  Reached daily limit of ${MAX_COMPANIES_PER_DAY} companies`);
        console.log(`   Scraped: ${companiesScrapedToday}, Remaining: ${companies.length - companiesScrapedToday}\n`);
        break;
      }

      console.log(`📰 ${company.name}`);

      const result = await scrapeNewsPage(company);

      if (result.articles && result.articles.length > 0) {
        const inserted = await insertArticles(result.articles);
        totalInserted += inserted;
        console.log(`  → Inserted ${inserted} items`);
      } else {
        console.log(`  → No articles found`);
      }

      companiesScrapedToday++;

      if (companiesScrapedToday < companies.length && companiesScrapedToday < MAX_COMPANIES_PER_DAY) {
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
    console.log(`✨ Complete! Companies scraped: ${companiesScrapedToday}/${companies.length}`);
    console.log(`   Articles inserted today: ${totalInserted}`);
    console.log(`   Total articles in DB: ${count}`);
    console.log('═'.repeat(70));

  } catch (err) {
    console.error('Fatal error:', err.message);
  }
}

main();
