// @ts-check
import { defineConfig, fontProviders } from 'astro/config';

// https://astro.build/config
// URL pública para og:image y demás enlaces absolutos: el dominio de Montca. Las vistas previas
// de Netlify usan la suya (DEPLOY_PRIME_URL) para que sus imágenes se vean antes de publicar.
const DOMINIO = 'https://montcactiu.com';
const urlPublica =
	process.env.CONTEXT === 'production' ? DOMINIO : (process.env.DEPLOY_PRIME_URL ?? DOMINIO);

export default defineConfig({
	site: urlPublica,
	// Overpass se descarga al compilar y se sirve desde la propia web: no hay peticiones
	// a servidores de fuentes externos (DESIGN.md). `latin-ext` cubre la "ŀ" del valenciano.
	fonts: [
		{
			provider: fontProviders.fontsource(),
			name: 'Overpass',
			cssVariable: '--font-overpass',
			weights: ['400', '600', '800'],
			styles: ['normal'],
			subsets: ['latin', 'latin-ext'],
			fallbacks: ['system-ui', 'sans-serif'],
		},
	],
});
