const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Levenshtein distance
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

async function checkDuplicates() {
  console.log('🔍 Checking for duplicates...\n');

  // Fetch all companies
  const { data: allCompanies, error } = await supabase
    .from('companies')
    .select('id, name, url, industry');

  if (error) {
    console.error('Error fetching companies:', error.message);
    return;
  }

  console.log(`📊 Total companies: ${allCompanies.length}\n`);

  // 1. Check for duplicate names
  console.log('1️⃣  Checking for duplicate NAMES...');
  const nameMap = new Map();
  allCompanies.forEach(c => {
    if (!nameMap.has(c.name)) {
      nameMap.set(c.name, []);
    }
    nameMap.get(c.name).push(c);
  });

  const duplicateNames = Array.from(nameMap.entries())
    .filter(([name, items]) => items.length > 1);

  if (duplicateNames.length > 0) {
    console.log(`   ⚠️  Found ${duplicateNames.length} companies with duplicate names:\n`);
    duplicateNames.forEach(([name, items]) => {
      console.log(`   "${name}" (${items.length} copies):`);
      items.forEach(item => {
        console.log(`      - ${item.url}`);
      });
      console.log('');
    });
  } else {
    console.log('   ✅ No duplicate names\n');
  }

  // 2. Check for duplicate URLs
  console.log('2️⃣  Checking for duplicate URLs...');
  const urlMap = new Map();
  allCompanies.forEach(c => {
    if (!urlMap.has(c.url)) {
      urlMap.set(c.url, []);
    }
    urlMap.get(c.url).push(c);
  });

  const duplicateUrls = Array.from(urlMap.entries())
    .filter(([url, items]) => items.length > 1);

  if (duplicateUrls.length > 0) {
    console.log(`   ⚠️  Found ${duplicateUrls.length} duplicate URLs:\n`);
    duplicateUrls.forEach(([url, items]) => {
      console.log(`   "${url}"`);
      console.log(`      → ${items.map(i => i.name).join(', ')}\n`);
    });
  } else {
    console.log('   ✅ No duplicate URLs (UNIQUE constraint working)\n');
  }

  // 3. Check for similar names
  console.log('3️⃣  Checking for SIMILAR names (potential typos)...');
  const names = allCompanies.map(c => c.name);
  const similarPairs = [];

  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const name1 = names[i].toLowerCase();
      const name2 = names[j].toLowerCase();
      const dist = levenshteinDistance(name1, name2);
      const maxLen = Math.max(name1.length, name2.length);
      const similarity = 1 - (dist / maxLen);

      // Flag if >85% similar and short distance
      if (similarity > 0.85 && dist < 5) {
        similarPairs.push({
          name1: names[i],
          name2: names[j],
          similarity: Math.round(similarity * 100),
          distance: dist
        });
      }
    }
  }

  if (similarPairs.length > 0) {
    console.log(`   ⚠️  Found ${similarPairs.length} potentially similar pairs:\n`);
    similarPairs.slice(0, 10).forEach(pair => {
      console.log(`   "${pair.name1}"`);
      console.log(`   ≈ "${pair.name2}" (${pair.similarity}% similar)\n`);
    });
    if (similarPairs.length > 10) {
      console.log(`   ... and ${similarPairs.length - 10} more similar pairs\n`);
    }
  } else {
    console.log('   ✅ No obviously similar names\n');
  }

  // 4. Check for URL variations (http/https, www, trailing slash)
  console.log('4️⃣  Checking for URL VARIATIONS...');
  const normalizedMap = new Map();
  allCompanies.forEach(c => {
    const normalized = c.url
      .toLowerCase()
      .replace(/^https?:\/\/(www\.)?/, '')
      .replace(/\/$/, '');

    if (!normalizedMap.has(normalized)) {
      normalizedMap.set(normalized, []);
    }
    normalizedMap.get(normalized).push(c);
  });

  const urlVariations = Array.from(normalizedMap.entries())
    .filter(([norm, items]) => items.length > 1);

  if (urlVariations.length > 0) {
    console.log(`   ⚠️  Found ${urlVariations.length} URL variations:\n`);
    urlVariations.forEach(([normalized, items]) => {
      console.log(`   Base: ${normalized}`);
      items.forEach(item => {
        console.log(`      - "${item.name}": ${item.url}`);
      });
      console.log('');
    });
  } else {
    console.log('   ✅ No URL variations found\n');
  }

  // Summary
  console.log('━'.repeat(60));
  console.log('📊 DUPLICATE SUMMARY');
  console.log('━'.repeat(60));
  console.log(`✅ Total companies: ${allCompanies.length}`);
  console.log(`${duplicateNames.length > 0 ? '⚠️ ' : '✅ '}Exact duplicate names: ${duplicateNames.length}`);
  console.log(`${duplicateUrls.length > 0 ? '⚠️ ' : '✅ '}Duplicate URLs: ${duplicateUrls.length}`);
  console.log(`${similarPairs.length > 0 ? '⚠️ ' : '✅ '}Similar name pairs: ${similarPairs.length}`);
  console.log(`${urlVariations.length > 0 ? '⚠️ ' : '✅ '}URL variations: ${urlVariations.length}`);
  console.log('━'.repeat(60));
}

checkDuplicates().catch(console.error);
