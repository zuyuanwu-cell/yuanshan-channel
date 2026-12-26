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
let count = 0;
for (const link of links) {
  assert.ok(link.startsWith(home), link);
  const pathname = link.slice(home.length);
  const html = read(pathname + 'index.html');
  assert.ok(html.includes(`rel="canonical" href="${link}"`), link);
  const json = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(json, link);
  const nodes = JSON.parse(json[1])['@graph'];
  if (/^news\/.+\/$/.test(pathname)) {
    const article = nodes.find((node) => node['@type'] === 'NewsArticle');
    assert.equal(article.url, link);
    const data = article.encoding.contentUrl;
    assert.ok(data.startsWith(home), data);
    const { item } = JSON.parse(read(data.slice(home.length)));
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
