const https = require('https');
const http = require('http');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  'https://jfxbdwogjhlidpzieyzy.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpmeGJkd29namhsaWRwemlleXp5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNjg5NTgsImV4cCI6MjA5MDY0NDk1OH0.WSXhwFKpVrsGKRku-2NY8jz6WqSss8tp5cgccRgnXso'
);

function fetchWebsite(url) {
  return new Promise((resolve) => {
    const protocol = url.startsWith('https') ? https : http;
    
    protocol.get(url, { timeout: 5000 }, (res) => {
      let data = '';
      res.on('data', chunk => {
        data += chunk;
        if (data.length > 100000) res.destroy(); // Limit to first 100KB
      });
      res.on('end', () => resolve(data));
    }).on('error', () => resolve(''));
  });
}

function extractSocialUrls(html, companyUrl) {
  const results = {
    linkedin: null,
    twitter: null,
    rss: null
  };

  // LinkedIn
  const linkedinMatch = html.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/company\/[a-zA-Z0-9\-]+/gi);
  if (linkedinMatch) {
    results.linkedin = 'https://' + linkedinMatch[0].replace(/^https?:\/\//, '');
  }

  // Twitter/X
  const twitterMatch = html.match(/(?:https?:\/\/)?(?:www\.)?(twitter\.com|x\.com)\/[a-zA-Z0-9_]+/gi);
  if (twitterMatch) {
    results.twitter = 'https://' + twitterMatch[0].replace(/^https?:\/\//, '');
  }

  // RSS
  const rssMatches = html.match(/href=["']([^"']*\.rss|[^"']*\/feed[^"']*)['"]/gi);
  if (rssMatches) {
    const rssPath = rssMatches[0].match(/href=["']([^"']+)['"]/i)[1];
    try {
      const rssUrl = new URL(rssPath, companyUrl).href;
      results.rss = rssUrl;
    } catch (e) {}
  }

  return results;
}

async function findProfilesForCompany(company) {
  const html = await fetchWebsite(company.url);
  const urls = extractSocialUrls(html, company.url);

  // Update database with found URLs
  const updates = {};
  if (urls.linkedin && !company.linkedin_url) updates.linkedin_url = urls.linkedin;
  if (urls.twitter && !company.twitter_profile) updates.twitter_profile = urls.twitter;
  if (urls.rss && !company.rss_feed_url) updates.rss_feed_url = urls.rss;

  if (Object.keys(updates).length > 0) {
    await supabase
      .from('companies')
      .update(updates)
      .eq('id', company.id)
      .catch(err => console.error(`Error updating ${company.name}:`, err.message));
    return updates;
  }
  return null;
}

async function main() {
  try {
    // Get all companies
    const { data: companies } = await supabase
      .from('companies')
      .select('id, name, url, linkedin_url, twitter_profile, rss_feed_url');

    console.log(`Searching for profiles in ${companies.length} companies...`);
    
    let updates = 0;
    for (let i = 0; i < companies.length; i++) {
      const company = companies[i];
      const result = await findProfilesForCompany(company);
      if (result) {
        updates++;
        console.log(`${i + 1}/${companies.length} - ${company.name}: ${Object.keys(result).join(', ')}`);
      }
      
      // Rate limiting
      if ((i + 1) % 10 === 0) await new Promise(r => setTimeout(r, 1000));
    }

    console.log(`\n✅ Updated ${updates} companies with new profile data`);

    // Get final stats
    const { data: stats } = await supabase
      .from('companies')
      .select('linkedin_url, twitter_profile, rss_feed_url');

    const linkedin = stats.filter(s => s.linkedin_url).length;
    const twitter = stats.filter(s => s.twitter_profile).length;
    const rss = stats.filter(s => s.rss_feed_url).length;

    console.log(`\nFinal counts:`);
    console.log(`  LinkedIn: ${linkedin}/182 (${(linkedin/182*100).toFixed(1)}%)`);
    console.log(`  Twitter: ${twitter}/182 (${(twitter/182*100).toFixed(1)}%)`);
    console.log(`  RSS: ${rss}/182 (${(rss/182*100).toFixed(1)}%)`);
  } catch (err) {
    console.error('Error:', err.message);
  }
}

main();
