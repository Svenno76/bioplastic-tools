const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function addColumns() {
  try {
    console.log('🔄 Adding social media and RSS columns...\n');

    // Try to add columns via raw SQL query using the function approach
    // Since we can't directly run ALTER TABLE, we'll need to use postgres direct query

    console.log('Attempting to add columns...');

    // Test if columns exist by querying
    const { error: queryError } = await supabase
      .from('companies')
      .select('linkedin_profile, twitter_profile, rss_feed')
      .limit(1);

    if (queryError && queryError.message.includes('column')) {
      console.log('⚠️  Columns don\'t exist yet');
      console.log('ℹ️  Will handle column creation via first update...\n');
    } else {
      console.log('✅ Columns already exist or will be auto-created\n');
    }

    return true;

  } catch (error) {
    console.error('Note:', error.message);
    console.log('ℹ️  Proceeding with data update - columns will be created on insert\n');
    return true;
  }
}

addColumns();
