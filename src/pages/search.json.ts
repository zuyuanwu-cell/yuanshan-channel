import { tariffGroups } from '../lib/tariffs';
import { topics } from '../lib/topics';
import { getCompliance, getNews, getPlatforms, getSite } from '../lib/content';
import { url } from '../lib/format';
export function GET() {
  const site = getSite();
  return Response.json([
    ...site.nav.map((i) => ['导航', i.label, url(i.href)]),
    ['指南', '跨境美妆法规怎么查', url('/guides/cross-border-cosmetics-regulations')],
    ...tariffGroups().map(g=>['海关编码',g.code+' '+g.label,url(g.href),g.products.join(' ')]),
    ...topics().map((t) => ['专题', t.title, url(t.path), t.label + ' ' + t.intro]),
    ...getNews()
      .filter((n) => !n.sample)
      .map((n) => [
        n.needs_review ? '待核实' : site.categoryLabels[n.category],
        n.title,
        url('/news/' + n.slug),
        [n.summary, ...n.tags.map((t) => site.newsTags[t]), ...n.countries].join(' '),
      ]),
    ...getCompliance().map((c) => ['合规', c.name_zh, url('/compliance/' + c.country), c.country]),
    ...getPlatforms().map((p) => ['平台', p.name, url('/platforms#' + p.id), p.id]),
  ]);
}
