// Renders samples/fax_coa_synthetic.txt to a degraded, fax-like PNG and records its SHA-256 in
// fixtures/fax/sample-extraction.json (SampleProvider recognises the sample by that hash).
// Run: node packages/ingest/scripts/render-fax.mjs   (uses Chromium installed for apps/web)
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const { chromium } = createRequire(`${root}apps/web/package.json`)('@playwright/test');
const text = readFileSync(`${root}samples/fax_coa_synthetic.txt`, 'utf8');
const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const html = `<html><body style="margin:0;background:#cfcfcf">
<svg width="0" height="0"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.4 -0.1"/></filter></svg>
<div id="page" style="position:relative;width:860px;height:600px;overflow:hidden;background:#e9e9e6">
  <pre style="margin:0;padding:44px 36px;font:15px/20px 'Courier New',monospace;color:#1a1a1a;transform:rotate(0.7deg) scale(1.01);transform-origin:30% 40%;filter:contrast(1.7) blur(0.45px);letter-spacing:0.2px">${esc}</pre>
  <div style="position:absolute;inset:0;filter:url(#n);opacity:.9"></div>
  <div style="position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.07) 0 1px,transparent 1px 4px)"></div>
  <div style="position:absolute;left:0;right:0;top:318px;height:3px;background:rgba(255,255,255,.55)"></div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 860, height: 600 } });
await page.setContent(html);
const png = await page.locator('#page').screenshot({ type: 'png' });
await browser.close();

writeFileSync(`${root}samples/fax_coa_synthetic.png`, png);
const fx = `${root}fixtures/fax/sample-extraction.json`;
const j = JSON.parse(readFileSync(fx, 'utf8'));
j.sourceSha256 = createHash('sha256').update(png).digest('hex');
writeFileSync(fx, JSON.stringify(j, null, 2) + '\n');
console.log(`wrote samples/fax_coa_synthetic.png (${png.length} bytes) sha256=${j.sourceSha256}`);
