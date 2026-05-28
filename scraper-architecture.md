# Unified Multi-Source News Scraper Architecture

## Overview
Single scraper handling 4 data sources for 10 POC companies:
- **RSS Feeds** (9 feeds) — Already working ✅
- **LinkedIn** (9 company pages) — Via MCP 🔄
- **Twitter** (9 accounts) — Via Playwright 🔄
- **News Pages** (10 pages) — Via Cheerio 🔄

## Source Strategy & Implementation

### 1. RSS Feeds ✅ ACTIVE
**Method:** rss-parser library
**Status:** Working (Biome Bioplastics tested)
**Pros:** 
- Most reliable
- No authentication needed
- Direct feed URLs

**Cons:**
- Not all companies offer RSS
- Old content (2021-2023 dates)

**Example Flow:**
```
RSS URL → Parse → Filter (4 weeks) → Insert DB
```

---

### 2. LinkedIn Posts 🔄 READY
**Method:** LinkedIn MCP Tool (via mcp__linkedin__get_company_posts)
**Status:** Ready for implementation
**Pros:**
- Official company updates
- Real engagement metrics
- More frequent posts
- Deduplicated content

**Cons:**
- Requires MCP authentication
- API rate limits
- Need to extract metadata

**Implementation:**
```javascript
// 1. Get company posts via MCP
const posts = await mcp__linkedin__get_company_posts(companyName);

// 2. Extract article data
const articles = posts.map(post => ({
  title: post.title || post.text.substring(0, 100),
  url: post.url,
  summary: post.text,
  published_at: new Date(post.date).toISOString(),
  source_name: `${company.name} - LinkedIn`,
  source_url: company.linkedin_url,
  company: [company.name]
}));

// 3. Filter & insert
const recent = articles.filter(a => isRecentArticle(a.published_at));
await insertArticles(recent);
```

---

### 3. Twitter Posts 🔄 READY
**Method:** Playwright browser automation
**Status:** Ready for implementation (Playwright already installed)
**Pros:**
- Real-time company announcements
- News & updates
- Engagement indicators
- Easy to detect links to articles

**Cons:**
- Web scraping (fragile to layout changes)
- Slower than API
- Rate limiting from browser

**Implementation:**
```javascript
// 1. Navigate to Twitter profile
await page.goto(company.twitter_url);
await page.waitForSelector('[data-testid="tweet"]');

// 2. Extract tweets
const tweets = await page.$$eval('[data-testid="tweet"]', els =>
  els.map(el => ({
    text: el.textContent,
    link: el.querySelector('a')?.href,
    timestamp: el.querySelector('time')?.datetime
  }))
);

// 3. Parse for articles & links
const articles = tweets
  .filter(t => t.link && t.timestamp)
  .map(t => ({
    title: t.text.substring(0, 100),
    url: t.link,
    summary: t.text,
    published_at: new Date(t.timestamp).toISOString(),
    source_name: `${company.name} - Twitter`,
    source_url: company.twitter_url,
    company: [company.name]
  }));

await insertArticles(articles.filter(a => isRecentArticle(a.published_at)));
```

---

### 4. Company News Pages 🔄 READY
**Method:** Cheerio HTML parser + web scraping
**Status:** Ready for implementation
**Pros:**
- Company-controlled content
- Highest authority
- Official press releases
- Good date metadata

**Cons:**
- Highly variable HTML structure
- Need per-company selectors
- No standardized format

**Implementation:**
```javascript
// 1. Fetch news page HTML
const response = await fetch(company.news_page);
const html = await response.text();
const $ = cheerio.load(html);

// 2. Extract articles (generic CSS selectors)
const articles = $('article, .post, .news-item, [data-type="article"]')
  .map((_, el) => ({
    title: $(el).find('h2, h3, .title').text().trim(),
    url: $(el).find('a[href*="/news"]').attr('href'),
    summary: $(el).find('p, .summary').text().trim(),
    published_at: $(el).find('time, .date').attr('datetime') || new Date(),
    source_name: `${company.name} - News Page`,
    source_url: company.news_page,
    company: [company.name]
  }))
  .get()
  .filter(a => a.url && a.title);

await insertArticles(articles.filter(a => isRecentArticle(a.published_at)));
```

---

## Deduplication Strategy

Since articles may appear in multiple sources (RSS + LinkedIn + News Page):

```javascript
// Before insert, check for duplicates
async function dedupArticles(articles) {
  const urls = articles.map(a => a.url);
  
  // Check if already in database
  const { data: existing } = await supabase
    .from('news')
    .select('url')
    .in('url', urls);
  
  const existingUrls = new Set(existing.map(e => e.url));
  return articles.filter(a => !existingUrls.has(a.url));
}
```

---

## Daily Execution

```javascript
// Run once per day at 8 AM
async function dailyScrape() {
  const allArticles = [];
  
  for (const company of POC_COMPANIES) {
    // All sources in parallel
    const [rss, linkedin, twitter, news] = await Promise.all([
      scrapeRSS(company),
      scrapeLinkeDIn(company),
      scrapeTwitter(company),
      scrapeNewsPage(company)
    ]);
    
    allArticles.push(...rss.articles, ...linkedin.articles, ...twitter.articles, ...news.articles);
  }
  
  // Deduplicate
  const unique = await dedupArticles(allArticles);
  
  // Insert
  const inserted = await insertArticles(unique);
  
  // Log
  console.log(`${new Date().toISOString()}: Inserted ${inserted} articles`);
}
```

---

## Recommendation: Execution Order

1. **Phase 1:** LinkedIn scraper (MCP) — Most reliable, real-time
2. **Phase 2:** RSS feeds cleanup — Fix broken feeds
3. **Phase 3:** News page scraper — Company authority + freshness
4. **Phase 4:** Twitter scraper — Real-time + engagement

**Rationale:** LinkedIn + News Pages = 80% of fresh, high-quality articles
