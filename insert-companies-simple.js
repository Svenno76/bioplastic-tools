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

  for (const file of files) {
    const filePath = path.join(companiesDir, file);
    const content = fs.readFileSync(filePath, 'utf-8');
    const frontMatter = parseFrontMatter(content);

    if (!frontMatter || !frontMatter.website || frontMatter.website.trim() === '') {
      continue;
    }

    companies.push({
      name: frontMatter.title || '',
      url: frontMatter.website,
      description: frontMatter.short_description || '',
      industry: frontMatter.company_type || '',
      headquarters_location: frontMatter.headquarters || '',
    });
  }

  console.log(`✅ Prepared ${companies.length} companies for insertion\n`);
  console.log('📋 First 3 samples:');
  companies.slice(0, 3).forEach(c => {
    console.log(`  - ${c.name}`);
    console.log(`    URL: ${c.url}`);
  });

  // Insert in batches
  console.log(`\n💾 Inserting into Supabase...\n`);

  const batchSize = 50;
  let successCount = 0;
  let errorCount = 0;

  for (let i = 0; i < companies.length; i += batchSize) {
    const batch = companies.slice(i, i + batchSize);
    const batchNum = Math.floor(i / batchSize) + 1;

    try {
      const { error, count } = await supabase
        .from('companies')
        .upsert(batch, { onConflict: 'url' });

      if (error) {
        console.error(`❌ Batch ${batchNum}: ${error.message}`);
        errorCount += batch.length;
      } else {
        console.log(`✅ Batch ${batchNum}: Inserted ${batch.length} companies`);
        successCount += batch.length;
      }
    } catch (err) {
      console.error(`❌ Batch ${batchNum} exception: ${err.message}`);
      errorCount += batch.length;
    }

    // Small delay to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  console.log(`\n✨ Complete!`);
  console.log(`✅ Success: ${successCount} companies`);
  if (errorCount > 0) {
    console.log(`❌ Errors: ${errorCount} companies`);
  }
}

insertCompanies().catch(console.error);
