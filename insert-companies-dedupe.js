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

async function insertCompanies() {
  const companiesDir = path.join(__dirname, 'bioplastic-website/content/companies');
  const files = fs.readdirSync(companiesDir).filter(f => f.endsWith('.md'));

  console.log(`📂 Found ${files.length} company profile files\n`);

  const companies = [];
  const seenUrls = new Set();

  for (const file of files) {
    const filePath = path.join(companiesDir, file);
    const content = fs.readFileSync(filePath, 'utf-8');
    const frontMatter = parseFrontMatter(content);

    if (!frontMatter || !frontMatter.website || frontMatter.website.trim() === '') {
      continue;
    }

    const url = frontMatter.website.toLowerCase();

    // Skip duplicates
    if (seenUrls.has(url)) {
      continue;
    }
    seenUrls.add(url);

    companies.push({
      name: frontMatter.title || '',
      url: frontMatter.website,
      description: frontMatter.short_description || '',
      industry: frontMatter.company_type || '',
      headquarters_location: frontMatter.headquarters || '',
    });
  }

  console.log(`✅ After deduplication: ${companies.length} unique companies\n`);

  // Check what's already in database
  console.log('🔍 Checking existing companies...');
  const { data: existing } = await supabase
    .from('companies')
    .select('url');

  const existingUrls = new Set((existing || []).map(c => c.url.toLowerCase()));
  console.log(`   Found ${existingUrls.size} companies already in database\n`);

  // Filter out companies that already exist
  const toInsert = companies.filter(c => !existingUrls.has(c.url.toLowerCase()));
  console.log(`✅ Need to insert ${toInsert.length} new companies\n`);

  if (toInsert.length === 0) {
    console.log('✨ All companies already in database!');
    return;
  }

  // Insert remaining
  console.log(`💾 Inserting ${toInsert.length} companies...\n`);

  const batchSize = 20;
  let successCount = 0;
  let errorCount = 0;

  for (let i = 0; i < toInsert.length; i += batchSize) {
    const batch = toInsert.slice(i, i + batchSize);
    const batchNum = Math.floor(i / batchSize) + 1;

    try {
      const { error } = await supabase
        .from('companies')
        .insert(batch);

      if (error) {
        console.error(`❌ Batch ${batchNum}: ${error.message}`);
        errorCount += batch.length;
      } else {
        console.log(`✅ Batch ${batchNum}: Inserted ${batch.length} companies`);
        successCount += batch.length;
      }
    } catch (err) {
      console.error(`❌ Batch ${batchNum}: ${err.message}`);
      errorCount += batch.length;
    }

    await new Promise(resolve => setTimeout(resolve, 300));
  }

  console.log(`\n✨ Complete!`);
  console.log(`✅ Total inserted: ${successCount} companies`);
  if (errorCount > 0) {
    console.log(`⚠️  Errors: ${errorCount}`);
  }

  // Summary
  const { count: totalCount } = await supabase
    .from('companies')
    .select('*', { count: 'exact', head: true });

  console.log(`\n📊 Database now contains: ${totalCount} total companies`);
}

insertCompanies().catch(console.error);
