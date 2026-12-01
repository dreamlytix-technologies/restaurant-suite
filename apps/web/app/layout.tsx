import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, Jost, Manrope } from 'next/font/google';
import Script from 'next/script';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { themeBootScript } from '@/lib/theme';
import { SITE_URL } from '@/lib/api';
import { getRestaurant } from '@/lib/data';
import { fullAddress } from '@/lib/format';
import './globals.css';

const cormorant = Cormorant_Garamond({ subsets: ['latin'], weight: ['400', '500', '600'], style: ['normal', 'italic'], variable: '--font-cormorant', display: 'swap' });
const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope', display: 'swap' });
// calendar and booking numbers: clean geometric figures
const jost = Jost({ subsets: ['latin'], weight: ['300', '400', '500', '600'], variable: '--font-jost', display: 'swap' });

export async function generateMetadata(): Promise<Metadata> {
  const r = await getRestaurant();
  const name = r?.name ?? 'Saffron & Ember';
  const description = r?.tagline ? `${r.tagline}. Book a table online in under a minute.` : 'Modern Indian dining. Book a table online.';
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: `${name} — Modern Indian Restaurant`, template: `%s · ${name}` },
    description,
    openGraph: { type: 'website', siteName: name, title: name, description, images: r?.heroImageUrl ? [{ url: r.heroImageUrl }] : undefined },
    twitter: { card: 'summary_large_image', title: name, description },
    alternates: { canonical: '/' },
  };
}

export const viewport: Viewport = { themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#faf6ef' },
    { media: '(prefers-color-scheme: dark)', color: '#120f0c' },
  ], width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const r = await getRestaurant();
  // schema.org data helps search engines show hours, address and the booking link
  const jsonLd = r && {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    name: r.name,
    description: r.description,
    image: r.heroImageUrl,
    servesCuisine: r.cuisine,
    telephone: r.phone,
    email: r.email,
    url: SITE_URL,
    acceptsReservations: `${SITE_URL}/reserve`,
    menu: `${SITE_URL}/menu`,
    address: {
      '@type': 'PostalAddress',
      streetAddress: r.address.line1,
      addressLocality: r.address.city,
      addressRegion: r.address.state,
      postalCode: r.address.postalCode,
      addressCountry: r.address.country,
    },
    geo: r.geo && { '@type': 'GeoCoordinates', latitude: r.geo.lat, longitude: r.geo.lng },
    openingHoursSpecification: r.openingHours.flatMap((d) =>
      d.closed
        ? []
        : d.periods.map((p) => ({
            '@type': 'OpeningHoursSpecification',
            dayOfWeek: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.day],
            opens: p.open,
            closes: p.close,
          })),
    ),
  };

  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={`${cormorant.variable} ${manrope.variable} ${jost.variable}`}>
      <body className="min-h-dvh bg-ink text-ivory">
        <Script id="theme-boot" strategy="beforeInteractive">
          {themeBootScript}
        </Script>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-saffron focus:px-4 focus:py-2 focus:text-ink">
          Skip to content
        </a>
        <Header name={r?.name ?? 'Saffron & Ember'} phone={r?.phone} />
        <main id="main">{children}</main>
        <Footer restaurant={r} address={r ? fullAddress(r.address) : undefined} />
        {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />}
      </body>
    </html>
  );
}
