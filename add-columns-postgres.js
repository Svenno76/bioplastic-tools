const { Client } = require('pg');
require('dotenv').config({ path: '.env.local' });

async function addColumnsViaPostgres() {
  const client = new Client({
    host: 'localhost',
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 5432,
  });

  try {
    console.log('🔄 Attempting to connect to local PostgreSQL...\n');
    await client.connect();
    console.log('✅ Connected to database\n');

    console.log('Adding columns...\n');
    await client.query(`
      ALTER TABLE companies
      ADD COLUMN IF NOT EXISTS linkedin_profile TEXT,
      ADD COLUMN IF NOT EXISTS twitter_profile TEXT,
      ADD COLUMN IF NOT EXISTS rss_feed TEXT;
    `);

    console.log('✅ Columns added successfully!\n');
    console.log('✨ Ready to scrape! Run: node scrape-social-profiles.js\n');

    await client.end();

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.log('\n⚠️  Local PostgreSQL not available\n');
    console.log('You need to add columns via Supabase Dashboard:\n');
    console.log('1. Go to https://supabase.com/dashboard');
    console.log('2. Select your project');
    console.log('3. SQL Editor → + New Query');
    console.log('4. Paste and run:\n');
    console.log(`
ALTER TABLE companies
ADD COLUMN IF NOT EXISTS linkedin_profile TEXT,
ADD COLUMN IF NOT EXISTS twitter_profile TEXT,
ADD COLUMN IF NOT EXISTS rss_feed TEXT;
    `);
    console.log('\n5. Then run: node scrape-social-profiles.js\n');

    try {
      await client.end();
    } catch (e) {
      // ignore
    }
  }
}

addColumnsViaPostgres();
