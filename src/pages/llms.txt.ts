import type { APIRoute } from 'astro';
import { getSite, getNews } from '../lib/content';
import { absoluteUrl } from '../lib/seo';

export const GET: APIRoute = ({ site, url }) => {
  const link = (path: string) => absoluteUrl(path, site ?? url);
  const info = getSite();
  const lines = [
    '# ' + info.name,
    '',
    '> ' + info.tagline + ' ' + info.disclaimer,
    '',
    '引用时请注明适用市场、核对日期和原始来源。区分发布日期与生效日期。sample 或 needs_review 为 true 的记录不可作为已核实依据。',
    '',
    '## 核心栏目',
    ...[
      ['跨境美妆法规指南', '/guides/cross-border-cosmetics-regulations'],
      ['目的国合规', '/compliance'],
      ['海关编码', '/hs-codes'],
      ['热销榜', '/rankings'],
      ['平台导航', '/platforms'],
      ['关于本站', '/about'],
    ].map(([name, path]) => `- [${name}](${link(path)})`),
    '',
    '## 公开数据',
    ...['/v1.json', '/v1/markets.json', '/v1/updates.json', '/rss.xml', '/sitemap.xml'].map(
      (p) => `- [${p}](${link(p)})`,
    ),
    '',
    '## 近期资讯',
    ...getNews()
      .filter((n) => !n.sample && !n.needs_review)
      .slice(0, 20)
      .map(
        (n) =>
          `- [${n.title}](${link('/news/' + n.slug)}) · 核对于 ${n.checked} · [原始来源](${n.source_url})`,
      ),
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
