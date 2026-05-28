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

  // First, clear existing data (optional)
  console.log('🗑️  Clearing existing companies table...');
  const { error: deleteError } = await supabase.from('companies').delete().gt('id', '00000000-0000-0000-0000-000000000000');
  if (!deleteError) {
    console.log('✅ Table cleared\n');
  }

  // Insert in batches - use INSERT instead of UPSERT
  console.log(`💾 Inserting into Supabase...\n`);

  const batchSize = 20;
  let successCount = 0;
  let errorCount = 0;

  for (let i = 0; i < companies.length; i += batchSize) {
    const batch = companies.slice(i, i + batchSize);
    const batchNum = Math.floor(i / batchSize) + 1;

    try {
      const { error, data } = await supabase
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
      console.error(`❌ Batch ${batchNum} exception: ${err.message}`);
      errorCount += batch.length;
    }

    // Delay between batches
    await new Promise(resolve => setTimeout(resolve, 300));
  }

  console.log(`\n✨ Complete!`);
  console.log(`✅ Success: ${successCount} companies`);
  if (errorCount > 0) {
    console.log(`❌ Errors: ${errorCount} companies`);
  }

  // Show sample
  const { data: sample } = await supabase
    .from('companies')
    .select('name, url')
    .limit(3);

  if (sample && sample.length > 0) {
    console.log('\n📋 Sample of inserted data:');
    sample.forEach(c => {
      console.log(`  - ${c.name}`);
    });
  }
}

insertCompanies().catch(console.error);
