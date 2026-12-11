import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://secret3rdthing.co',
  trailingSlash: 'always',
  integrations: [
    sitemap({
      filter: (page) =>
        // /play/ and the gated /play/wolfepstein-3d/ route stay out of the sitemap;
        // /games/wolfepstein-3d/ is the canonical, indexable game page.
        !page.includes('/play/') &&
        !page.endsWith('/watch/') &&
        !page.endsWith('/subscribe/') &&
        !page.includes('/play-reasonable-man/'),
    }),
  ],
});
