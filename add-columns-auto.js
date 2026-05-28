const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function addColumnsToCompaniesTable() {
  try {
    console.log('🔄 Adding columns to companies table...\n');

    // Try method 1: Using exec_sql RPC function
    console.log('Attempting to add columns...');
    const { error: rpcError } = await supabase.rpc('exec_sql', {
      sql: `ALTER TABLE companies
            ADD COLUMN IF NOT EXISTS linkedin_profile TEXT,
            ADD COLUMN IF NOT EXISTS twitter_profile TEXT,
            ADD COLUMN IF NOT EXISTS rss_feed TEXT;`
    });

    if (!rpcError) {
      console.log('✅ Columns added successfully via RPC!\n');
      return true;
    }

    // Try method 2: Direct update attempt to trigger column creation
    console.log('Trying alternative method...\n');

    const { data: companies } = await supabase
      .from('companies')
      .select('id')
      .limit(1);

    if (companies && companies.length > 0) {
      const { error: updateError } = await supabase
        .from('companies')
        .update({
          linkedin_profile: null,
          twitter_profile: null,
          rss_feed: null,
        })
        .eq('id', companies[0].id)
        .select();

      if (!updateError) {
        console.log('✅ Columns created via update!\n');
        return true;
      } else if (updateError.message.includes('column')) {
        console.log('⚠️  Columns don\'t exist and can\'t be auto-created this way\n');
      }
    }

    // If we get here, we need manual intervention
    console.log('❌ Could not add columns automatically\n');
    console.log('📋 MANUAL STEP REQUIRED:\n');
    console.log('1. Go to https://supabase.com/dashboard');
    console.log('2. Select your project');
    console.log('3. Go to SQL Editor (left sidebar)');
    console.log('4. Click "+ New Query"');
    console.log('5. Paste this SQL:\n');
    console.log('---');
    console.log(`ALTER TABLE companies
ADD COLUMN IF NOT EXISTS linkedin_profile TEXT,
ADD COLUMN IF NOT EXISTS twitter_profile TEXT,
ADD COLUMN IF NOT EXISTS rss_feed TEXT;`);
    console.log('---\n');
    console.log('6. Click "▶ Run"');
    console.log('7. Then run: node scrape-social-profiles.js\n');

    return false;

  } catch (error) {
    console.error('Error:', error.message);
    return false;
  }
}

addColumnsToCompaniesTable().then(success => {
  if (success) {
    console.log('✨ Ready to scrape! Run: node scrape-social-profiles.js\n');
  }
});
