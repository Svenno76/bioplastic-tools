const axios = require('axios');
const cheerio = require('cheerio');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  'https://jfxbdwogjhlidpzieyzy.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpmeGJkd29namhsaWRwemlleXp5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNjg5NTgsImV4cCI6MjA5MDY0NDk1OH0.WSXhwFKpVrsGKRku-2NY8jz6WqSss8tp5cgccRgnXso'
);

/**
 * Focused URL Enrichment for Companies Missing All URLs
 * Uses more aggressive scraping techniques for remaining companies
 */

async function discoverURLsAdvanced(companyUrl, companyName) {
  if (!companyUrl) return {};

  const result = {
    linkedin_url: null,
    twitter_profile: null,
    news_page_url: null,
    rss_feed_url: null
  };

  try {
    const response = await axios.get(companyUrl, {
      timeout: 10000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    });

    const $ = cheerio.load(response.data);
    const pageText = response.data.toLowerCase();
    const baseUrl = new URL(companyUrl);

    // 1. Find LinkedIn - check multiple patterns
    const linkedinPatterns = [
      /linkedin\.com\/company\/([\w\-]+)/i,
      /linkedin\.com\/in\/([\w\-]+)/i,
      /href=['"](https?:\/\/[^'"]*linkedin\.com[^'"]*)['"]/gi
    ];

    for (const pattern of linkedinPatterns) {
      const match = pageText.match(pattern);
      if (match) {
        if (match[1]) {
          result.linkedin_url = `https://www.linkedin.com/company/${match[1]}`;
          break;
        }
      }
    }

    // 2. Find Twitter - check multiple patterns including x.com
    const twitterPatterns = [
      /(?:twitter|x)\.com\/([\w]+)/gi
    ];

    for (const pattern of twitterPatterns) {
      const match = pattern.exec(pageText);
      if (match && match[1] && match[1].length < 50) {
        result.twitter_profile = `https://twitter.com/${match[1]}`;
        break;
      }
    }

    // 3. Find news page - more aggressive patterns
    const newsPatterns = [
      '/news', '/press', '/blog', '/media', '/newsroom', '/articles',
      '/updates', '/resources', '/insights', '/news-room', '/pressroom'
    ];

    for (const pattern of newsPatterns) {
      try {
        const testUrl = `${baseUrl.origin}${pattern}`;
        const testResponse = await axios.head(testUrl, { timeout: 5000 }).catch(() => ({ status: 404 }));
        if (testResponse.status === 200) {
          result.news_page_url = testUrl;
          break;
        }
      } catch (e) {
        // Continue
      }
    }

    // 4. Find RSS feeds - more locations
    const rssLocations = [
      '/feed', '/feed.xml', '/feeds/news', '/blog/feed', '/news/feed',
      '/rss.xml', '/rss/feed', '/feeds', '/?feed=rss2', '/en/feed'
    ];

    for (const location of rssLocations) {
      try {
        const rssUrl = `${baseUrl.origin}${location}`;
        const rssResponse = await axios.head(rssUrl, { timeout: 5000 }).catch(() => ({ status: 404 }));
        if (rssResponse.status === 200) {
          result.rss_feed_url = rssUrl;
          break;
        }
      } catch (e) {
        // Continue
      }
    }

  } catch (err) {
    // Website unreachable
  }

  return result;
}

async function enrichCompany(company) {
  console.log(`\n📝 ${company.name}`);
  const updates = {};
  let foundCount = 0;

  const webUrls = await discoverURLsAdvanced(company.url, company.name);

  if (!company.linkedin_url && webUrls.linkedin_url) {
    updates.linkedin_url = webUrls.linkedin_url;
    console.log(`  ✅ LinkedIn: ${webUrls.linkedin_url}`);
    foundCount++;
  }

  if (!company.twitter_profile && webUrls.twitter_profile) {
    updates.twitter_profile = webUrls.twitter_profile;
    console.log(`  ✅ Twitter: ${webUrls.twitter_profile}`);
    foundCount++;
  }

  if (!company.news_page_url && webUrls.news_page_url) {
    updates.news_page_url = webUrls.news_page_url;
    console.log(`  ✅ News: ${webUrls.news_page_url}`);
    foundCount++;
  }

  if (!company.rss_feed_url && webUrls.rss_feed_url) {
    updates.rss_feed_url = webUrls.rss_feed_url;
    console.log(`  ✅ RSS: ${webUrls.rss_feed_url}`);
    foundCount++;
  }

  // Update database
  if (Object.keys(updates).length > 0) {
    try {
      await supabase
        .from('companies')
        .update(updates)
        .eq('id', company.id);
      console.log(`  ✨ Updated: ${foundCount} URL(s)`);
    } catch (err) {
      console.log(`  ⚠️  DB update error`);
    }
  } else {
    console.log(`  ℹ️  No new URLs found`);
  }

  return foundCount;
}

async function main() {
  console.log('🚀 Focused URL Enrichment (Missing URLs Only)\n');
  console.log('═'.repeat(70));

  try {
    const { data: companies } = await supabase
      .from('companies')
      .select('id, name, url, linkedin_url, twitter_profile, news_page_url, rss_feed_url')
      .order('name');

    // Find companies with NO URLs
    const missingAll = companies.filter(c =>
      !c.linkedin_url && !c.twitter_profile && !c.news_page_url && !c.rss_feed_url
    );

    console.log(`\nFound ${missingAll.length} companies with NO URLs\n`);

    let totalFound = 0;
    let processed = 0;

    for (const company of missingAll) {
      const found = await enrichCompany(company);
      totalFound += found;
      processed++;

      // Rate limiting
      await new Promise(resolve => setTimeout(resolve, 2000));
    }

    console.log('\n' + '═'.repeat(70));
    console.log(`✨ Focused enrichment complete!`);
    console.log(`   Companies processed: ${processed}`);
    console.log(`   URLs found: ${totalFound}`);

  } catch (err) {
    console.error('Error:', err.message);
  }
}

main();
