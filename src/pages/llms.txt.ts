import { topics } from '../lib/topics';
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
    '## 行业专题',
    ...topics().map((t) => `- [${t.title}](${link(t.path)}) · ${t.articles.length} 篇`),
    '',
    '## 公开数据',
    `- [海关编码与税率快照](${link('/v1/hs-codes.json')}) · 按六位编码访问 /v1/hs-codes/{hs6}.json。引用 permalink、核验状态 verification、日期 verified_date 和来源 source_url。缺失税率不等于零，六位编码不能代替当地完整税号。`,
    '每篇资讯的 JSON 包含 canonical、市场名称和 item。引用请链接 canonical 并核对 item.source_url。key_date 应按 label 解释，不一定是生效日期。',
    '合规清单按 market.items 逐项读取。保留 needs_review 标记，引用 permalink 和 official_url，source_checked 是来源核对日。',
    `- [各市场合规清单与 JSON 索引](${link('/markets.txt')})`,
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
