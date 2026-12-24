import type { Metadata, Viewport } from "next";
import "@fontsource/patrick-hand";
import "./globals.css";

export const metadata: Metadata = {
  title: "DrainGraph · Sponge blocks for Hindmata",
  description:
    "Why Hindmata in Mumbai floods, and a drainage proposal tested on a simulation of the real streets. Runs entirely in your browser.",
};

export const viewport: Viewport = { themeColor: "#fbfaf4" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
