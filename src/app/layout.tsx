import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { PublicHeader } from "@/components/layout/public-header";
import { Footer } from "@/components/layout/footer";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://ventora-ivory.vercel.app";
const description =
  "Premium event discovery and ticketing by ZENVAYR. Portfolio demo with fictional events — no real tickets are sold.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "VENTORA. — Experience more. Be there.",
    template: "%s | VENTORA.",
  },
  description,
  applicationName: "VENTORA",
  keywords: ["events", "tickets", "concerts", "event discovery", "VENTORA", "ZENVAYR"],
  openGraph: {
    type: "website",
    siteName: "VENTORA.",
    title: "VENTORA. — Experience more. Be there.",
    description,
    url: "/",
    images: [
      {
        url: "/images/hero-concert-1280.webp",
        width: 1280,
        height: 550,
        alt: "Concert crowd under violet stage lights",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "VENTORA. — Experience more. Be there.",
    description,
    images: ["/images/hero-concert-1280.webp"],
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${spaceGrotesk.variable} ${inter.variable}`}>
      <body>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-button focus:bg-primary focus:px-4 focus:py-2 focus:font-semibold focus:text-white"
        >
          Skip to content
        </a>
        <PublicHeader />
        <main id="main-content" className="pb-16 md:pb-0">
          {children}
        </main>
        <div className="pb-16 md:pb-0">
          <Footer />
        </div>
        <MobileBottomNav />
      </body>
    </html>
  );
}
