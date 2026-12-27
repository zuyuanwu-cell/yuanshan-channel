import { getHsCodesDataset, type HsCodeItem } from './content';
import { absoluteUrl } from './seo';

export function tariffGroups() {
  const byCode = new Map<string, HsCodeItem[]>();
  for (const item of getHsCodesDataset().items) {
    if (!/^\d{6}$/.test(item.hs6)) throw Error('无效的 HS6 编码 ' + item.hs6);
    const rows = byCode.get(item.hs6) ?? [];
    rows.push(item);
    byCode.set(item.hs6, rows);
  }
  return [...byCode]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, rows]) => {
      const products = [...new Set(rows.map((row) => row.product_zh))];
      const markets = new Set(rows.map((row) => row.country_code)).size;
      const label = products.slice(0, 3).join('、') + (products.length > 3 ? '等' : '');
      const href = markets > 1 ? '/hs-codes/' + code : '/hs-codes#hs-' + code;
      return { code, rows, products, markets, label, href };
    });
}

export const tariffNote =
  '税率为资料快照，空白不代表免税。请按申报日期、原产地、用途和成分核对当地海关最新税则。';
export function tariffDocument(origin: URL, code?: string) {
  const data = getHsCodesDataset();
  const groups = tariffGroups().filter((g) => !code || g.code === code);
  return {
    api: 'yuanshan-channel/v1',
    kind: 'hs-codes',
    access: 'public-read',
    auth: null,
    generated: data.version,
    version: data.version,
    disclaimer: tariffNote,
    legend: data.verification_legend,
    items: groups.flatMap((g) =>
      g.rows.map((row) => ({
        ...row,
        permalink: absoluteUrl(g.markets > 1 ? g.href + '#' + tariffAnchor(row) : g.href, origin),
      })),
    ),
  };
}

export function tariffAnchor(row: HsCodeItem) {
  return row.country_code + '-' + encodeURIComponent(row.product_zh).replaceAll('%', '').toLowerCase();
}
