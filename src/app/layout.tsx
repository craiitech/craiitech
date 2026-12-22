import type { Metadata } from 'next';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';
import { Inter, Plus_Jakarta_Sans, IBM_Plex_Sans, Atkinson_Hyperlegible_Next, JetBrains_Mono } from 'next/font/google';
import { FirebaseClientProvider } from '@/firebase';
import { ThemeProvider } from '@/context/theme-provider';
import { AppMotionProvider } from '@/components/motion/motion-provider';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
});

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plex',
  display: 'swap',
});

const atkinsonHyperlegibleNext = Atkinson_Hyperlegible_Next({
  subsets: ['latin'],
  variable: '--font-atkinson',
  display: 'swap',
  preload: false,
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

const fontVariables = [
  inter.variable,
  plusJakartaSans.variable,
  ibmPlexSans.variable,
  atkinsonHyperlegibleNext.variable,
  jetBrainsMono.variable,
].join(' ');

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://uaqa.rsu.edu.ph'),
  title: 'UAQA Portal',
  description: 'Unified Archipelagic Quality Assurance Portal',
  openGraph: {
    title: 'UAQA Portal',
    description: 'Unified Archipelagic Quality Assurance Portal for Romblon State University',
    type: 'website',
    siteName: 'UAQA Portal',
    images: [
      {
        url: '/rsulogo.png',
        width: 512,
        height: 512,
        alt: 'Romblon State University UAQA Portal',
      },
    ],
  },
  twitter: {
    card: 'summary',
    title: 'UAQA Portal',
    description: 'Unified Archipelagic Quality Assurance Portal for Romblon State University',
    images: ['/rsulogo.png'],
  },
  icons: {
    icon: '/rsu-pwa-192.png',
    shortcut: '/rsu-pwa-192.png',
    apple: '/rsu-pwa-180.png',
  },
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'UAQA Portal',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning={true}>
      <body className={`font-sans antialiased ${fontVariables}`} suppressHydrationWarning={true}>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var theme = localStorage.getItem('theme');
                  if (theme === 'dark' || (!theme && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
                    document.documentElement.classList.add('dark');
                  }
                  if ('serviceWorker' in navigator && '${process.env.NODE_ENV}' === 'production') {
                    window.addEventListener('load', function() {
                      navigator.serviceWorker.register('/sw.js').catch(function() {});
                    });
                  }
                } catch(e) {}
              })();
            `,
          }}
          suppressHydrationWarning
        />
        <ThemeProvider>
          <AppMotionProvider>
            <FirebaseClientProvider>{children}</FirebaseClientProvider>
            <Toaster />
          </AppMotionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
