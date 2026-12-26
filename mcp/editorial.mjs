const slug = { type: 'string', pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}-[a-z0-9]+(-[a-z0-9]+)*$' };
const markdown = {
  type: 'string',
  description: '完整 YAML frontmatter 和 Markdown 正文，未核实内容必须标 needs_review: true',
};
const revision = { type: 'string', description: '从 read_article 返回的 revision，创建新稿时也须先读' };
function tool(name, description, properties, required = Object.keys(properties)) {
  return {
    name,
    description,
    inputSchema: { type: 'object', properties, required, additionalProperties: false },
  };
}
export const editorialTools = [
  tool(
    'list_articles',
    '检索内容库与草稿，返回标题、标识和审核状态。',
    { query: { type: 'string' }, draft_only: { type: 'boolean' } },
    [],
  ),
  tool('read_article', '按标识读取原文、草稿和版本；新标识返回空正文及初始版本。', { slug }),
  tool('validate_article', '在内存中校验提案，不写文件。', { slug, markdown }),
  tool('save_draft', '保存校验通过的草稿，交由人工复核。不会发布。', { slug, markdown, revision }),
];
export async function editorialCall(name, input) {
  const base = new URL(process.env.YS_STUDIO_URL || 'http://127.0.0.1:4183');
  if (
    base.protocol !== 'https:' &&
    !(base.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname))
  )
    throw Error('远程编辑台必须使用 HTTPS');
  const list = name === 'list_articles',
    save = name === 'save_draft',
    check = name === 'validate_article';
  if (!list && (typeof input.slug !== 'string' || !new RegExp(slug.pattern).test(input.slug)))
    throw Error('文章标识无效');
  const url = new URL('/api/news' + (list ? '' : '/' + input.slug) + (check ? '/validate' : ''), base);
  const res = await fetch(url, {
    method: save ? 'PUT' : check ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + process.env.YS_AGENT_TOKEN, 'Content-Type': 'application/json' },
    body: save || check ? JSON.stringify({ markdown: input.markdown, revision: input.revision }) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || String(res.status));
  if (list) {
    const q = String(input.query ?? '').toLowerCase();
    return data.items.filter(
      (row) => (!input.draft_only || row.draft) && (row.title + row.slug).toLowerCase().includes(q),
    );
  }
  if (save) return { slug: data.slug, revision: data.revision, draft: data.draft };
  return data;
}
