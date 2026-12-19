import type { Metadata } from "next";
import "./globals.css";
import ThemeProvider from "./components/ThemeProvider";

import { SessionProvider } from "next-auth/react";
import ErrorBoundary from "./components/ErrorBoundary";

const resolvedMetadataBase =
  process.env.NEXTAUTH_URL &&
  !(process.env.NODE_ENV === 'production' && (process.env.NEXTAUTH_URL.includes('localhost') || process.env.NEXTAUTH_URL.includes('127.0.0.1')))
    ? process.env.NEXTAUTH_URL
    : process.env.URL && !(process.env.URL.includes('localhost') || process.env.URL.includes('127.0.0.1'))
      ? process.env.URL
      : 'https://prepbite.netlify.app';

export const metadata: Metadata = {
  metadataBase: new URL(resolvedMetadataBase),
  title: "PrepBite — Less prep, better bites",
  description: "Weekly meal planning & smart grocery lists on autopilot. Stop stressing over daily dinner decisions.",
  icons: {
    icon: '/favicon.ico',
    apple: '/apple-icon.png',
  },
  openGraph: {
    title: 'PrepBite — Less prep, better bites',
    description: 'Weekly meal planning & smart grocery lists on autopilot.',
    images: ['/prepbite-logo-transparent.png?v=3'],
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ErrorBoundary>
          <SessionProvider>
            <ThemeProvider>
              {children}
            </ThemeProvider>
          </SessionProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
