require('dotenv').config({ path: '.env.local' });
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function main() {
  const { error } = await supabase.rpc('exec_sql', {
    sql: 'ALTER TABLE news ADD COLUMN IF NOT EXISTS description TEXT;'
  });

  if (error) {
    // exec_sql RPC may not exist — try a raw query via the REST API isn't possible,
    // so fall back to checking if the column already exists
    console.log('RPC not available, trying direct column check...');
    const { data, error: checkError } = await supabase
      .from('news')
      .select('description')
      .limit(1);
    if (!checkError) {
      console.log('Column already exists.');
      return;
    }
    console.error('Migration failed:', error.message);
    console.log('\nRun this SQL manually in Supabase SQL editor:');
    console.log('ALTER TABLE news ADD COLUMN IF NOT EXISTS description TEXT;');
    process.exit(1);
  }

  console.log('Column added successfully.');
}

main();
