import type { APIRoute } from 'astro';
import { tariffDocument } from '../../lib/tariffs';
export const GET: APIRoute = ({ site, url }) => Response.json(tariffDocument(site ?? url));
