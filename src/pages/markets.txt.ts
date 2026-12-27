import type { APIRoute } from 'astro';
import { getCompliance, complianceUpdated } from '../lib/content';
import { absoluteUrl } from '../lib/seo';

export const GET: APIRoute = ({ site, url }) => {
  const link = (path: string) => absoluteUrl(path, site ?? url);
  const rows = getCompliance().map((m) => {
    const pending = m.items.filter((i) => i.needs_review).length;
    return `- [${m.name_zh}](${link('/compliance/' + m.country)}) · ${m.region} · ${m.items.length} 项，${pending} 项待核实 · 最近核对 ${complianceUpdated(m)} · [JSON](${link('/v1/markets/' + m.country + '/compliance.json')})`;
  });
  return new Response(
    [
      '# 远山频道 · 美妆日化出海合规索引',
      '',
      '> 按条目引用 permalink 和 official_url，以主管机构最新原文为准。来源核对日不代表法规生效日，待核实条目不能作为确定依据。',
      '',
      ...rows,
    ].join('\n'),
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
};
