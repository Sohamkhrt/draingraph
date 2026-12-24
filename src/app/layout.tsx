import type { Metadata, Viewport } from "next";
import "@fontsource/patrick-hand";
import "./globals.css";

export const metadata: Metadata = {
  title: "DrainGraph · Beat the Monsoon",
  description:
    "Ten coins, three tools and one cloudburst over a real Mumbai street. A hand-drawn drainage game that runs entirely in your browser.",
};

export const viewport: Viewport = { themeColor: "#fbfaf4" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
