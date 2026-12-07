// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright 2026, Unbolt Inc.
// Screenshot helper for visual review: node tools/shot.js <path> <width> <out.png>
const { chromium } = require('playwright');
(async () => {
  const [path, width, out] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: Number(width || 1440), height: 1200 } });
  await p.goto('file:///home/plomens/site-deploy/public' + path, { waitUntil: 'load' });
  await p.screenshot({ path: out, fullPage: false });
  await b.close();
})();
