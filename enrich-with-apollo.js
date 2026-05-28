const { createClient } = require('@supabase/supabase-js');
const { Readable } = require('stream');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Apollo API client
const apolloApiKey = process.env.APOLLO_API_KEY;

async function searchCompanyOnApollo(companyName, domain) {
  if (!apolloApiKey) {
    return null;
  }

  try {
    const response = await fetch('https://api.apollo.io/v1/organizations/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-cache',
      },
      body: JSON.stringify({
        q_organization_name: companyName,
        q_organization_domains_list: domain ? [domain] : [],
        per_page: 1,
        page: 1,
      }),
    });

    if (!response.ok) {
      console.error(`Apollo API error for ${companyName}: ${response.status}`);
      return null;
    }

    const data = await response.json();

    if (data.organizations && data.organizations.length > 0) {
      const org = data.organizations[0];
      return {
        name: org.name,
        linkedIn: org.linkedin_url || null,
        twitter: org.twitter_url || null,
      };
    }

    return null;
  } catch (error) {
    console.error(`Error searching Apollo for ${companyName}:`, error.message);
    return null;
  }
}

async function enrichCompaniesWithApollo() {
  console.log('🚀 Enriching companies with Apollo (search only, no credits)...\n');

  // Step 1: Check if columns exist
  console.log('1️⃣  Checking database schema...');
  const { data: sample } = await supabase
    .from('companies')
    .select('*')
    .limit(1);

  const currentColumns = Object.keys(sample?.[0] || {});
  const hasLinkedin = currentColumns.includes('linkedin_profile');
  const hasTwitter = currentColumns.includes('twitter_profile');
  const hasRss = currentColumns.includes('rss_feed');

  if (!hasLinkedin || !hasTwitter || !hasRss) {
    console.log('\n⚠️  Missing columns. Adding them now...\n');

    // Try to add columns via individual inserts (workaround)
    const testUpdate = await supabase
      .from('companies')
      .update({
        linkedin_profile: null,
        twitter_profile: null,
        rss_feed: null,
      })
      .eq('id', '00000000-0000-0000-0000-000000000000') // dummy, won't match
      .select();

    if (testUpdate.error && testUpdate.error.message.includes('column')) {
      console.log('⚠️  Cannot add columns via API. Please add manually:\n');
      console.log('Go to Supabase Dashboard → SQL Editor and run:\n');
      console.log(`
ALTER TABLE companies
ADD COLUMN IF NOT EXISTS linkedin_profile TEXT,
ADD COLUMN IF NOT EXISTS twitter_profile TEXT,
ADD COLUMN IF NOT EXISTS rss_feed TEXT;
      `);
      console.log('\nThen run this script again.\n');
      return;
    }
  }

  console.log('✅ Columns ready\n');

  // Check if Apollo API key exists
  if (!apolloApiKey) {
    console.log('⚠️  No APOLLO_API_KEY in .env.local');
    console.log('ℹ️  Skipping Apollo enrichment');
    console.log('\nYou can:');
    console.log('1. Add APOLLO_API_KEY to .env.local');
    console.log('2. Get free tier at apollo.io');
    console.log('3. Run this script again\n');
    return;
  }

  console.log('2️⃣  Fetching companies from database...');
  const { data: companies, error } = await supabase
    .from('companies')
    .select('id, name, url');

  if (error) {
    console.error('Error fetching companies:', error.message);
    return;
  }

  console.log(`✅ Fetched ${companies.length} companies\n`);
  console.log('3️⃣  Searching Apollo for social profiles...\n');

  // Parse domain from URL
  const getDomain = (url) => {
    try {
      return new URL(url).hostname.replace('www.', '');
    } catch {
      return null;
    }
  };

  let foundCount = 0;
  const updates = [];

  for (let i = 0; i < companies.length; i++) {
    const company = companies[i];
    const domain = getDomain(company.url);

    if (i % 10 === 0) {
      process.stdout.write(`   Progress: ${i}/${companies.length}\r`);
    }

    const apolloData = await searchCompanyOnApollo(company.name, domain);

    if (apolloData && (apolloData.linkedIn || apolloData.twitter)) {
      foundCount++;
      updates.push({
        id: company.id,
        name: company.name,
        linkedin_profile: apolloData.linkedIn,
        twitter_profile: apolloData.twitter,
      });
    }

    // Rate limiting - be nice to Apollo
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  console.log(`\n✅ Found ${foundCount} companies with social profiles\n`);

  if (updates.length === 0) {
    console.log('ℹ️  No companies found with social profiles in Apollo');
    return;
  }

  // Update database
  console.log('4️⃣  Updating database...\n');

  let successCount = 0;
  for (const update of updates) {
    const { error } = await supabase
      .from('companies')
      .update({
        linkedin_profile: update.linkedin_profile,
        twitter_profile: update.twitter_profile,
      })
      .eq('id', update.id);

    if (error) {
      console.error(`   ❌ ${update.name}: ${error.message}`);
    } else {
      successCount++;
      console.log(`   ✅ ${update.name}`);
      if (update.linkedin_profile) console.log(`      LinkedIn: ${update.linkedin_profile}`);
      if (update.twitter_profile) console.log(`      Twitter: ${update.twitter_profile}`);
    }
  }

  console.log(`\n✨ Complete!`);
  console.log(`✅ Updated: ${successCount} companies\n`);

  // Show coverage
  const { data: stats } = await supabase
    .from('companies')
    .select('linkedin_profile, twitter_profile, rss_feed');

  const totalCompanies = stats?.length || 0;
  const withLinkedin = stats?.filter(c => c.linkedin_profile).length || 0;
  const withTwitter = stats?.filter(c => c.twitter_profile).length || 0;
  const withRss = stats?.filter(c => c.rss_feed).length || 0;

  console.log('📊 SOCIAL MEDIA COVERAGE');
  console.log('━'.repeat(50));
  console.log(`Total companies: ${totalCompanies}`);
  console.log(`With LinkedIn: ${withLinkedin} (${Math.round(withLinkedin/totalCompanies*100)}%)`);
  console.log(`With Twitter: ${withTwitter} (${Math.round(withTwitter/totalCompanies*100)}%)`);
  console.log(`With RSS: ${withRss} (${Math.round(withRss/totalCompanies*100)}%)`);
}

enrichCompaniesWithApollo().catch(console.error);
