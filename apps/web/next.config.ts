import { fileURLToPath } from 'node:url';

import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,

  // Cloud Run runs the app from a minimal image; `standalone` emits a
  // self-contained server bundle so the runtime stage needs no node_modules (§61).
  output: 'standalone',

  // The workspace root, so file tracing follows imports into /packages.
  outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)),

  // Internal packages ship as TypeScript source rather than a build artifact.
  transpilePackages: [
    '@pulseos/application',
    '@pulseos/auth',
    '@pulseos/database',
    '@pulseos/domain',
    '@pulseos/shared',
  ],
};

export default nextConfig;
