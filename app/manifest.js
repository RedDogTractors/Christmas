export default function manifest() {
  return {
    name: 'Wishbook',
    short_name: 'Wishbook',
    description: 'Family Christmas lists that keep the surprise.',
    start_url: '/family',
    scope: '/',
    display: 'standalone',
    background_color: '#F3F6F2',
    theme_color: '#1F4A34',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
