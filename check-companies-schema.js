const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  'https://jfxbdwogjhlidpzieyzy.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpmeGJkd29namhsaWRwemlleXp5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNjg5NTgsImV4cCI6MjA5MDY0NDk1OH0.WSXhwFKpVrsGKRku-2NY8jz6WqSss8tp5cgccRgnXso'
);

async function checkSchema() {
  const { data, error } = await supabase
    .from('companies')
    .select('*')
    .limit(1);

  if (error) {
    console.log('Error:', error);
    return;
  }

  if (data && data.length > 0) {
    console.log('Companies table schema:');
    console.log(Object.keys(data[0]));
  }

  // Count companies with news_page_url
  const { data: counted, error: err2 } = await supabase
    .from('companies')
    .select('*', { count: 'exact', head: true });

  console.log('\nTotal companies:', counted?.length || 'unknown');

  // Count with news_page_url
  const { count: withUrl } = await supabase
    .from('companies')
    .select('*', { count: 'exact', head: true })
    .not('news_page_url', 'is', null);

  console.log('Companies with news_page_url:', withUrl);
}

checkSchema().catch(console.error);
