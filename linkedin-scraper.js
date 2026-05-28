const { chromium } = require('playwright');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  'https://jfxbdwogjhlidpzieyzy.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpmeGJkd29namhsaWRwemlleXp5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNjg5NTgsImV4cCI6MjA5MDY0NDk1OH0.WSXhwFKpVrsGKRku-2NY8jz6WqSss8tp5cgccRgnXso'
);

// POC Company LinkedIn profiles
const POC_COMPANIES = [
  {
    name: 'Biome Bioplastics',
    linkedin_url: 'https://uk.linkedin.com/company/biome-bioplastics-limited',
    linkedin_id: 'biome-bioplastics-limited'
  },
  {
    name: 'CARBIOS',
    linkedin_url: 'https://www.linkedin.com/company/carbios/',
    linkedin_id: 'carbios'
  },
  {
    name: 'Amcor',
    linkedin_url: 'https://www.linkedin.com/company/amcor/',
    linkedin_id: 'amcor'
  },
  {
    name: 'Wacker Chemie AG',
    linkedin_url: 'https://www.linkedin.com/company/wacker',
    linkedin_id: 'wacker'
  },
  {
    name: 'Verde Bioresins',
    linkedin_url: 'https://www.linkedin.com/company/verdebioresins',
    linkedin_id: 'verdebioresins'
  },
  {
    name: 'Urobo Biotech',
    linkedin_url: 'https://za.linkedin.com/company/urobo-biotech',
    linkedin_id: 'urobo-biotech'
  },
  {
    name: 'Agilyx',
    linkedin_url: 'https://www.linkedin.com/company/agilyx',
    linkedin_id: 'agilyx'
  },
  {
    name: 'AIMPLAS',
    linkedin_url: 'https://www.linkedin.com/company/aimplas/',
    linkedin_id: 'aimplas'
  },
  {
    name: 'ALPLA',
    linkedin_url: 'https://www.linkedin.com/company/alpla/',
    linkedin_id: 'alpla'
  },
];

// Helper: Check if date is recent (last 4 weeks)
function isRecentArticle(dateStr) {
  if (!dateStr) return false;
  
  // Parse LinkedIn date formats: "2 days ago", "3 weeks ago", "5 months ago", etc.
  const match = dateStr.match(/(\d+)\s+(second|minute|hour|day|week|month|year)s?\s+ago/i);
  if (!match) return true; // Assume recent if we can't parse
  
  const [, num, unit] = match;
  const number = parseInt(num);
  
  switch (unit.toLowerCase()) {
    case 'second':
    case 'minute':
    case 'hour':
    case 'day':
      return number <= 28;
    case 'week':
      return number <= 4;
    case 'month':
      return number <= 1;
    default:
      return false;
  }
}

// Scrape LinkedIn company page for posts
async function scrapeLinkeDInCompany(company, browser) {
  let page;
  try {
    page = await browser.newPage();
    page.setDefaultTimeout(30000);
    
    console.log(`  📄 Loading ${company.name} LinkedIn page...`);
    await page.goto(company.linkedin_url, { waitUntil: 'networkidle' });
    
    // Wait for company info to load
    await page.waitForSelector('.org-top-card', { timeout: 5000 }).catch(() => null);
    
    // Scroll to load more posts
    await page.evaluate(() => {
      window.scrollBy(0, window.innerHeight);
    });
    await page.waitForTimeout(2000);
    
    // Extract posts from the page
    const posts = await page.evaluate(() => {
      const postElements = document.querySelectorAll('[data-feed-item-id]');
      const posts = [];
      
      postElements.forEach(el => {
        try {
          // Extract text content
          const textEl = el.querySelector('[data-test-id="post__content__text-snippet"]') ||
                        el.querySelector('[dir="ltr"]');
          const text = textEl?.textContent?.trim() || '';
          
          // Extract timestamp
          const timeEl = el.querySelector('time');
          const timestamp = timeEl?.getAttribute('datetime') || 
                           timeEl?.textContent?.trim() || '';
          
          // Extract link
          const linkEl = el.querySelector('a[href*="/feed/"]') ||
                        el.querySelector('[data-feed-item-id]');
          const link = linkEl?.href || '';
          
          if (text && (timestamp || link)) {
            posts.push({
              title: text.substring(0, 100),
              summary: text,
              timestamp: timestamp,
              link: link,
              text: text
            });
          }
        } catch (err) {
          // Skip individual posts that fail
        }
      });
      
      return posts;
    });
    
    console.log(`  ✅ Found ${posts.length} posts on LinkedIn`);
    
    // Convert to articles
    const articles = posts
      .filter(post => isRecentArticle(post.timestamp))
      .map(post => ({
        title: post.title || 'LinkedIn Post',
        url: post.link || `${company.linkedin_url}/posts/`,
        summary: post.summary,
        published_at: post.timestamp ? new Date().toISOString() : new Date().toISOString(),
        source_url: company.linkedin_url,
        source_name: `${company.name} - LinkedIn`,
        company: [company.name]
      }));
    
    return { success: true, articles, count: articles.length };
    
  } catch (err) {
    console.log(`  ⚠️  Error scraping ${company.name}: ${err.message}`);
    return { success: false, articles: [], count: 0 };
  } finally {
    if (page) await page.close();
  }
}

// Insert articles into database
async function insertArticles(articles) {
  if (articles.length === 0) return 0;
  
  try {
    // Remove duplicates by URL
    const uniqueArticles = [];
    const seenUrls = new Set();
    
    for (const article of articles) {
      if (!seenUrls.has(article.url)) {
        seenUrls.add(article.url);
        uniqueArticles.push(article);
      }
    }
    
    const { data, error } = await supabase
      .from('news')
      .insert(uniqueArticles)
      .select();
    
    if (error) {
      console.error('Insert error:', error.message);
      return 0;
    }
    
    return data ? data.length : 0;
  } catch (err) {
    console.error('Insert failed:', err.message);
    return 0;
  }
}

// Main scraper
async function main() {
  console.log('🚀 LinkedIn News Scraper\n');
  console.log('═'.repeat(70));
  
  let totalArticles = 0;
  let totalInserted = 0;
  let browser;
  
  try {
    // Launch browser
    console.log('🌐 Launching Playwright browser...\n');
    browser = await chromium.launch({ headless: true });
    
    // Scrape each company
    for (const company of POC_COMPANIES) {
      console.log(`📰 ${company.name}`);
      
      const result = await scrapeLinkeDInCompany(company, browser);
      
      if (result.success && result.articles.length > 0) {
        const inserted = await insertArticles(result.articles);
        totalArticles += result.articles.length;
        totalInserted += inserted;
        console.log(`  → Inserted ${inserted} articles\n`);
      } else {
        console.log(`  → No recent articles found\n`);
      }
    }
    
    // Get final database count
    const { count } = await supabase
      .from('news')
      .select('*', { count: 'exact', head: true });
    
    console.log('═'.repeat(70));
    console.log('📊 SUMMARY');
    console.log('═'.repeat(70));
    console.log(`Companies scraped: ${POC_COMPANIES.length}`);
    console.log(`Posts found: ${totalArticles}`);
    console.log(`Articles inserted: ${totalInserted}`);
    console.log(`Total articles in database: ${count}`);
    console.log(`\n✨ LinkedIn scraper complete!\n`);
    
  } catch (err) {
    console.error('Fatal error:', err.message);
  } finally {
    if (browser) await browser.close();
  }
}

main();
