import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DrainGraph · Urban Drainage & Flood Planning Simulator",
  description:
    "Mumbai’s 2005 cloudburst hits Hindmata in 3D. Find which drains to clear and what to build so an ambulance can still reach KEM Hospital.",
};

export const viewport: Viewport = { themeColor: "#0f172a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
