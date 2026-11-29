#!/usr/bin/env node
// lotzero-mcp over stdio for Kiro (.kiro/settings/mcp.json runs dist/index.js). Reads the read-only seed tenant.
// LOTZERO_EXPORT_BASE_URL (optional, e.g. http://localhost:3412) adds download links to export results.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { getSeedDataset } from '@lotzero/seed';
import { createLotzeroServer } from './index';

const exportBaseUrl = process.env.LOTZERO_EXPORT_BASE_URL;
const server = createLotzeroServer({ getDataset: getSeedDataset, ...(exportBaseUrl ? { exportBaseUrl } : {}) });
await server.connect(new StdioServerTransport());
