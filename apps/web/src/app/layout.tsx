import type { Metadata } from 'next';

import { APP_NAME } from '@pulseos/shared';

import './globals.css';

export const metadata: Metadata = {
  title: APP_NAME,
  description: 'Agentic AI company execution platform',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
