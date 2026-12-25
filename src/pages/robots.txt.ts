/** `robots.txt` (B-14): el texto sale de `textoRobots` (src/lib/seo/seo.ts), con sus pruebas. */
import type { APIRoute } from 'astro';
import { textoRobots } from '../lib/seo/seo';

export const GET: APIRoute = () => new Response(textoRobots(), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
