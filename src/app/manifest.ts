import type { MetadataRoute } from 'next'

/** Lets phones add the site to the home screen and open it like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Book Club',
    short_name: 'Book Club',
    description: "Tracking what we're reading and what we thought of it",
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#fbf6ec',
    theme_color: '#fbf6ec',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
