const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function checkDuplicates() {
  console.log('🔍 Checking for duplicates...\n');

  // 1. Check for duplicate names
  console.log('1️⃣  Checking for duplicate NAMES...');
  const { data: nameDupes } = await supabase
    .from('companies')
    .select('name, COUNT(*) as count', { count: 'exact' })
    .group('name')
    .having('COUNT(*) > 1');

  if (nameDupes && nameDupes.length > 0) {
    console.log(`   ⚠️  Found ${nameDupes.length} duplicate names:\n`);
    nameDupes.forEach(dup => {
      console.log(`   "${dup.name}" — appears ${dup.count} times`);
    });
  } else {
    console.log('   ✅ No duplicate names\n');
  }

  // 2. Check for similar names (potential typos)
  console.log('2️⃣  Checking for SIMILAR names...');
  const { data: allCompanies } = await supabase
    .from('companies')
    .select('id, name')
    .order('name');

  const potentialDupes = [];
  for (let i = 0; i < allCompanies.length - 1; i++) {
    for (let j = i + 1; j < allCompanies.length; j++) {
      const name1 = allCompanies[i].name.toLowerCase();
      const name2 = allCompanies[j].name.toLowerCase();

      // Check for similar names (Levenshtein distance or simple checks)
      const similarity = levenshteinDistance(name1, name2);
      const maxLen = Math.max(name1.length, name2.length);
      const ratio = 1 - (similarity / maxLen);

      // Flag if 85%+ similar
      if (ratio > 0.85 && similarity < 5) {
        potentialDupes.push({
          name1: allCompanies[i].name,
          name2: allCompanies[j].name,
          similarity: Math.round(ratio * 100)
        });
      }
    }
  }

  if (potentialDupes.length > 0) {
    console.log(`   ⚠️  Found ${potentialDupes.length} potentially similar pairs:\n`);
    potentialDupes.forEach(pair => {
      console.log(`   "${pair.name1}" ≈ "${pair.name2}" (${pair.similarity}% similar)`);
    });
  } else {
    console.log('   ✅ No obviously similar names\n');
  }

  // 3. Check for identical URLs (shouldn't happen)
  console.log('3️⃣  Checking for duplicate URLs...');
  const { data: urlDupes } = await supabase
    .from('companies')
    .select('url, COUNT(*) as count')
    .group('url')
    .having('COUNT(*) > 1');

  if (urlDupes && urlDupes.length > 0) {
    console.log(`   ⚠️  Found ${urlDupes.length} duplicate URLs:\n`);
    urlDupes.forEach(dup => {
      console.log(`   "${dup.url}" — appears ${dup.count} times`);
    });
  } else {
    console.log('   ✅ No duplicate URLs\n');
  }

  // 4. Check for nearly identical URLs (case variations, http/https, www)
  console.log('4️⃣  Checking for similar URLs...');
  const urlMap = new Map();
  allCompanies.forEach(c => {
    const { data: comp } = supabase
      .from('companies')
      .select('url')
      .eq('id', c.id);
  });

  const { data: urls } = await supabase
    .from('companies')
    .select('name, url');

  const normalizedMap = new Map();
  urls.forEach(item => {
    const normalized = item.url
      .toLowerCase()
      .replace(/^https?:\/\/(www\.)?/, '')
      .replace(/\/$/, '');

    if (!normalizedMap.has(normalized)) {
      normalizedMap.set(normalized, []);
    }
    normalizedMap.get(normalized).push(item);
  });

  let similarUrlCount = 0;
  normalizedMap.forEach((items, normalized) => {
    if (items.length > 1) {
      similarUrlCount++;
      console.log(`   ⚠️  URL variations of: ${normalized}`);
      items.forEach(item => {
        console.log(`       - "${item.name}": ${item.url}`);
      });
      console.log('');
    }
  });

  if (similarUrlCount === 0) {
    console.log('   ✅ No URL variations found\n');
  }

  // 5. Summary
  console.log('━'.repeat(60));
  console.log('📊 Summary');
  console.log('━'.repeat(60));
  console.log(`Total companies: ${allCompanies.length}`);
  console.log(`Exact duplicate names: ${nameDupes?.length || 0}`);
  console.log(`Similar names: ${potentialDupes.length}`);
  console.log(`Duplicate URLs: ${urlDupes?.length || 0}`);
  console.log(`URL variations: ${similarUrlCount}`);
}

// Levenshtein distance algorithm
function levenshteinDistance(str1, str2) {
  const len1 = str1.length;
  const len2 = str2.length;
  const matrix = Array(len1 + 1).fill(null).map(() => Array(len2 + 1).fill(0));

  for (let i = 0; i <= len1; i++) matrix[i][0] = i;
  for (let j = 0; j <= len2; j++) matrix[0][j] = j;

  for (let i = 1; i <= len1; i++) {
    for (let j = 1; j <= len2; j++) {
      const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }

  return matrix[len1][len2];
}

checkDuplicates().catch(console.error);
