import type { Metadata, Viewport } from "next";
import { Fredoka, Geist_Mono, Nunito } from "next/font/google";
import "./globals.css";
import Nav from "@/components/Nav";
import AppShell from "@/components/AppShell";
import Toaster from "@/components/Toaster";
import Footer from "@/components/Footer";
import ConfirmHost from "@/components/ConfirmHost";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
});

const fredoka = Fredoka({
  variable: "--font-fredoka",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// [points wide, points tall, pixel ratio] for the iPhones in use: each gets a
// launch screen in its exact size (Apple ignores any that don't match).
const LAUNCH_SCREENS = [
  [440, 956, 3], [430, 932, 3], [428, 926, 3], [420, 912, 3], [414, 896, 3], [414, 896, 2],
  [402, 874, 3], [393, 852, 3], [390, 844, 3], [375, 812, 3], [375, 667, 2],
] as const;

const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL;
const siteUrl =
  configuredUrl && !/localhost|127\.0\.0\.1/.test(configuredUrl)
    ? configuredUrl
    : "https://book-club-sage.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  // How the link looks when it's pasted into Messages and the like.
  openGraph: {
    title: "Book Club",
    description: "What we're reading, and what we thought of it.",
    siteName: "Book Club",
    type: "website",
  },
  title: {
    default: "Book Club",
    template: "%s · Book Club",
  },
  description: "Tracking what we're reading and what we thought of it",
  // Opens full screen, without Safari's bars, when added to an iPhone's home screen.
  appleWebApp: {
    capable: true,
    title: "Book Club",
    statusBarStyle: "default",
    startupImage: LAUNCH_SCREENS.map(([w, h, r]) => ({
      url: `/splash/${w * r}x${h * r}.png`,
      media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
    })),
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#fbf6ec",
  // Draw right to the edges; the page pads itself around the notch and home bar.
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${nunito.variable} ${fredoka.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:border-2 focus:border-ink focus:bg-sun focus:px-4 focus:py-2 focus:font-extrabold"
        >
          Skip to content
        </a>
        <Nav />
        <main
          id="main"
          className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-[calc(var(--tabbar-h)+1.5rem)] sm:px-6 sm:py-10"
        >
          {children}
        </main>
        <Footer />
        <Toaster />
        <ConfirmHost />
        {/* Anonymous visit and page-speed numbers, shown in the Vercel dashboard. */}
        <Analytics />
        <SpeedInsights />
        <AppShell pushReady={Boolean(process.env.VAPID_PUBLIC_KEY?.trim())} />
      </body>
    </html>
  );
}
