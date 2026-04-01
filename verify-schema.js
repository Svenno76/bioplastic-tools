const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function verifySchema() {
  console.log('🔍 Verifying Supabase schema...\n');

  const tables = ['news', 'blog_posts', 'companies', 'events', 'market_studies', 'glossary_terms'];
  let allExists = true;

  for (const table of tables) {
    try {
      const { data, error } = await supabase
        .from(table)
        .select('*')
        .limit(0);

      if (error) throw error;
      console.log(`✓ ${table.padEnd(20)} exists`);
    } catch (error) {
      console.log(`✗ ${table.padEnd(20)} NOT FOUND`);
      allExists = false;
    }
  }

  console.log('\n');
  if (allExists) {
    console.log('✅ All 6 tables verified successfully!');
    console.log('Ready for Phase 2 (scraper development)\n');
    process.exit(0);
  } else {
    console.log('❌ Some tables are missing. Make sure schema.sql was executed.\n');
    process.exit(1);
  }
}

verifySchema();
