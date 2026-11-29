import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: ['@lotzero/core', '@lotzero/x12', '@lotzero/ingest', '@lotzero/trace', '@lotzero/export', '@lotzero/seed', '@lotzero/radar', '@lotzero/mcp-server'],
  serverExternalPackages: ['exceljs'],
  poweredByHeader: false,
  // Next 16.4 writes an AGENTS.md into the app on `next dev`; this repo's agent rules live in .kiro/steering.
  agentRules: false,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ];
  },
};
export default config;
