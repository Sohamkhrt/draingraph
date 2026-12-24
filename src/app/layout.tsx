import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import "./globals.css";

export const metadata: Metadata = {
  title: "DrainGraph · Beat the Monsoon",
  description:
    "Spend ₹5 Cr to protect a real Mumbai road before the cloudburst. A 3D urban drainage strategy game that runs entirely in your browser.",
};

export const viewport: Viewport = { themeColor: "#020617" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={GeistSans.variable}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
