import type { APIRoute } from 'astro';
import { tariffDocument, tariffGroups } from '../../../lib/tariffs';
export function getStaticPaths() {
  return tariffGroups().map(({ code }) => ({ params: { code } }));
}
export const GET: APIRoute = ({ site, url, params }) =>
  Response.json(tariffDocument(site ?? url, params.code));
