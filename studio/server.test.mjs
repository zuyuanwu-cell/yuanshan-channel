import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { studio } from './server.mjs';

const editor = randomBytes(32).toString('hex'),
  agent = randomBytes(32).toString('hex');
const name = fs
  .readdirSync('content/news')
  .filter((n) => n.endsWith('.md'))
  .sort()
  .at(-1);
const slug = name.slice(0, -3);
const markdown = fs.readFileSync('content/news/' + name, 'utf8');
async function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ys-test-'));
  const news = path.join(dir, 'news');
  fs.mkdirSync(news);
  const server = studio({ editor, agent, news, drafts: path.join(dir, 'drafts') });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  function request(token, method = 'GET', suffix = '', data) {
    return fetch(base + '/api/news/' + slug + suffix, {
      method,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }
  return { request, base, file: path.join(news, name) };
}

test('角色隔离、校验、过期写入与人工审核', async (t) => {
  const { request, file } = await setup(t);
  assert.equal((await request('invalid')).status, 401);
  const { revision } = await (await request(agent)).json();
  assert.equal(
    (await request(agent, 'PUT', '', { markdown: markdown.replace('category:', 'wrong:'), revision })).status,
    422,
  );
  assert.equal((await request(agent, 'POST', '/validate', { markdown })).status, 200);
  const saved = await (await request(agent, 'PUT', '', { markdown, revision })).json();
  assert.equal(saved.draft, true);
  assert.equal(fs.existsSync(file), false);
  assert.equal((await request(agent, 'POST', '/apply', saved)).status, 403);
  assert.equal((await request(agent, 'DELETE', '', saved)).status, 403);
  assert.equal((await request(editor, 'PUT', '', { markdown, revision })).status, 409);
  assert.equal((await request(editor, 'POST', '/apply', { revision: saved.revision })).status, 200);
  assert.equal(fs.readFileSync(file, 'utf8'), markdown);
  const current = await (await request(editor)).json();
  assert.equal(current.draft, false);
  await request(agent, 'PUT', '', current);
  fs.appendFileSync(file, '\n');
  const changed = await (await request(editor)).json();
  assert.equal(changed.conflict, true);
  assert.equal((await request(editor, 'POST', '/apply', changed)).status, 409);
  assert.equal((await request(editor, 'DELETE', '', { revision: changed.revision })).status, 200);
});
test('MCP 逐行 JSON 读写草稿，默认只读及旧版帧兼容', async (t) => {
  const { base, file } = await setup(t);
  for (const write of [false, true]) {
    const child = spawn(process.execPath, ['mcp/server.mjs'], {
      env: { YS_AGENT_TOKEN: write ? agent : '', YS_STUDIO_URL: base },
    });
    t.after(() => child.kill());
    const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
    let id = 0;
    async function rpc(method, params = {}) {
      const json = JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params });
      child.stdin.write(
        write ? json + '\n' : 'Content-Length: ' + Buffer.byteLength(json) + '\r\n\r\n' + json,
      );
      if (!write) {
        const [chunk] = await once(child.stdout, 'data');
        return JSON.parse(chunk.toString().split('\r\n\r\n')[1]).result;
      }
      return JSON.parse((await lines.next()).value).result;
    }
    const list = await rpc('tools/list');
    assert.equal(
      list.tools.some((t) => t.name === 'save_draft'),
      write,
    );
    if (write) {
      const call = async (name, args) =>
        JSON.parse((await rpc('tools/call', { name, arguments: args })).content[0].text);
      const { revision } = await call('read_article', { slug });
      assert.ok((await call('validate_article', { slug, markdown })).valid);
      assert.ok((await call('save_draft', { slug, markdown, revision })).draft);
      assert.equal((await call('list_articles', { draft_only: true }))[0].slug, slug);
      assert.equal(fs.existsSync(file), false);
    }
    child.stdin.end();
  }
});
