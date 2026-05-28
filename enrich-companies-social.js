const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Manual extraction from the 5 files that have social links
const manualEnrichment = [
  {
    url: 'https://za.linkedin.com/company/urobo-biotech',
    linkedin_profile: 'https://za.linkedin.com/company/urobo-biotech',
    company_name: 'Urobo Biotech'
  }
];

async function enrichCompaniesWithSocial() {
  console.log('🔍 Enriching companies with social media profiles...\n');

  // First, check current schema by trying to select from the table
  console.log('1️⃣  Checking current schema...');
  const { data: sample, error: checkError } = await supabase
    .from('companies')
    .select('*')
    .limit(1);

  if (checkError) {
    console.error('❌ Error accessing companies table:', checkError.message);
    return;
  }

  const currentColumns = Object.keys(sample?.[0] || {});
  console.log(`   Current columns: ${currentColumns.join(', ')}\n`);

  const hasLinkedin = currentColumns.includes('linkedin_profile');
  const hasTwitter = currentColumns.includes('twitter_profile');
  const hasRss = currentColumns.includes('rss_feed');

  if (!hasLinkedin || !hasTwitter || !hasRss) {
    console.log('⚠️  Missing columns:');
    if (!hasLinkedin) console.log('   - linkedin_profile');
    if (!hasTwitter) console.log('   - twitter_profile');
    if (!hasRss) console.log('   - rss_feed');
    console.log('\n📋 INSTRUCTIONS TO ADD COLUMNS:\n');
    console.log('1. Go to Supabase Dashboard');
    console.log('2. Select your project > SQL Editor');
    console.log('3. Run this SQL:\n');
    console.log(`
ALTER TABLE companies
ADD COLUMN IF NOT EXISTS linkedin_profile TEXT,
ADD COLUMN IF NOT EXISTS twitter_profile TEXT,
ADD COLUMN IF NOT EXISTS rss_feed TEXT;
    `);
    console.log('\n4. Then run this script again\n');
    return;
  }

  console.log('✅ All columns exist\n');

  // Extract social profiles from markdown files
  console.log('2️⃣  Extracting social profiles from GitHub repo...');

  const companiesDir = path.join(__dirname, 'bioplastic-website/content/companies');
  const files = fs.readdirSync(companiesDir).filter(f => f.endsWith('.md'));

  const enrichmentData = [];
  let linkedinCount = 0;
  let twitterCount = 0;
  let rssCount = 0;

  for (const file of files) {
    const filePath = path.join(companiesDir, file);
    const content = fs.readFileSync(filePath, 'utf-8');

    // Extract LinkedIn
    const linkedinMatch = content.match(/https:\/\/[^\s)]*linkedin[^\s)]*/i);
    if (linkedinMatch) {
      linkedinCount++;
    }

    // Extract Twitter/X
    const twitterMatch = content.match(/https:\/\/(?:twitter\.com|x\.com)\/[^\s)]*/i);
    if (twitterMatch) {
      twitterCount++;
    }

    // Extract website to match with database
    const websiteMatch = content.match(/^website:\s*"([^"]+)"/m);
    if (websiteMatch) {
      enrichmentData.push({
        url: websiteMatch[1],
        linkedin_profile: linkedinMatch ? linkedinMatch[0] : null,
        twitter_profile: twitterMatch ? twitterMatch[0] : null,
        rss_feed: null, // No RSS feeds found
      });
    }
  }

  console.log(`   ✅ Found:`);
  console.log(`      LinkedIn: ${linkedinCount} companies`);
  console.log(`      Twitter/X: ${twitterCount} companies`);
  console.log(`      RSS feeds: ${rssCount} companies\n`);

  // Update database
  console.log('3️⃣  Updating database...\n');

  let successCount = 0;
  let skipCount = 0;

  for (const data of enrichmentData) {
    if (!data.linkedin_profile && !data.twitter_profile && !data.rss_feed) {
      skipCount++;
      continue;
    }

    try {
      const { error } = await supabase
        .from('companies')
        .update({
          linkedin_profile: data.linkedin_profile,
          twitter_profile: data.twitter_profile,
          rss_feed: data.rss_feed,
        })
        .eq('url', data.url);

      if (error) {
        console.error(`   ❌ ${data.url}: ${error.message}`);
      } else {
        successCount++;
        if (data.linkedin_profile || data.twitter_profile) {
          console.log(`   ✅ ${data.url}`);
          if (data.linkedin_profile) console.log(`      LinkedIn: ${data.linkedin_profile}`);
          if (data.twitter_profile) console.log(`      Twitter: ${data.twitter_profile}`);
        }
      }
    } catch (err) {
      console.error(`   ❌ Exception updating ${data.url}: ${err.message}`);
    }
  }

  console.log(`\n✨ Complete!`);
  console.log(`✅ Updated: ${successCount} companies`);
  console.log(`⏭️  Skipped (no data): ${skipCount} companies\n`);

  // Summary stats
  console.log('━'.repeat(60));
  console.log('📊 SOCIAL MEDIA COVERAGE SUMMARY');
  console.log('━'.repeat(60));

  const { data: stats } = await supabase
    .from('companies')
    .select('*');

  const totalCompanies = stats?.length || 0;
  const withLinkedin = stats?.filter(c => c.linkedin_profile).length || 0;
  const withTwitter = stats?.filter(c => c.twitter_profile).length || 0;
  const withRss = stats?.filter(c => c.rss_feed).length || 0;

  console.log(`Total companies: ${totalCompanies}`);
  console.log(`With LinkedIn profiles: ${withLinkedin} (${Math.round(withLinkedin/totalCompanies*100)}%)`);
  console.log(`With Twitter accounts: ${withTwitter} (${Math.round(withTwitter/totalCompanies*100)}%)`);
  console.log(`With RSS feeds: ${withRss} (${Math.round(withRss/totalCompanies*100)}%)`);

  console.log('\n💡 Next steps for enrichment:');
  console.log('   1. Run a web scraper to find missing LinkedIn/Twitter');
  console.log('   2. Use company API (Apollo, Hunter.io, etc.)');
  console.log('   3. Manual research for top 20% of companies\n');
}

enrichCompaniesWithSocial().catch(console.error);
