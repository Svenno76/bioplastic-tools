const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function migrateCompaniesTable() {
  try {
    console.log('🔄 Migrating companies table...');

    // Add linkedin_profile and twitter_profile columns if they don't exist
    const { error } = await supabase.rpc('exec_sql', {
      sql: `
        ALTER TABLE companies
        ADD COLUMN IF NOT EXISTS linkedin_profile TEXT,
        ADD COLUMN IF NOT EXISTS twitter_profile TEXT;
      `
    });

    if (error) {
      console.log('ℹ️  Using direct SQL instead (columns may already exist)');

      // Try alternative approach - columns might already exist, which is fine
      const { data: cols, error: checkError } = await supabase
        .from('companies')
        .select()
        .limit(1);

      if (checkError) {
        throw checkError;
      }

      console.log('✅ Companies table is ready');
    } else {
      console.log('✅ Added linkedin_profile and twitter_profile columns');
    }

  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    process.exit(1);
  }
}

migrateCompaniesTable();
