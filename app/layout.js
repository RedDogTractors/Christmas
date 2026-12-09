import './globals.css';
import Footer from '@/components/Footer';
import RegisterSW from '@/components/RegisterSW';

export const metadata = {
  title: 'Wishbook',
  description: 'Our family’s Christmas lists',
  appleWebApp: { capable: true, title: 'Wishbook', statusBarStyle: 'default' },
  icons: {
    icon: '/icons/favicon-48.png',
    apple: '/icons/apple-touch-icon.png',
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F3F6F2' },
    { media: '(prefers-color-scheme: dark)', color: '#0E1913' },
  ],
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Young+Serif&family=Figtree:wght@400;500;600;700&display=swap"
        />
      </head>
      <body>
        {children}
        <Footer />
        <RegisterSW />
      </body>
    </html>
  );
}
