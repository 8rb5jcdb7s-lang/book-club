import type { Metadata, Viewport } from "next";
import { Fredoka, Geist_Mono, Nunito } from "next/font/google";
import "./globals.css";
import Nav from "@/components/Nav";
import AppShell from "@/components/AppShell";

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

export const metadata: Metadata = {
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
        <Nav />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
          {children}
        </main>
        <AppShell pushReady={Boolean(process.env.VAPID_PUBLIC_KEY?.trim())} />
      </body>
    </html>
  );
}
