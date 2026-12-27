// Run from the release job. Only check public, fixed production routes.
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';

const origin = 'https://ys.tongzhoukuajing.com';
const previous = process.argv.includes('--baseline');
const revision = process.env.GITHUB_SHA;
if (!previous) assert.match(revision ?? '', /^[a-f0-9]{40}$/);

async function read(path) {
  const response = await fetch(origin + path, {
    headers: { 'Cache-Control': 'no-cache' },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (response.status !== 200) throw Error(path + ' HTTP ' + response.status);
  return response.text();
}

async function verify() {
  const html = await read('/');
  assert.ok(html.includes('href="/topics/fees/"'), '首页缺少行业专题');
  if (!previous) assert.ok(html.includes('name="release" content="' + revision + '"'), '首页版本未同步');
  const checks = [
    ['/topics/fees/', '跨境电商平台佣金与保证金'],
    ['/markets.txt', origin + '/v1/markets/us/compliance.json'],
    ['/sitemap.xml', '<loc>' + origin + '/topics/fees/</loc>'],
    ['/robots.txt', 'Sitemap: ' + origin + '/sitemap.xml'],
    ['/llms.txt', origin + '/markets.txt'],
  ];
  if (!previous)
    checks.push(
      ['/hs-codes/330300/', '香水'],
      ['/v1/hs-codes/330300.json', '"330300"'],
      ['/sitemap.xml', '<loc>' + origin + '/hs-codes/330300/</loc>'],
    );
  await Promise.all(
    checks.map(async ([path, marker]) => {
      if (!(await read(path)).includes(marker)) throw Error(path + ' 内容不匹配');
    }),
  );
}

const deadline = Date.now() + (previous ? 0 : 7 * 60 * 1000);
for (;;) {
  try {
    await verify();
    console.log(
      previous ? '正式站已有专题页、合规索引及抓取入口' : '正式站版本及抓取入口验收通过 ' + revision,
    );
    break;
  } catch (error) {
    console.log(error.message, error.cause?.code ?? '');
    if (Date.now() >= deadline) throw error;
    await wait(20000);
  }
}
