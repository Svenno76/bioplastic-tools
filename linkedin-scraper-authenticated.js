const { chromium } = require('playwright');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  'https://jfxbdwogjhlidpzieyzy.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpmeGJkd29namhsaWRwemlleXp5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNjg5NTgsImV4cCI6MjA5MDY0NDk1OH0.WSXhwFKpVrsGKRku-2NY8jz6WqSss8tp5cgccRgnXso'
);

const POC_COMPANIES = [
  {
    name: 'Biome Bioplastics',
    linkedin_url: 'https://uk.linkedin.com/company/biome-bioplastics-limited'
  },
  {
    name: 'CARBIOS',
    linkedin_url: 'https://www.linkedin.com/company/carbios/'
  },
  {
    name: 'Amcor',
    linkedin_url: 'https://www.linkedin.com/company/amcor/'
  },
  {
    name: 'Wacker Chemie AG',
    linkedin_url: 'https://www.linkedin.com/company/wacker'
  },
  {
    name: 'Verde Bioresins',
    linkedin_url: 'https://www.linkedin.com/company/verdebioresins'
  },
  {
    name: 'Urobo Biotech',
    linkedin_url: 'https://za.linkedin.com/company/urobo-biotech'
  },
  {
    name: 'Agilyx',
    linkedin_url: 'https://www.linkedin.com/company/agilyx'
  },
  {
    name: 'AIMPLAS',
    linkedin_url: 'https://www.linkedin.com/company/aimplas/'
  },
  {
    name: 'ALPLA',
    linkedin_url: 'https://www.linkedin.com/company/alpla/'
  },
];

/**
 * LinkedIn Scraper - Two Implementation Modes with Rate Limiting
 *
 * Mode 1: AUTHENTICATED (requires LinkedIn login credentials)
 *   - Full access to company posts
 *   - Can extract engagement metrics
 *   - Most reliable for fresh content
 *
 * Mode 2: UNAUTHENTICATED (public data only)
 *   - Limited to company "About" information
 *   - Extract from company description/news links
 *   - Fallback when authentication unavailable
 *
 * Rate Limiting:
 *   - Max 40 companies per day
 *   - Random delay: 10-60 seconds between scrapes
 *   - Prevents LinkedIn anti-bot detection
 */

function getRandomDelay(minSeconds = 10, maxSeconds = 60) {
  return Math.random() * (maxSeconds - minSeconds) * 1000 + minSeconds * 1000;
}

async function scrapeLinkedInAuthenticated(company, browser, credentials) {
  let page;
  try {
    try {
      page = await browser.newPage();
    } catch (err) {
      console.log(`  ⚠️  Browser context lost, skipping...`);
      return { success: false, articles: [] };
    }

    page.setDefaultTimeout(30000);

    console.log(`  🔐 Authenticating LinkedIn...`);

    // Step 1: Login
    try {
      await page.goto('https://www.linkedin.com/login', { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.fill('input[name="session_key"]', credentials.email);
      await page.fill('input[name="session_password"]', credentials.password);
      await page.click('button[type="submit"]');

      // Wait for login to complete
      try {
        await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 45000 });
      } catch (err) {
        console.log(`  ⚠️  Login timeout, continuing...`);
      }
    } catch (err) {
      console.log(`  ⚠️  Login failed: ${err.message}`);
      return { success: false, articles: [] };
    }

    // Step 2: Navigate to company page
    console.log(`  📄 Loading ${company.name} company posts...`);
    try {
      await page.goto(company.linkedin_url + '/posts/', { waitUntil: 'domcontentloaded', timeout: 45000 });
    } catch (err) {
      console.log(`  ⚠️  Company page timeout, skipping...`);
      return { success: false, articles: [] };
    }

    // Step 3: Scroll to load posts
    try {
      for (let i = 0; i < 3; i++) {
        await page.evaluate(() => window.scrollBy(0, window.innerHeight));
        await page.waitForTimeout(1000);
      }
    } catch (err) {
      // Continue even if scrolling fails
    }

    // Step 4: Extract posts
    let posts = [];
    try {
      posts = await page.evaluate(() => {
        const items = [];
        document.querySelectorAll('[data-feed-item-id]').forEach(el => {
          const text = el.querySelector('[data-test-id="post__content__text-snippet"]')?.textContent || '';
          const time = el.querySelector('time')?.getAttribute('datetime') || '';
          if (text && time) {
            items.push({ text: text.substring(0, 200), timestamp: time });
          }
        });
        return items;
      });
    } catch (err) {
      console.log(`  ⚠️  Failed to extract posts: ${err.message}`);
      return { success: false, articles: [] };
    }

    console.log(`  ✅ Found ${posts.length} posts`);

    return {
      success: true,
      articles: posts.map(p => ({
        title: p.text.substring(0, 100),
        url: company.linkedin_url,
        summary: p.text,
        published_at: new Date(p.timestamp).toISOString(),
        source_url: company.linkedin_url,
        source_name: `${company.name} - LinkedIn`,
        company: [company.name]
      }))
    };

  } catch (err) {
    console.log(`  ⚠️  Authentication failed: ${err.message}`);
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

async function scrapeLinkedInUnauthenticated(company, browser) {
  let page;
  try {
    page = await browser.newPage();
    page.setDefaultTimeout(15000);
    
    console.log(`  📄 Loading company about page...`);
    await page.goto(company.linkedin_url + '/about/', { waitUntil: 'domcontentloaded' }).catch(() => null);
    
    // Extract company description and visible news
    const data = await page.evaluate(() => {
      const description = document.querySelector('[data-test-id="about-company__description"]')?.textContent || '';
      const newsLinks = Array.from(document.querySelectorAll('a[href*="/news"]')).map(a => ({
        title: a.textContent.trim(),
        url: a.href
      }));
      return { description, newsLinks };
    });
    
    if (data.newsLinks.length > 0) {
      console.log(`  ✅ Found ${data.newsLinks.length} news references`);
      
      return {
        success: true,
        articles: data.newsLinks.map(link => ({
          title: link.title,
          url: link.url,
          summary: `News article from ${company.name}`,
          published_at: new Date().toISOString(),
          source_url: company.linkedin_url,
          source_name: `${company.name} - LinkedIn (News)`,
          company: [company.name]
        }))
      };
    } else {
      console.log(`  ℹ️  No public news references found`);
      return { success: false, articles: [] };
    }
    
  } catch (err) {
    console.log(`  ⚠️  Public scrape failed: ${err.message}`);
    return { success: false, articles: [] };
  } finally {
    if (page) await page.close();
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
  console.log('🚀 LinkedIn News Scraper - Production Edition\n');
  console.log('═'.repeat(70));
  
  // Check for authentication credentials
  const credentials = {
    email: process.env.LINKEDIN_EMAIL,
    password: process.env.LINKEDIN_PASSWORD
  };
  
  const useAuthenticated = credentials.email && credentials.password;
  
  if (useAuthenticated) {
    console.log('🔐 MODE: Authenticated (Full post access)\n');
  } else {
    console.log('⚠️  MODE: Unauthenticated (Public data only)\n');
    console.log('To enable authenticated mode, set:');
    console.log('  export LINKEDIN_EMAIL=your-email@example.com');
    console.log('  export LINKEDIN_PASSWORD=your-password\n');
  }
  
  console.log('═'.repeat(70));
  console.log('Scraping companies (Max 40 per day with rate limiting)...\n');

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

      console.log(`📰 ${company.name}`);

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

      let result;
      if (useAuthenticated) {
        result = await scrapeLinkedInAuthenticated(company, browser, credentials);
      } else {
        result = await scrapeLinkedInUnauthenticated(company, browser);
      }

      if (result.articles && result.articles.length > 0) {
        const inserted = await insertArticles(result.articles);
        totalInserted += inserted;
        console.log(`  → Inserted ${inserted} items`);
      } else {
        console.log(`  → No content found`);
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
    if (browser) await browser.close();
  }
}

main().catch(console.error);
