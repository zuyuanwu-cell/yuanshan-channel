// Run immediately after either Astro build. Supports root and subpath deployments.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (file) => fs.readFileSync(path.join('dist', file), 'utf8');
const sitemap = read('sitemap.xml');
const links = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
const home = links[0];
assert.ok(home && links.length > 1);
assert.equal(new Set(links).size, links.length);
assert.ok(read('robots.txt').includes('Sitemap: ' + home + 'sitemap.xml'));
assert.ok(read('llms.txt').includes(home + 'v1.json'));
const graph = new Map();
const markets = JSON.parse(read('v1/markets.json')).markets;
const sources = read('markets.txt');
const llms = read('llms.txt');
const updates = JSON.parse(read('v1/updates.json')).items.filter(
  (n) => n.kind === 'news' && !n.sample && !n.needs_review,
);
const titles = new Set();
const descriptions = new Set();
let count = 0,
  topics = 0,
  countries = 0,
  entries = 0;
assert.ok(llms.includes(home + 'markets.txt'));
for (const link of links) {
  assert.ok(link.startsWith(home), link);
  const pathname = link.slice(home.length);
  const html = read(pathname + 'index.html');
  assert.ok(html.includes(`rel="canonical" href="${link}"`), link);
  const title = html.match(/<title>(.*?)<\/title>/s)?.[1];
  const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
  assert.ok(title && !titles.has(title), '标题缺失或重复 ' + link);
  assert.ok(description && !descriptions.has(description), '摘要缺失或重复 ' + link);
  titles.add(title);
  descriptions.add(description);
  assert.doesNotMatch(html, /<meta name="robots" content="noindex/);
  const anchors = [...html.matchAll(/<a\s+[^>]*?href="([^"]+)"/g)].map(([, href]) => {
    const target = new URL(href, link);
    return target.origin + target.pathname;
  });
  graph.set(
    link,
    anchors.filter((url) => links.includes(url)),
  );
  const json = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(json, link);
  const nodes = JSON.parse(json[1])['@graph'];
  const topic = pathname.match(/^topics\/([^/]+)\/$/);
  if (topic) {
    const page = nodes.find((n) => n['@type'] === 'CollectionPage');
    const list = nodes.find((n) => n['@id'] === page.mainEntity['@id']);
    const expected = updates.filter((n) => n.tags.includes(topic[1])).map((n) => home + 'news/' + n.id + '/');
    assert.ok(expected.length && llms.includes(link), link);
    assert.deepEqual(list.itemListElement.map((n) => n.url).sort(), expected.sort());
    for (const url of expected) assert.ok(anchors.includes(url), url);
    topics++;
  }
  const market = markets.find((m) => pathname === 'compliance/' + m.id + '/');
  if (market) {
    const file = 'v1/markets/' + market.id + '/compliance.json';
    const data = JSON.parse(read(file));
    assert.equal(data.canonical, link);
    assert.ok(sources.includes(link) && sources.includes(home + file) && html.includes(home + file), link);
    const list = nodes.find((n) => n['@id'] === link + '#checklist');
    assert.equal(list.numberOfItems, data.market.items.length);
    for (const row of data.market.items) {
      assert.equal(row.permalink, link + '#' + row.id);
      const item = list.itemListElement.find((n) => n.item.url === row.permalink)?.item;
      assert.equal(item?.citation, row.official_url);
      assert.equal(item.description.startsWith('待核实'), !!row.needs_review);
      assert.ok(
        html.includes('id="' + row.id + '"') && html.includes('datetime="' + row.source_checked + '"'),
        row.permalink,
      );
      entries++;
    }
    countries++;
  }
  if (/^news\/.+\/$/.test(pathname)) {
    const article = nodes.find((node) => node['@type'] === 'NewsArticle');
    assert.equal(article.url, link);
    const data = article.encoding.contentUrl;
    assert.ok(data.startsWith(home), data);
    const { item, canonical, market_names } = JSON.parse(read(data.slice(home.length)));
    assert.equal(canonical, link);
    assert.deepEqual(article.spatialCoverage?.map((place) => place.name) ?? [], market_names);
    assert.equal(article.headline, item.title);
    assert.equal(article.citation, item.source_url);
    assert.equal(article.datePublished, item.date);
    assert.equal(article.dateModified, item.checked);
    count++;
  }
}
const rss = [...read('rss.xml').matchAll(/<item>\s*<title>[^<]+<\/title>\s*<link>([^<]+)<\/link>/g)];
assert.ok(count && rss.length);
for (const [, link] of rss) assert.ok(links.includes(link), link);
console.log(`已核对 ${links.length} 个规范网址、${count} 篇结构化文章和 ${rss.length} 条 RSS 链接`);

assert.equal(countries, markets.length);
assert.ok(topics && entries);
const reachable = new Set([home]);
for (const link of reachable) for (const target of graph.get(link)) reachable.add(target);
assert.deepEqual(
  links.filter((link) => !reachable.has(link)),
  [],
  '从首页无法通过静态链接到达',
);
console.log(`已核对 ${topics} 个专题、${countries} 个市场、${entries} 项来源和锚点，站点地图内无孤立页`);

const tariffs = JSON.parse(read('v1/hs-codes.json'));
assert.ok(tariffs.items.length > 0 && llms.includes(home + 'v1/hs-codes.json'));
const documents = new Map();
const tariffUrls = new Set();
for (const [code, rows] of Object.entries(Object.groupBy(tariffs.items, (row) => row.hs6))) {
  assert.match(code, /^\d{6}$/);
  const file = 'v1/hs-codes/' + code + '.json';
  const group = JSON.parse(read(file));
  assert.deepEqual(group.items, rows);
  for (const row of rows) {
    assert.ok(!tariffUrls.has(row.permalink), row.permalink);
    tariffUrls.add(row.permalink);
    const [page, anchor] = row.permalink.split('#');
    assert.ok(links.includes(page) && anchor, row.permalink);
    if (!documents.has(page)) {
      const html = read(page.slice(home.length) + 'index.html');
      documents.set(page, html);
      if (page !== home + 'hs-codes/') {
        const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])[
          '@graph'
        ];
        const dataset = graph.find((n) => n['@type'] === 'Dataset');
        assert.equal(dataset.distribution.contentUrl, home + file);
        assert.equal(dataset.version, tariffs.version);
      }
    }
    const html = documents.get(page);
    assert.ok(html.includes('id="' + anchor + '"'), row.permalink);
    assert.ok(html.includes(tariffs.legend[row.verification]), row.verification);
  }
}
console.log('已核对税则 API 与静态页面的 ' + tariffUrls.size + ' 个对应条目');
