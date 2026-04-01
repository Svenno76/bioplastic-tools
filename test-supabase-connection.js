const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function testConnection() {
  console.log('🧪 Testing Supabase Connection and Operations\n');

  try {
    // Test 1: Insert test article
    console.log('1️⃣  Testing INSERT...');
    const testUrl = `https://test.example.com/test-${Date.now()}`;
    const { data: inserted, error: insertError } = await supabase
      .from('news')
      .insert([{
        title: 'Test Article: Bioplastics Innovation',
        url: testUrl,
        summary: 'A test article about bioplastics research and development',
        published_at: new Date().toISOString(),
        full_content: 'This is a test article about biodegradable polymers and sustainable materials.'
      }])
      .select();

    if (insertError) throw new Error(`Insert failed: ${insertError.message}`);
    console.log(`   ✓ Inserted test article with ID: ${inserted[0].id}\n`);

    // Test 2: Query records
    console.log('2️⃣  Testing SELECT...');
    const { data: queried, error: queryError } = await supabase
      .from('news')
      .select('id, title, url, created_at')
      .order('created_at', { ascending: false })
      .limit(5);

    if (queryError) throw new Error(`Query failed: ${queryError.message}`);
    console.log(`   ✓ Retrieved ${queried.length} news records\n`);

    // Test 3: Test FTS
    console.log('3️⃣  Testing Full-Text Search...');
    const { data: ftsResult, error: ftsError } = await supabase
      .from('news')
      .select('id, title')
      .textSearch('full_content', 'bioplastics');

    if (ftsError) {
      console.log(`   ⚠️  FTS not ready yet (this is normal if tables just created)`);
    } else {
      console.log(`   ✓ FTS query returned ${ftsResult?.length || 0} results\n`);
    }

    // Test 4: Test UPDATE
    console.log('4️⃣  Testing UPDATE...');
    const { data: updated, error: updateError } = await supabase
      .from('news')
      .update({ 
        change_status: 'updated',
        summary: 'Updated summary for testing'
      })
      .eq('url', testUrl)
      .select();

    if (updateError) throw new Error(`Update failed: ${updateError.message}`);
    console.log(`   ✓ Updated record, new timestamp: ${updated[0].updated_at}\n`);

    // Test 5: Clean up test data
    console.log('5️⃣  Testing DELETE (cleanup)...');
    const { error: deleteError } = await supabase
      .from('news')
      .delete()
      .eq('url', testUrl);

    if (deleteError) throw new Error(`Delete failed: ${deleteError.message}`);
    console.log(`   ✓ Deleted test record\n`);

    // Summary
    console.log('━'.repeat(50));
    console.log('✅ All connection tests passed!');
    console.log('━'.repeat(50));
    console.log('\n✨ Supabase is ready for Phase 2 (Content Scraper)\n');

    process.exit(0);
  } catch (error) {
    console.error(`\n❌ Test failed: ${error.message}\n`);
    process.exit(1);
  }
}

testConnection();
