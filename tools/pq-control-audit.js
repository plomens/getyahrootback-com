// Round 2: exercises inputs, selects, and link targets on every PolyQon tab.
const { chromium } = require('playwright');
const fs = require('fs');

const URL = 'http://127.0.0.1:8802/index.html';
const OUT = '/tmp/opencode/audit/pq-audit2.json';

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await browser.newContext({ viewport: { width: 369, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  page.on('pageerror', e => errors.push('PAGEERROR ' + String(e).slice(0, 200)));
  await page.addInitScript(() => {
    window.Android = new Proxy({}, { get: () => () => 'stub' });
    window.UnboltBridge = new Proxy({}, { get: () => () => 'stub' });
  });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  const tabs = await page.$$eval('#tabs button', bs => bs.map(b => b.dataset.tab));
  const out = { inputs: [], selects: [], links: [], nameless: [], dupIds: [], errors: [] };

  const dupIds = await page.evaluate(() => {
    const seen = {}, dups = [];
    document.querySelectorAll('[id]').forEach(e => {
      if (seen[e.id]) dups.push(e.id); else seen[e.id] = 1;
    });
    return [...new Set(dups)];
  });
  out.dupIds = dupIds;

  for (const tab of tabs) {
    await page.evaluate(t => document.querySelector(`#tabs button[data-tab="${t}"]`).click(), tab);
    await page.waitForTimeout(350);

    // inputs + textareas: type a value, fire the events a real keyboard would
    const inputs = await page.evaluate(t => {
      const root = document.querySelector('#tab-' + t);
      return [...root.querySelectorAll('input, textarea')]
        .filter(e => e.offsetParent !== null && e.type !== 'file')
        .map((e, i) => ({ i, type: e.type, id: e.id || null, name: e.getAttribute('aria-label') || e.placeholder || '' }));
    }, tab);
    for (const inp of inputs) {
      const before = errors.length;
      await page.evaluate(([t, i]) => {
        const root = document.querySelector('#tab-' + t);
        const list = [...root.querySelectorAll('input, textarea')].filter(e => e.offsetParent !== null && e.type !== 'file');
        const el = list[i];
        if (!el) return;
        if (el.type === 'range' || el.type === 'number') el.value = el.type === 'range' ? String((Number(el.min || 0) + Number(el.max || 100)) / 2) : '42';
        else if (el.type === 'color') el.value = '#3366ff';
        else if (el.type === 'checkbox') { el.click(); return; }
        else el.value = 'test value';
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.dispatchEvent(new Event('blur', { bubbles: true }));
      }, [tab, inp.i]);
      await page.waitForTimeout(60);
      if (errors.length > before) out.errors.push({ tab, kind: 'input', id: inp.id || inp.name, err: errors.slice(before).join(' | ').slice(0, 200) });
      out.inputs.push({ tab, type: inp.type, id: inp.id || inp.name || '(unnamed)', ok: errors.length === before });
    }

    // selects: walk every option
    const selects = await page.evaluate(t => {
      const root = document.querySelector('#tab-' + t);
      return [...root.querySelectorAll('select')].filter(e => e.offsetParent !== null)
        .map((e, i) => ({ i, id: e.id || null, n: e.options.length }));
    }, tab);
    for (const sel of selects) {
      for (let o = 0; o < sel.n; o++) {
        const before = errors.length;
        await page.evaluate(([t, i, o]) => {
          const root = document.querySelector('#tab-' + t);
          const list = [...root.querySelectorAll('select')].filter(e => e.offsetParent !== null);
          const el = list[i];
          if (!el || !el.options[o]) return;
          el.selectedIndex = o;
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }, [tab, sel.i, o]);
        await page.waitForTimeout(50);
        if (errors.length > before) out.errors.push({ tab, kind: 'select', id: sel.id, option: o, err: errors.slice(before).join(' | ').slice(0, 200) });
      }
    }

    // links: internal anchors must resolve to an existing id
    const links = await page.evaluate(t => {
      const root = document.querySelector('#tab-' + t);
      return [...root.querySelectorAll('a[href]')].filter(e => e.offsetParent !== null)
        .map(e => ({ href: e.getAttribute('href'), text: (e.textContent || '').trim().slice(0, 30) }));
    }, tab);
    for (const l of links) {
      const h = l.href || '';
      if (h.startsWith('#') && h.length > 1) {
        const exists = await page.evaluate(id => !!document.getElementById(id), h.slice(1));
        if (!exists) out.links.push({ tab, href: h, text: l.text, problem: 'missing target' });
      } else if (h === '#' || h === '') {
        out.links.push({ tab, href: h, text: l.text, problem: 'dead href' });
      }
      out.links.push({ tab, href: h, text: l.text, problem: null });
    }

    // controls with no accessible name
    const nameless = await page.evaluate(t => {
      const root = document.querySelector('#tab-' + t);
      const sel = 'button, [role="button"], a[href], input, select';
      return [...root.querySelectorAll(sel)].filter(e => {
        if (e.offsetParent === null) return false;
        const name = (e.getAttribute('aria-label') || e.textContent || e.value || e.placeholder || '').trim();
        return name.length === 0 && !e.querySelector('svg[aria-label]');
      }).map(e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + String(e.className).slice(0, 30));
    }, tab);
    out.nameless.push({ tab, count: nameless.length, sample: nameless.slice(0, 5) });
  }

  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(JSON.stringify({
    inputs: out.inputs.length,
    inputErrors: out.inputs.filter(i => !i.ok).length,
    selects: out.selects.length,
    links: out.links.length,
    brokenLinks: out.links.filter(l => l.problem).length,
    nameless: out.nameless.reduce((a, b) => a + b.count, 0),
    dupIds: out.dupIds.length,
    errors: out.errors.length,
  }));
  await browser.close();
})();
