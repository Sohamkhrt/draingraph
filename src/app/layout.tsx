import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DrainGraph · Urban Drainage & Flood Planning Simulator",
  description:
    "Plan drainage works and run monsoon stress tests on a 3D city ward. Runs entirely in your browser.",
};

export const viewport: Viewport = { themeColor: "#0f172a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
