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

export const metadata: Metadata = {
  title: "VENTORA. — Experience more. Be there.",
  description:
    "Premium event discovery and ticketing by ZENVAYR. Portfolio demo with fictional events.",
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
