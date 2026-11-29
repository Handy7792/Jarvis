import "./globals.css";
import type { ReactNode } from "react";

export const metadata = { title: "Jarvis", description: "Henry's agent command centre" };
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#02050b" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@300;400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
