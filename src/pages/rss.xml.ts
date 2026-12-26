import type { APIRoute } from 'astro';
import { getNews, getSite, latestNewsCheck } from '../lib/content';
import { absoluteUrl } from '../lib/seo';
import { renderRss } from '../lib/feed-filter.mjs';

export const GET: APIRoute = ({ site, url }) => {
  const origin = site ?? url;
  const info = getSite();
  const body = renderRss({
    title: info.name,
    description: info.tagline,
    link: absoluteUrl('/news', origin),
    self: absoluteUrl('/rss.xml', origin),
    updated: latestNewsCheck(),
    items: getNews()
      .filter((n) => !n.sample && !n.needs_review)
      .slice(0, 40)
      .map((n) => ({
        title: n.title,
        summary: n.summary,
        date: n.date,
        id: n.slug,
        link: absoluteUrl('/news/' + n.slug, origin),
      })),
  });
  return new Response(body, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
