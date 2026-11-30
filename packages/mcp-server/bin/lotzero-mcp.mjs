#!/usr/bin/env node
import { existsSync } from 'node:fs';
if (!existsSync(new URL('../dist/index.js', import.meta.url))) { console.error('lotzero-mcp: dist/index.js is missing. Build it first: pnpm --filter @lotzero/mcp-server build'); process.exit(1); }
await import('../dist/index.js');
