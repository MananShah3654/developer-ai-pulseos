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

  // google-gax (which @google-cloud/tasks is built on) resolves its proto
  // files with requires webpack can't statically analyze ("Cannot find
  // module as expression is too dynamic"). Leaving it as a real Node
  // `require` at runtime — which resolves fine — instead of bundling it
  // is the standard fix; `output: 'standalone'` still traces and copies
  // its files into the runtime image.
  serverExternalPackages: ['@google-cloud/tasks'],
};

export default nextConfig;
