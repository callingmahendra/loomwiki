import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LoomWiki - LLM-powered Personal Knowledge Base",
  description: "A persistent, compounding wiki built and maintained by LLMs.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>🕸️</text></svg>" />
      </head>
      <body>{children}</body>
    </html>
  );
}
