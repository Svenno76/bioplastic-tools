const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  'https://jfxbdwogjhlidpzieyzy.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpmeGJkd29namhsaWRwemlleXp5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNjg5NTgsImV4cCI6MjA5MDY0NDk1OH0.WSXhwFKpVrsGKRku-2NY8jz6WqSss8tp5cgccRgnXso'
);

async function checkURLs() {
  const { data: companies } = await supabase
    .from('companies')
    .select('id, name, url, linkedin_url, twitter_profile, news_page_url, rss_feed_url');

  console.log('📊 Current URL Coverage:\n');

  let stats = {
    total: companies.length,
    hasLinkedin: 0,
    hasTwitter: 0,
    hasNewsPage: 0,
    hasRSS: 0,
    allComplete: 0
  };

  companies.forEach(c => {
    if (c.linkedin_url) stats.hasLinkedin++;
    if (c.twitter_profile) stats.hasTwitter++;
    if (c.news_page_url) stats.hasNewsPage++;
    if (c.rss_feed_url) stats.hasRSS++;
    if (c.linkedin_url && c.twitter_profile && c.news_page_url && c.rss_feed_url) {
      stats.allComplete++;
    }
  });

  console.log(`Total companies: ${stats.total}`);
  console.log(`With LinkedIn URL: ${stats.hasLinkedin} (${(stats.hasLinkedin/stats.total*100).toFixed(1)}%)`);
  console.log(`With Twitter URL: ${stats.hasTwitter} (${(stats.hasTwitter/stats.total*100).toFixed(1)}%)`);
  console.log(`With News Page URL: ${stats.hasNewsPage} (${(stats.hasNewsPage/stats.total*100).toFixed(1)}%)`);
  console.log(`With RSS Feed URL: ${stats.hasRSS} (${(stats.hasRSS/stats.total*100).toFixed(1)}%)`);
  console.log(`With ALL 4 URLs: ${stats.allComplete} (${(stats.allComplete/stats.total*100).toFixed(1)}%)\n`);

  // Show companies missing each type
  console.log('Missing URLs by type:\n');
  
  const missingLinkedin = companies.filter(c => !c.linkedin_url).slice(0, 5);
  const missingTwitter = companies.filter(c => !c.twitter_profile).slice(0, 5);
  const missingNews = companies.filter(c => !c.news_page_url).slice(0, 5);
  const missingRSS = companies.filter(c => !c.rss_feed_url).slice(0, 5);

  console.log(`Missing LinkedIn (sample of ${companies.filter(c => !c.linkedin_url).length}):`);
  missingLinkedin.forEach(c => console.log(`  - ${c.name}`));

  console.log(`\nMissing Twitter (sample of ${companies.filter(c => !c.twitter_profile).length}):`);
  missingTwitter.forEach(c => console.log(`  - ${c.name}`));

  console.log(`\nMissing News Page (sample of ${companies.filter(c => !c.news_page_url).length}):`);
  missingNews.forEach(c => console.log(`  - ${c.name}`));

  console.log(`\nMissing RSS Feed (sample of ${companies.filter(c => !c.rss_feed_url).length}):`);
  missingRSS.forEach(c => console.log(`  - ${c.name}`));
}

checkURLs().catch(console.error);
