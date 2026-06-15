#!/usr/bin/env node
/**
 * export.mjs — Headless diagram exporter
 *
 * Usage:
 *   node export.mjs <yaml-file> [--format svg|png|both] [--port 5173] [--out ./output]
 *
 * Prerequisites:
 *   1. npm run dev is running in the ip-diagram-builder directory
 *   2. npm install has been run in this skill directory (installs playwright)
 *   3. npx playwright install chromium  (one-time browser download)
 *
 * The script:
 *   1. Reads the YAML file
 *   2. Opens the app in a headless Chromium browser with the YAML injected via ?yaml= param
 *   3. Waits for the diagram to render
 *   4. Extracts the SVG string via window.__getSvgString() → writes <stem>.svg
 *   5. Takes a Playwright full-page screenshot → writes <stem>.png
 */

import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { resolve, basename, extname, join } from 'path';
import { createServer } from 'http';

// ── Argument parsing ────────────────────────────────────────────────────────
const args = process.argv.slice(2);

function flag(name, def) {
  const i = args.indexOf(name);
  if (i === -1) return def;
  return args[i + 1];
}

const yamlPath = args.find(a => !a.startsWith('--'));
if (!yamlPath) {
  console.error('Usage: node export.mjs <yaml-file> [--format svg|png|both] [--port 5173] [--out ./output]');
  process.exit(1);
}

const format = flag('--format', 'both');   // svg | png | both
const port   = flag('--port',   '5173');
const outDir = flag('--out',    './output');
const appUrl = `http://localhost:${port}`;

// ── Derive output stem ──────────────────────────────────────────────────────
const stem   = basename(yamlPath, extname(yamlPath));
const absOut = resolve(outDir);
mkdirSync(absOut, { recursive: true });

// ── Read YAML ───────────────────────────────────────────────────────────────
let yamlText;
try {
  yamlText = readFileSync(resolve(yamlPath), 'utf8');
} catch (e) {
  console.error(`Cannot read YAML file: ${yamlPath}\n${e.message}`);
  process.exit(1);
}

// ── Check dev server is reachable ───────────────────────────────────────────
async function checkServer(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(3000) });
    return r.ok || r.status < 500;
  } catch {
    return false;
  }
}

const serverUp = await checkServer(appUrl);
if (!serverUp) {
  console.error(
    `\nDev server not reachable at ${appUrl}.\n` +
    `Run "npm run dev" in the ip-diagram-builder directory first, then retry.\n`
  );
  process.exit(1);
}

// ── Serve YAML via a tiny local HTTP server to avoid URL length limits ───────
// The app supports ?yamlUrl=<url> which fetches the YAML over HTTP.
async function startYamlServer(yamlContent) {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Content-Type', 'text/plain');
      res.end(yamlContent);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, port });
    });
    server.on('error', reject);
  });
}

// ── Launch browser and load diagram ─────────────────────────────────────────
console.log(`Loading diagram from ${yamlPath} ...`);

const { server: yamlServer, port: yamlPort } = await startYamlServer(yamlText);
const yamlUrl   = `http://127.0.0.1:${yamlPort}/diagram.yaml`;
const targetUrl = `${appUrl}/?yamlUrl=${encodeURIComponent(yamlUrl)}`;

const browser = await chromium.launch({ headless: true });
const page    = await browser.newPage();

// Wide viewport so the full diagram is visible without scrolling
await page.setViewportSize({ width: 1600, height: 900 });

await page.goto(targetUrl, { waitUntil: 'networkidle' });

// Wait for the diagram SVG to finish rendering
try {
  await page.waitForSelector('main svg rect', { timeout: 15000 });
} catch {
  console.error('Diagram did not render within 15 s. Check the YAML file for errors.');
  await browser.close();
  yamlServer.close();
  process.exit(1);
}

// Brief pause for layout to settle
await page.waitForTimeout(800);

// ── Read actual diagram content dimensions from the SVG background rect ──────
const diagramSize = await page.evaluate(() => {
  const bgRect = document.querySelector('main svg > g > rect');
  return bgRect
    ? { w: parseFloat(bgRect.getAttribute('width')), h: parseFloat(bgRect.getAttribute('height')) }
    : null;
});

if (!diagramSize) {
  console.error('Could not determine diagram dimensions.');
  await browser.close();
  yamlServer.close();
  process.exit(1);
}

console.log(`Diagram content size: ${diagramSize.w} × ${diagramSize.h} px`);

// ── Resize viewport to fit the full diagram, then fit-to-canvas ─────────────
// Sidebar is ~300px wide; add padding so the diagram is not cropped.
const SIDEBAR_W = 300;
const PADDING   = 48;
const viewportW = Math.round(diagramSize.w) + SIDEBAR_W + PADDING;
const viewportH = Math.round(diagramSize.h) + PADDING;

await page.setViewportSize({ width: viewportW, height: viewportH });
await page.waitForTimeout(200);

// Ask the app to fit the diagram to the (now correctly sized) canvas.
await page.evaluate(() => {
  if (typeof window.__fitDiagram === 'function') {
    window.__fitDiagram();
  } else if (typeof window.__setPanZoom === 'function') {
    window.__setPanZoom(0, 0, 1);
  }
});

await page.waitForTimeout(300);

// ── Export SVG ──────────────────────────────────────────────────────────────
if (format === 'svg' || format === 'both') {
  const svgStr = await page.evaluate(() => {
    return window.__getSvgString?.() ?? null;
  });

  if (!svgStr) {
    console.error('window.__getSvgString() returned null — SVG element not found in DOM.');
    await browser.close();
    yamlServer.close();
    process.exit(1);
  }

  const svgPath = join(absOut, `${stem}.svg`);
  writeFileSync(svgPath, svgStr, 'utf8');
  console.log(`SVG written → ${svgPath}`);
}

// ── Export PNG via Playwright screenshot ────────────────────────────────────
if (format === 'png' || format === 'both') {
  // Screenshot just the canvas area (main element), not the sidebar
  const canvasEl = await page.$('main.canvas-area') ?? page;
  const pngPath  = join(absOut, `${stem}.png`);

  await canvasEl.screenshot({
    path: pngPath,
    omitBackground: false,
    scale: 'device',
  });
  console.log(`PNG written → ${pngPath}`);
}

await browser.close();
yamlServer.close();
console.log('Done.');
