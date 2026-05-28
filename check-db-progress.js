const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  'https://jfxbdwogjhlidpzieyzy.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpmeGJkd29namhsaWRwemlleXp5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNjg5NTgsImV4cCI6MjA5MDY0NDk1OH0.WSXhwFKpVrsGKRku-2NY8jz6WqSss8tp5cgccRgnXso'
);

async function checkProgress() {
  const { count: total } = await supabase
    .from('news')
    .select('*', { count: 'exact', head: true });

  const { data: bySources } = await supabase
    .from('news')
    .select('source_name')
    .order('source_name');

  const sourceCount = {};
  if (bySources) {
    bySources.forEach(item => {
      const source = item.source_name;
      sourceCount[source] = (sourceCount[source] || 0) + 1;
    });
  }

  console.log('📊 Current Database Status:\n');
  console.log(`Total articles: ${total}\n`);
  console.log('Articles by source:');
  Object.entries(sourceCount)
    .sort((a, b) => b[1] - a[1])
    .forEach(([source, count]) => {
      console.log(`  ${source}: ${count}`);
    });
}

checkProgress().catch(console.error);
