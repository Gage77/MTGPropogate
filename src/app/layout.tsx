import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MTG Propagate — Sync your collection everywhere",
  description:
    "Upload your Magic: The Gathering collection once, download import files for Moxfield, Archidekt, and ManaBox.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
