import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { execFile } from 'node:child_process';
import { load, JSON_SCHEMA } from 'js-yaml';

const root = fileURLToPath(new URL('../', import.meta.url));
const slugPattern = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const revision = (text) => createHash('sha256').update(text).digest('hex');
const problem = (status, message) => Object.assign(new Error(message), { status });
const same = (a, b) => Boolean(b) && timingSafeEqual(Buffer.from(revision(a)), Buffer.from(revision(b)));
const files = new Map([
  ['/', 'index.html'],
  ['/app.js', 'app.js'],
  ['/app.css', 'app.css'],
]);

function read(file) {
  if (!fs.existsSync(file)) return '';
  if (!fs.lstatSync(file).isFile()) throw problem(400, '文件类型无效');
  return fs.readFileSync(file, 'utf8');
}
function write(file, text) {
  const tmp = path.join(path.dirname(file), '.' + randomUUID() + '.tmp');
  try {
    fs.writeFileSync(tmp, text, { flag: 'wx', mode: 0o600 });
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
function metadata(markdown) {
  const front = /^---\r?\n([\s\S]+?)\r?\n---(?:\r?\n|$)/.exec(markdown);
  if (!front) throw problem(422, '需要 YAML 元数据和 Markdown 正文');
  try {
    const data = load(front[1], { schema: JSON_SCHEMA });
    if (!data || typeof data !== 'object') throw new Error();
    return data;
  } catch {
    throw problem(422, '无法解析 YAML 元数据');
  }
}
function validate(slug, markdown) {
  const meta = metadata(markdown);
  if (
    !/^https?:\/\//i.test(meta.source_url) ||
    /(?:javascript|vbscript)\s*:/i.test(markdown.replace(/[\u0000-\u0020]/g, ''))
  )
    throw problem(422, '请检查来源地址与链接协议');
  return new Promise((resolve, reject) => {
    const child = execFile(
      process.execPath,
      ['scripts/validate-content.mjs', '--preview-news'],
      {
        cwd: root,
        timeout: 15000,
        env: { PATH: process.env.PATH },
      },
      (error, _, stderr) => {
        if (error) reject(problem(422, stderr.slice(0, 1800) || '校验未完成'));
        else resolve();
      },
    );
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify({ name: slug + '.md', markdown }));
  });
}
async function body(req) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw problem(415, '需要 JSON');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    if ((size += chunk.length) > 512 * 1024) throw problem(413, '请求超过 512 KiB');
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString());
    if (data && typeof data === 'object') return data;
  } catch {}
  throw problem(400, 'JSON 格式错误');
}
export function studio({
  editor,
  agent,
  news = path.join(root, 'content/news'),
  drafts = path.resolve(root, '../.yuanshan-studio/drafts'),
}) {
  if (!editor || editor.length < 32 || (agent && (agent.length < 32 || agent === editor)))
    throw new Error('请设置独立的 YS_EDITOR_TOKEN 和可选的 YS_AGENT_TOKEN，至少 32 个字符');
  fs.mkdirSync(drafts, { recursive: true, mode: 0o700 });
  function state(slug) {
    const source = read(path.join(news, slug + '.md'));
    const raw = read(path.join(drafts, slug + '.json'));
    const draft = raw ? JSON.parse(raw) : null;
    return {
      slug,
      source,
      markdown: draft?.markdown ?? source,
      revision: revision(JSON.stringify([source, raw])),
      draft: !!draft,
      conflict: !!draft && draft.base !== revision(source),
    };
  }
  let pending = false;
  return http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'",
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const send = (data, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    };
    try {
      const route = req.url.split('?')[0];
      if (req.method === 'GET' && files.has(route)) {
        res.setHeader(
          'Content-Type',
          { '/': 'text/html', '/app.js': 'text/javascript', '/app.css': 'text/css' }[route] +
            '; charset=utf-8',
        );
        return res.end(read(path.join(root, 'studio', files.get(route))));
      }
      const key = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '';
      const admin = same(key, editor);
      if (!admin && !same(key, agent)) throw problem(401, '访问令牌无效');
      if (req.method === 'GET' && route === '/api/news') {
        const names = [
          ...fs.readdirSync(news).map((f) => f.replace(/\.md$/, '')),
          ...fs.readdirSync(drafts).map((f) => f.replace(/\.json$/, '')),
        ];
        const items = [...new Set(names)]
          .filter((s) => slugPattern.test(s))
          .sort()
          .reverse()
          .map((slug) => {
            const { markdown, draft, conflict } = state(slug);
            const { title, category, needs_review } = metadata(markdown);
            return { slug, title, category, draft, conflict, needs_review };
          });
        return send({ role: admin ? 'editor' : 'agent', items });
      }
      const [, slug, action] = /^\/api\/news\/([^/]+)(?:\/(validate|apply))?$/.exec(route) ?? [];
      if (!slug || slug.length > 180 || !slugPattern.test(slug)) throw problem(404, '文章标识无效');
      const current = state(slug);
      if (!action && req.method === 'GET') return send(current);
      if (req.method === 'DELETE' && !action) {
        if (!admin) throw problem(403, '仅编辑可丢弃草稿');
        if ((await body(req)).revision !== state(slug).revision) throw problem(409, '版本已变化');
        fs.rmSync(path.join(drafts, slug + '.json'), { force: true });
        return send(state(slug));
      }
      if (req.method !== (action ? 'POST' : 'PUT')) throw problem(405, '方法无效');
      if (action === 'apply' && !admin) throw problem(403, '仅编辑可写入内容库');
      const data = await body(req);
      const markdown = action === 'apply' ? current.markdown : data.markdown;
      if (typeof markdown !== 'string') throw problem(400, '缺少 markdown');
      if (action !== 'validate' && (current.conflict || current.revision !== data.revision))
        throw problem(409, '版本已变化，请重新加载并比对原文');
      if (action === 'apply' && !current.draft) throw problem(409, '请先保存草稿');
      if (pending) throw problem(429, '正在校验其他稿件，请稍后重试');
      pending = true;
      try {
        await validate(slug, markdown);
      } finally {
        pending = false;
      }
      if (action === 'validate') return send({ valid: true });
      if (state(slug).revision !== current.revision) throw problem(409, '校验期间版本已变化');
      const file = path.join(drafts, slug + '.json');
      if (action === 'apply') {
        write(path.join(news, slug + '.md'), markdown);
        fs.unlinkSync(file);
      } else {
        write(file, JSON.stringify({ markdown, base: revision(current.source), id: randomUUID() }));
      }
      return send(state(slug));
    } catch (err) {
      send({ error: err.status ? err.message : '服务内部错误' }, err.status ?? 500);
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  studio({ editor: process.env.YS_EDITOR_TOKEN, agent: process.env.YS_AGENT_TOKEN }).listen(
    4183,
    '127.0.0.1',
    () => console.log('远山编辑台已启动 · 127.0.0.1:4183'),
  );
}
