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

    // Remove quotes
    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }

    // Parse booleans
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

  // Look for LinkedIn and Twitter URLs in content
  const linkedinMatch = content.match(/linkedin\.com\/company\/[^\s)]+/i);
  if (linkedinMatch) {
    linkedin = 'https://www.' + linkedinMatch[0];
  }

  const twitterMatch = content.match(/twitter\.com\/[^\s)]+|x\.com\/[^\s)]+/i);
  if (twitterMatch) {
    twitter = 'https://www.' + twitterMatch[0];
  }

  return { linkedin, twitter };
}

async function extractCompanies() {
  const companiesDir = path.join(__dirname, 'bioplastic-website/content/companies');
  const files = fs.readdirSync(companiesDir).filter(f => f.endsWith('.md'));

  console.log(`📂 Found ${files.length} company profile files\n`);

  const companies = [];

  for (const file of files) {
    const filePath = path.join(companiesDir, file);
    const content = fs.readFileSync(filePath, 'utf-8');
    const frontMatter = parseFrontMatter(content);

    if (!frontMatter) {
      console.warn(`⚠️  No front matter in ${file}`);
      continue;
    }

    // Skip entries without a website (required for UNIQUE constraint)
    if (!frontMatter.website || frontMatter.website.trim() === '') {
      continue;
    }

    const { linkedin, twitter } = extractSocialProfiles(content);

    companies.push({
      name: frontMatter.title || '',
      url: frontMatter.website,
      description: frontMatter.short_description || '',
      status: frontMatter.status || 'Unknown',
      linkedin_profile: linkedin,
      twitter_profile: twitter,
    });
  }

  console.log(`✅ Parsed ${companies.length} companies\n`);

  // Display sample
  console.log('📋 Sample companies:');
  companies.slice(0, 3).forEach(c => {
    console.log(`  - ${c.name} (${c.status})`);
    console.log(`    Website: ${c.url}`);
    console.log(`    LinkedIn: ${c.linkedin_profile || 'N/A'}`);
    console.log(`    Twitter: ${c.twitter_profile || 'N/A'}`);
  });

  // Insert into Supabase
  console.log(`\n💾 Inserting ${companies.length} companies into Supabase...\n`);

  // Batch insert (Supabase has limits)
  const batchSize = 50;
  let successCount = 0;

  for (let i = 0; i < companies.length; i += batchSize) {
    const batch = companies.slice(i, i + batchSize);

    try {
      const { error } = await supabase
        .from('companies')
        .upsert(batch, { onConflict: 'url' });

      if (error) {
        console.error(`❌ Batch ${Math.floor(i / batchSize) + 1} error:`, error.message);
      } else {
        console.log(`✅ Batch ${Math.floor(i / batchSize) + 1}: Inserted ${batch.length} companies`);
        successCount += batch.length;
      }
    } catch (err) {
      console.error(`❌ Batch ${Math.floor(i / batchSize) + 1} exception:`, err.message);
    }

    // Small delay between batches to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  console.log(`\n✨ Complete! Successfully inserted ${successCount} companies.`);

  console.log('\n✨ Complete!');
}

extractCompanies().catch(console.error);
