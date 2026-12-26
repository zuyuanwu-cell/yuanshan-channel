import type { NewsItem } from './types';
export function illustration(item: NewsItem) {
  const title = item.title;
  const index = /物流|包裹|直邮|运输|退货|运费/.test(title)
    ? 2
    : /防晒|紫外/.test(title)
      ? 4
      : /淡斑|成分|配方|精油/.test(title)
        ? 3
        : /彩妆|口红|佣金/.test(title)
          ? 5
          : item.category === 'rules'
            ? 0
            : 1;
  return '/editorial/story-' + index + '.webp';
}
