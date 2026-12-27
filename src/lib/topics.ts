import { getNews, getSite } from './content';

// Editorial navigation only. All facts and dates come from the articles.
const guides = [
  [
    'compliance',
    '化妆品出海备案与市场准入',
    '先确认销售市场与产品分类，再核对由谁注册、向谁通报、何时完成。对同一产品，分别查阅各目的地的合规清单。',
  ],
  [
    'ingredients',
    '各国化妆品禁限用成分',
    '核对原料名称、使用部位、浓度和产品类别。阅读新规时，分别记录征求意见、正式生效和库存过渡期限。',
  ],
  [
    'labeling',
    '海外化妆品标签与功效宣称',
    '对照包装、商品详情页和广告文案，逐一查找成分表、语言、责任人信息和警示语的适用要求。',
  ],
  [
    'fees',
    '跨境电商平台佣金与保证金',
    '核算成本时，先匹配站点、店铺类型和美妆类目，再区分佣金、保证金、活动费及结算周期。',
  ],
  [
    'customs',
    '美妆出口关税、清关与物流',
    '从产品用途和剂型查找海关编码，再按目的地核对进口税费、申报资料、运输及交付限制。',
  ],
  [
    'listing',
    '跨境美妆商品上架与内容规则',
    '从平台站点和经营模式入手，对照商品资质、标题图片、功效描述及内容发布要求。',
  ],
  [
    'penalties',
    '跨境平台违规处罚与店铺考核',
    '核对规则适用的卖家群体、考核时间段、触发条件和申诉期限，区分平台处罚与监管执法。',
  ],
] as const;

export function topics() {
  const news = getNews().filter((n) => !n.sample && !n.needs_review);
  return guides.flatMap(([id, title, intro]) => {
    const articles = news.filter((n) => n.tags.includes(id));
    if (!articles.length) return [];
    const updated = articles
      .map((n) => n.checked)
      .sort()
      .at(-1)!;
    return [{ id, path: '/topics/' + id, label: getSite().newsTags[id], title, intro, articles, updated }];
  });
}

export function topicPaths(): Map<string, string> {
  return new Map(topics().map((t) => [t.id, t.path]));
}
