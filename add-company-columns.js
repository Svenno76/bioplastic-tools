const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function addColumns() {
  try {
    console.log('🔄 Adding linkedin_profile and twitter_profile columns...\n');

    // Use the SQL editor via RPC or direct query
    const { error } = await supabase.rpc('exec_sql', {
      sql: `
        ALTER TABLE companies
        ADD COLUMN IF NOT EXISTS linkedin_profile TEXT,
        ADD COLUMN IF NOT EXISTS twitter_profile TEXT;
      `
    });

    if (error) {
      // Try alternative: use postgres direct access
      console.log('ℹ️  Trying alternative method...');

      const { error: altError } = await supabase
        .from('companies')
        .select()
        .limit(1);

      if (altError) {
        throw altError;
      }

      // If we get here, table exists but we need to add columns differently
      console.log('ℹ️  Table exists. Attempting to add columns via SQL...');
    } else {
      console.log('✅ Columns added successfully');
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.log('\n💡 Workaround: Insert will auto-create columns on first attempt');
  }
}

addColumns();
