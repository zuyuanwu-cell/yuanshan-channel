const $ = (selector) => document.querySelector(selector);
let token = '',
  current,
  items = [],
  role,
  busy = false,
  timer;
function notify(message, error = false) {
  const out = $('output');
  out.textContent = message;
  out.classList.toggle('error', error);
  clearTimeout(timer);
  timer = setTimeout(() => (out.textContent = ''), error ? 12000 : 4000);
}
async function run(task) {
  if (busy) return;
  busy = true;
  $('main').inert = true;
  try {
    await task();
  } catch (err) {
    notify(err.message, true);
  } finally {
    busy = false;
    $('main').inert = false;
  }
}
async function api(route = '', method = 'GET', data) {
  const res = await fetch('/api/news' + route, {
    method,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const json = await res.json();
  if (!res.ok) throw Error(json.error);
  return json;
}
function dirty() {
  return current && $('#text').value !== current.markdown;
}
function canLeave() {
  return !dirty() || confirm('将丢失尚未保存的修改，继续吗？');
}
window.onbeforeunload = (e) => {
  if (dirty()) e.preventDefault();
};
function render() {
  const q = $('#search').value.toLowerCase();
  const filter = $('#filter').value;
  const list = $('#list');
  list.replaceChildren();
  for (const row of items) {
    if ((filter && !row[filter]) || !(row.title + row.slug).toLowerCase().includes(q)) continue;
    const btn = document.createElement('button');
    const meta = document.createElement('small');
    meta.textContent =
      row.slug.slice(0, 10) +
      ' · ' +
      (row.conflict ? '版本冲突' : row.draft ? '待审草稿' : row.needs_review ? '待核实' : '内容库');
    btn.append(meta, row.title);
    btn.classList.toggle('selected', current?.slug === row.slug);
    btn.onclick = () =>
      run(async () => {
        if (canLeave()) openArticle(await api('/' + row.slug));
      });
    list.append(btn);
  }
  $('#count').textContent = list.childElementCount + ' 篇';
}
function controls() {
  $('#apply').hidden = $('#discard').hidden = role !== 'editor' || !current?.draft;
  $('#apply').disabled = dirty() || current?.conflict;
}
function openArticle(data) {
  current = data;
  $('#edit').hidden = false;
  $('#headline').textContent = data.conflict
    ? '版本冲突，请先备份草稿并对照原文'
    : data.draft
      ? '审核草稿'
      : data.slug
        ? '编辑文章'
        : '新建文章';
  $('#slug').value = data.slug;
  $('#slug').readOnly = !!data.slug;
  $('#text').value = data.markdown;
  $('pre').textContent = data.source || '新稿，暂无原文';
  $('details').open = false;
  controls();
  render();
}
async function refresh() {
  ({ items, role } = await api());
  $('#role').textContent = role === 'editor' ? '编辑 · 审核权限' : 'AGENT · 草稿权限';
  render();
}
$('#login').onsubmit = (e) => {
  e.preventDefault();
  run(async () => {
    token = $('#token').value.trim();
    $('#token').value = '';
    await refresh();
    $('#login').hidden = true;
    $('main').hidden = $('#logout').hidden = false;
  });
};
$('#logout').onclick = () => {
  if (canLeave()) {
    current = null;
    location.reload();
  }
};
$('#search').oninput = $('#filter').onchange = render;
$('#text').oninput = controls;
$('#new').onclick = () => {
  if (!canLeave()) return;
  const date = new Date().toISOString().slice(0, 10);
  openArticle({ slug: '', markdown: '', source: '' });
  $('#slug').value = date + '-';
  $('#text').value = `---
title: ""
date: "${date}"
category: regulation
platforms: []
countries: []
tags: ["compliance"]
source_url: ""
source_name: ""
checked: "${date}"
summary: ""
needs_review: true
sample: false
---

## 主要变化

## 影响范围

## 原始来源
`;
  $('#slug').focus();
};
for (const id of ['save', 'validate', 'apply', 'discard']) {
  $('#' + id).onclick = () =>
    run(async () => {
      const slug = $('#slug').value;
      if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
        throw Error('请填写日期和小写英文短标识');
      const path = '/' + slug;
      const markdown = $('#text').value;
      if (id === 'validate') {
        await api(path + '/validate', 'POST', { markdown });
        return notify('校验通过，仍需人工核实来源');
      }
      if (id === 'apply' && !confirm('已核对来源及改动，确认写入本地内容库？')) return;
      if (id === 'discard' && !confirm('将删除此草稿及未保存修改，保留内容库原文。继续吗？')) return;
      let revision = current.revision;
      if (!current.slug) {
        const existing = await api(path);
        if (existing.markdown) throw Error('标识已存在，请从列表打开原稿');
        revision = existing.revision;
      }
      const result = await api(
        path + (id === 'apply' ? '/apply' : ''),
        id === 'apply' ? 'POST' : id === 'discard' ? 'DELETE' : 'PUT',
        { revision, markdown },
      );
      openArticle(result);
      if (!result.markdown) {
        current = null;
        $('#edit').hidden = true;
        $('#headline').textContent = '请选择文章或新建草稿';
      }
      await refresh();
      notify(
        { apply: '已写入本地内容库，尚未上线', save: '草稿已保存，等待审核', discard: '已丢弃草稿' }[id],
      );
    });
}
