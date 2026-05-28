const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Parse YAML-like front matter
function parseFrontMatter(content) {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return null;

  const frontMatter = {};
  const lines = match[1].split('\n');

  lines.forEach(line => {
    if (!line.trim()) return;
    const [key, ...valueParts] = line.split(':');
    let value = valueParts.join(':').trim();

    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }

    if (value === 'yes') value = true;
    if (value === 'no') value = false;

    frontMatter[key.trim()] = value;
  });

  return frontMatter;
}

// Extract social profiles from markdown content
function extractSocialProfiles(content) {
  let linkedin = null;
  let twitter = null;
  let rss = null;

  // Extract LinkedIn
  const linkedinMatches = content.match(/(?:https?:\/\/)(?:www\.)?linkedin\.com\/(?:company|in)\/[^\s\])]*/gi);
  if (linkedinMatches && linkedinMatches.length > 0) {
    // Get the first company LinkedIn profile
    linkedin = linkedinMatches.find(url => url.includes('/company/')) || linkedinMatches[0];
    // Normalize to always have https://
    if (linkedin && !linkedin.startsWith('http')) {
      linkedin = 'https://' + linkedin;
    }
  }

  // Extract Twitter/X
  const twitterMatches = content.match(/(?:https?:\/\/)(?:www\.)?(?:twitter\.com|x\.com)\/[^\s\])]*/gi);
  if (twitterMatches && twitterMatches.length > 0) {
    twitter = twitterMatches[0];
    // Normalize to always have https://
    if (twitter && !twitter.startsWith('http')) {
      twitter = 'https://' + twitter;
    }
  }

  // Extract RSS feed - look for common patterns
  const rssMatches = content.match(/(?:https?:\/\/[^\s\]]*\.(?:xml|rss|feed|atom))|(?:https?:\/\/[^\s\]]*\/(?:feed|rss|xml|atom)[^\s\]]*)/gi);
  if (rssMatches && rssMatches.length > 0) {
    rss = rssMatches[0];
  }

  // Also check for RSS link text
  if (!rss) {
    const rssLinkMatch = content.match(/\[(?:rss|feed|subscribe)\]\(([^\)]+)\)/i);
    if (rssLinkMatch) {
      rss = rssLinkMatch[1];
    }
  }

  return { linkedin, twitter, rss };
}

async function extractAndUpdate() {
  const companiesDir = path.join(__dirname, 'bioplastic-website/content/companies');
  const files = fs.readdirSync(companiesDir).filter(f => f.endsWith('.md'));

  console.log(`📂 Processing ${files.length} company profile files...\n`);

  const updates = [];
  let linkedinCount = 0;
  let twitterCount = 0;
  let rssCount = 0;

  for (const file of files) {
    const filePath = path.join(companiesDir, file);
    const content = fs.readFileSync(filePath, 'utf-8');
    const frontMatter = parseFrontMatter(content);

    if (!frontMatter || !frontMatter.website || frontMatter.website.trim() === '') {
      continue;
    }

    const { linkedin, twitter, rss } = extractSocialProfiles(content);

    if (linkedin || twitter || rss) {
      updates.push({
        url: frontMatter.website,
        linkedin_profile: linkedin,
        twitter_profile: twitter,
        rss_feed: rss,
      });

      if (linkedin) linkedinCount++;
      if (twitter) twitterCount++;
      if (rss) rssCount++;
    }
  }

  console.log(`📊 Found:`);
  console.log(`   LinkedIn profiles: ${linkedinCount}`);
  console.log(`   Twitter accounts: ${twitterCount}`);
  console.log(`   RSS feeds: ${rssCount}`);
  console.log(`   Total with at least one: ${updates.length}\n`);

  if (updates.length === 0) {
    console.log('✅ No social profiles found in markdown files');
    console.log('ℹ️  Will need to enrich data from web or APIs\n');
    return;
  }

  // Display sample
  console.log('📋 Sample extracted data:\n');
  updates.slice(0, 3).forEach((u, i) => {
    console.log(`${i + 1}. ${u.url}`);
    if (u.linkedin_profile) console.log(`   LinkedIn: ${u.linkedin_profile}`);
    if (u.twitter_profile) console.log(`   Twitter: ${u.twitter_profile}`);
    if (u.rss_feed) console.log(`   RSS: ${u.rss_feed}`);
    console.log('');
  });

  // Update database in batches
  console.log(`💾 Updating database with ${updates.length} records...\n`);

  const batchSize = 20;
  let successCount = 0;
  let errorCount = 0;

  for (let i = 0; i < updates.length; i += batchSize) {
    const batch = updates.slice(i, i + batchSize);
    const batchNum = Math.floor(i / batchSize) + 1;

    try {
      // Update each company
      for (const update of batch) {
        const { error } = await supabase
          .from('companies')
          .update({
            linkedin_profile: update.linkedin_profile,
            twitter_profile: update.twitter_profile,
            rss_feed: update.rss_feed,
          })
          .eq('url', update.url);

        if (error) {
          console.error(`   ❌ Error updating ${update.url}: ${error.message}`);
          errorCount++;
        } else {
          successCount++;
        }
      }

      console.log(`✅ Batch ${batchNum}: Updated ${batch.length} records`);

    } catch (err) {
      console.error(`❌ Batch ${batchNum} exception: ${err.message}`);
      errorCount += batch.length;
    }

    await new Promise(resolve => setTimeout(resolve, 300));
  }

  console.log(`\n✨ Complete!`);
  console.log(`✅ Successfully updated: ${successCount} companies`);
  if (errorCount > 0) {
    console.log(`❌ Errors: ${errorCount}`);
  }

  // Show summary
  const { data: samples } = await supabase
    .from('companies')
    .select('name, linkedin_profile, twitter_profile, rss_feed')
    .neq('linkedin_profile', null)
    .limit(3);

  if (samples && samples.length > 0) {
    console.log('\n📋 Sample of updated records:\n');
    samples.forEach(s => {
      console.log(`${s.name}`);
      if (s.linkedin_profile) console.log(`  LinkedIn: ${s.linkedin_profile}`);
      if (s.twitter_profile) console.log(`  Twitter: ${s.twitter_profile}`);
      if (s.rss_feed) console.log(`  RSS: ${s.rss_feed}`);
      console.log('');
    });
  }
}

extractAndUpdate().catch(console.error);
