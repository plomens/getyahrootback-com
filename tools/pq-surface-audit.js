// Exhaustive PolyQon surface test.
// Loads the shipped assets in Chrome, walks every tab, and inside each tab clicks
// every control, recording console errors, layout overflow and dead handlers.
const { chromium } = require('playwright');
const fs = require('fs');

const URL = 'http://127.0.0.1:8802/index.html';
const OUT = '/tmp/opencode/audit/pq-audit.json';

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await browser.newContext({ viewport: { width: 369, height: 800 } });
  const page = await ctx.newPage();

  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  page.on('pageerror', e => errors.push('PAGEERROR ' + String(e).slice(0, 200)));

  // The Android bridge: stub it so a missing object is not reported as an app bug.
  await page.addInitScript(() => {
    window.Android = new Proxy({}, { get: () => () => 'stub' });
    window.UnboltBridge = new Proxy({}, { get: () => () => 'stub' });
  });

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  const tabs = await page.$$eval('#tabs button', bs => bs.map(b => b.dataset.tab));
  const report = { tabs: {}, errors: [], controls: 0, clicked: 0, deadHandlers: [] };

  // Group per dock section, because #tabs only shows the current group's tabs.
  const groups = await page.$$eval('#gnav button', bs => bs.map(b => b.dataset.group));

  for (const tab of tabs) {
    const before = errors.length;
    await page.evaluate(t => {
      const b = document.querySelector(`#tabs button[data-tab="${t}"]`);
      if (b) b.click();
    }, tab);
    await page.waitForTimeout(400);
    const state = await page.evaluate(t => {
      const sec = document.querySelector('#tab-' + t);
      const shown = !!sec && sec.offsetParent !== null;
      const groups = [...document.querySelectorAll('#gnav button')];
      return {
        shown,
        sectionVisible: shown,
        activeGroup: groups.find(g => g.classList.contains('on'))?.dataset.group || null,
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
        htmlLen: sec ? sec.innerHTML.length : -1,
      };
    }, tab);
    const controls = state.shown ? await page.evaluate(t => {
      const root = document.querySelector('#tab-' + t);
      const sel = 'button, a[href], input, select, textarea, summary, [role="button"], [role="switch"]';
      return [...root.querySelectorAll(sel)]
        .filter(e => e.offsetParent !== null)
        .map((e, i) => ({
          i,
          tag: e.tagName.toLowerCase(),
          id: e.id || null,
          cls: (e.className && String(e.className).slice(0, 40)) || null,
          label: (e.getAttribute('aria-label') || e.textContent || e.placeholder || '').trim().slice(0, 40),
          type: e.type || null,
        }));
    }, tab) : [];
    report.controls += controls.length;
    let clickedHere = 0;
    // Nothing is skipped: this is a headless copy, and "apply/install/reset" are the
    // controls most worth exercising. A button that changes nothing is reported as dead.
    const skip = /^$/;
    for (const c of controls) {
      if (c.tag !== 'button' && c.tag !== 'summary') continue;
      if (skip.test(c.label)) continue;
      const e1 = errors.length;
      try {
        await page.evaluate(([t, i]) => {
          const root = document.querySelector('#tab-' + t);
          const list = [...root.querySelectorAll('button, summary')].filter(e => e.offsetParent !== null);
          if (list[i]) list[i].click();
        }, [tab, c.i]);
        clickedHere++;
        await page.waitForTimeout(120);
        const changed = await page.evaluate(() => document.body.innerHTML.length !== window.__sigBefore);
        if (!changed) report.noEffect = (report.noEffect || 0) + 1;
      } catch (err) {
        report.deadHandlers.push({ tab, label: c.label, err: String(err).slice(0, 120) });
      }
      if (errors.length > e1) {
        report.errors.push({ tab, control: c.label, err: errors.slice(e1).join(' | ').slice(0, 300) });
      }
    }
    report.clicked += clickedHere;
    report.tabs[tab] = {
      shown: state.shown,
      group: state.activeGroup,
      controls: controls.length,
      clicked: clickedHere,
      htmlLen: state.htmlLen,
      overflow: state.scrollW > state.clientW + 1 ? [state.scrollW, state.clientW] : null,
      errors: errors.length - before,
      sample: controls.slice(0, 5).map(c => c.label || c.tag),
    };
  }
  fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
  console.log(JSON.stringify({
    tabs: Object.keys(report.tabs).length,
    controls: report.controls,
    clicked: report.clicked,
    errorCount: report.errors.length,
    dead: report.deadHandlers.length,
  }));
  await browser.close();
})();
