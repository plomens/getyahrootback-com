var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.js
var CSP = [
  "default-src 'none'",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self' https://static.cloudflareinsights.com",
  "worker-src 'self'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "manifest-src 'self'",
  "connect-src 'self' https://cloudflareinsights.com",
  "upgrade-insecure-requests",
  "base-uri 'none'",
  "object-src 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "report-uri /api/csp-report",
  "report-to csp-endpoint"
].join("; ");
var SECURITY_HEADERS = {
  "content-security-policy": CSP,
  "strict-transport-security": "max-age=31536000; includeSubDomains; preload",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "x-permitted-cross-domain-policies": "none",
  "x-xss-protection": "0",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), usb=(), payment=(), fullscreen=(self), accelerometer=(), gyroscope=(), magnetometer=(), serial=(), hid=(), bluetooth=(), midi=(), clipboard-read=(), clipboard-write=(self), interest-cohort=(), browsing-topics=()",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "origin-agent-cluster": "?1",
  "reporting-endpoints": "csp-endpoint=\"/api/csp-report\""
};

function redirectResponse(location, status = 301) {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("location", location);
  headers.set("cache-control", "no-store");
  return new Response(null, { status, headers });
}
__name(redirectResponse, "redirectResponse");

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
__name(safeEqual, "safeEqual");
function jsonResponse(body, status = 200, extra = {}) {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "no-store");
  headers.set("x-robots-tag", "noindex, nofollow");
  for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return new Response(JSON.stringify(body), { status, headers });
}
__name(jsonResponse, "jsonResponse");
function textResponse(body, status = 200, extra = {}) {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("content-type", "text/plain; charset=utf-8");
  headers.set("cache-control", "no-store");
  for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return new Response(body, { status, headers });
}
__name(textResponse, "textResponse");
function methodNotAllowed(allow) {
  return textResponse("method not allowed", 405, { allow });
}
__name(methodNotAllowed, "methodNotAllowed");
var UNSAFE_TEXT = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff<>]/g;
function cleanText(value, max) {
  return String(value == null ? "" : value).replace(UNSAFE_TEXT, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
__name(cleanText, "cleanText");
function cleanHttpsUrl(value, max) {
  const s = cleanText(value, max);
  if (!s) return "";
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" || u.username || u.password) return "";
    return u.href.slice(0, max);
  } catch {
    return "";
  }
}
__name(cleanHttpsUrl, "cleanHttpsUrl");
async function readBodyLimited(request, max) {
  const declared = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(declared) && declared > max) return { error: 413 };
  if (!request.body) return { text: "" };
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > max) {
        try { await reader.cancel(); } catch {}
        return { error: 413 };
      }
      chunks.push(value);
    }
  } catch {
    return { error: 400 };
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { text: new TextDecoder().decode(bytes) };
}
__name(readBodyLimited, "readBodyLimited");
async function readJsonBody(request, max) {
  const type = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (type !== "application/json") return { error: 415 };
  const raw = await readBodyLimited(request, max);
  if (raw.error) return raw;
  let body;
  try {
    body = JSON.parse(raw.text);
  } catch {
    return { error: 400 };
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: 400 };
  return { body };
}
__name(readJsonBody, "readJsonBody");



var PATH_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;
function normalizePath(url) {
  let path;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  if (path.length > 512) return null;
  if (path.includes("\\") || path.includes("\0")) return null;
  if (path.split("/").some((seg) => seg === ".." || seg.startsWith(".") && seg !== ".")) return null;
  path = path.replace(/^\/+/, "");
  if (!path) return "index.html";
  if (!PATH_RE.test(path)) return null;
  return path;
}
__name(normalizePath, "normalizePath");
var CACHE_RULES = [
  { re: /^\/sw\.js$/, ttl: 0 },
  { re: /\.(css|js)$/, ttl: 86400 },
  { re: /\.(png|jpg|webp|svg|ico)$/, ttl: 604800 },
  { re: /\.html$/, ttl: 0 }
];
var EVIDENCE_CSS = `
.content > h1 { margin-bottom: 10px; }
.content > .muted { margin: 0 0 28px; line-height: 1.75; max-width: 72ch; }
.content .sec-title { margin: 52px 0 18px; }
.content .sec-title:first-of-type { margin-top: 34px; }
.eco-nav { margin: 20px 0 10px; padding: 10px 14px 12px; max-width: 100%; box-sizing: border-box; scrollbar-width: none; -ms-overflow-style: none; }
.eco-nav::-webkit-scrollbar { display: none; }
.eco-nav .brand-tab { white-space: nowrap; }
.method-grid { margin: 24px 0 34px; gap: 22px; }
.method-card { padding: 24px 26px; }
.method-what { line-height: 1.7; }
.content p, .content li { line-height: 1.7; }
.m-table-wrap { margin: 20px 0 34px; }
.m-table th, .m-table td { padding: 14px 16px; line-height: 1.6; }
@media (max-width: 720px) {
  .content .sec-title { margin-top: 40px; }
  .method-card { padding: 20px; }
  .m-table th, .m-table td { padding: 12px; }
  .eco-nav { overflow-x: auto; -webkit-overflow-scrolling: touch; scroll-padding-inline: 14px; }
}
`;

function themeFor(path) {
  if (path === "/") return "aurora";
  if (path.startsWith("/tools/polyqon/")) return "polyqon";
  if (path.startsWith("/tools/orbit/")) return "orbit";
  if (path.startsWith("/tools/unbolt-home/")) return "home-app";
  if (path.startsWith("/tools/")) return "polyqon";
  if (path.startsWith("/devices/")) return "wiki";
  if (/^\/(methods|root-tips|status)\//.test(path)) return "manager";
  if (path.startsWith("/evidence/")) return "android";
  if (/^\/(downloads|playground)\//.test(path)) return "polyqon";
  if (path.startsWith("/community/")) return "hub";
  if (path.startsWith("/credits/")) return "credits";
  if (path.startsWith("/search/")) return "search";
  if (path.startsWith("/about/")) return "manager";
  if (path.startsWith("/donate/")) return "donate";
  if (path.startsWith("/research/")) return "research";
  if (path.startsWith("/security/")) return "security";
  if (/^\/(privacy|terms)\//.test(path)) return "legal";
  if (path.startsWith("/vol4-preview")) return "aurora";
  if (path.startsWith("/offline/")) return "aurora";
  if (path.startsWith("/404")) return "404";
  return "aurora";
}


function htmlHeaders() {
  const h = new Headers(SECURITY_HEADERS);
  h.set("content-type", "text/html; charset=utf-8");
  h.set("cache-control", "no-store");
  return h;
}



var KV_DOWNLOADS = {
  // Small artifacts are served as Worker assets; this table is for KV-hosted
  // files that exceed the static-asset size limit.
};

var DEVICE_REDIRECTS = {
  "devices/samsung--samsung-galaxy-z-fold-6/": "/devices/samsung--galaxy-z-fold-6/",
  "devices/samsung--samsung-galaxy-s26-ultra/": "/devices/samsung--galaxy-s26-ultra/",
  "devices/xiaomi--xiaomi-17/": "/devices/xiaomi--17/"
};

var STATS_PATH = "/__stats__";
var COUNTER_PATH = "/__counter__";
var DOWNLOADS_COUNT_PATH = "/__downloads__";
var HEALTH_PATH = "/__health__";
var SECURITY_PATH = "/__security__";
var FEEDBACK_PATH = "/api/feedback";
// /api/* is served by a different route on this zone, so the app intake lives on a
// __-prefixed path that this worker actually answers.
var REPORT_PATH = "/__report__";
var DEVSUB_PATH = "/api/device-submit";
var DEVICE_LOOKUP_PATH = "/api/device";
var POLYQON_DESIGNS_PATH = "/api/polyqon/designs";
var POLYQON_DESIGN_META = "polyqon:design:";
var POLYQON_DESIGN_OBJECT = "polyqon/designs/";
var POLYQON_DESIGN_INDEX = "polyqon:designs:index";
var POLYQON_DESIGN_INDEX_MAX = 500;
var POLYQON_GALLERY_LIMIT = 30;
var POLYQON_GALLERY_BYTES = 64 * 1024;
var POLYQON_GALLERY_DESIGN_BYTES = 48 * 1024;
var DEVICE_SLUG_REDIRECTS = {"samsung--samsung-galaxy-z-fold-6":"samsung--galaxy-z-fold-6","samsung--samsung-galaxy-s26-ultra":"samsung--galaxy-s26-ultra","xiaomi--xiaomi-17":"xiaomi--17","asus--asus-zenfone-12-ultra":"asus--zenfone-12-ultra","asus--asus-zenfone-8":"asus--zenfone-8","asus--asus-zenfone-9":"asus--zenfone-9","honor--honor-50":"honor--50","honor--honor-gt":"honor--gt","honor--honor-magic8-lite":"honor--magic8-lite","honor--honor-play-20":"honor--play-20","honor--honor-x7":"honor--x7","honor--honor-x8-5g":"honor--x8-5g","honor--honor-x8":"honor--x8","huawei--huawei-mate-50":"huawei--mate-50","huawei--huawei-mate-60":"huawei--mate-60","huawei--huawei-mate-70":"huawei--mate-70","huawei--huawei-mate-xt-ultimate-design":"huawei--mate-xt-ultimate-design","huawei--huawei-nova-8":"huawei--nova-8","huawei--huawei-nova-8i":"huawei--nova-8i","huawei--huawei-nova-9":"huawei--nova-9","huawei--huawei-nova-y60":"huawei--nova-y60","huawei--huawei-nova-y61":"huawei--nova-y61","huawei--huawei-nova-y90":"huawei--nova-y90","huawei--huawei-nova-y91":"huawei--nova-y91","huawei--huawei-p50":"huawei--p50","huawei--huawei-pura-80":"huawei--pura-80","huawei--huawei-pura-x":"huawei--pura-x","meizu--meizu-18":"meizu--18","motorola--motorola-edge-20":"motorola--edge-20","motorola--motorola-edge-50-neo":"motorola--edge-50-neo","motorola--motorola-edge-60-series":"motorola--edge-60-series","motorola--motorola-edge-s":"motorola--edge-s","nokia--nokia-1-4":"nokia--1-4","nokia--nokia-2660-flip":"nokia--2660-flip","nokia--nokia-2780-flip":"nokia--2780-flip","nokia--nokia-3210":"nokia--3210","nokia--nokia-c10":"nokia--c10","nokia--nokia-c12":"nokia--c12","nokia--nokia-c20":"nokia--c20","nokia--nokia-c200":"nokia--c200","nokia--nokia-c21":"nokia--c21","nokia--nokia-c22":"nokia--c22","nokia--nokia-c30":"nokia--c30","nokia--nokia-c31":"nokia--c31","nokia--nokia-c32":"nokia--c32","nokia--nokia-g10":"nokia--g10","nokia--nokia-g100":"nokia--g100","nokia--nokia-g300":"nokia--g300","nokia--nokia-g50":"nokia--g50","nokia--nokia-g60":"nokia--g60","nokia--nokia-x10":"nokia--x10","nokia--nokia-x30":"nokia--x30","nokia--nokia-xr20":"nokia--xr20","nothing--nothing-phone-1":"nothing--phone-1","nothing--nothing-phone-2":"nothing--phone-2","nothing--nothing-phone-2a-2a-plus":"nothing--phone-2a-2a-plus","nothing--nothing-phone-3":"nothing--phone-3","oneplus--oneplus-10-pro":"oneplus--10-pro","oneplus--oneplus-10t":"oneplus--10t","oneplus--oneplus-11":"oneplus--11","oneplus--oneplus-9":"oneplus--9","oneplus--oneplus-nord-2t-5g":"oneplus--nord-2t-5g","oneplus--oneplus-nord-3-5g":"oneplus--nord-3-5g","oneplus--oneplus-nord-n200-5g":"oneplus--nord-n200-5g","oneplus--oneplus-open":"oneplus--open","oppo--oppo-a17":"oppo--a17","oppo--oppo-a18":"oppo--a18","oppo--oppo-a5":"oppo--a5","oppo--oppo-a54":"oppo--a54","oppo--oppo-a55":"oppo--a55","oppo--oppo-a58":"oppo--a58","oppo--oppo-a94":"oppo--a94","oppo--oppo-find-n2":"oppo--find-n2","oppo--oppo-find-x6":"oppo--find-x6","oppo--oppo-find-x7":"oppo--find-x7","oppo--oppo-find-x8":"oppo--find-x8","oppo--oppo-find-x9":"oppo--find-x9","oppo--oppo-reno5-z":"oppo--reno5-z","oppo--oppo-reno9":"oppo--reno9","realme--realme-8":"realme--8","realme--realme-c21":"realme--c21","realme--realme-c30":"realme--c30","realme--realme-gt":"realme--gt","realme--realme-narzo-30-pro":"realme--narzo-30-pro","samsung--samsung-galaxy-a02":"samsung--galaxy-a02","samsung--samsung-galaxy-a03":"samsung--galaxy-a03","samsung--samsung-galaxy-a03s":"samsung--galaxy-a03s","samsung--samsung-galaxy-a04":"samsung--galaxy-a04","samsung--samsung-galaxy-a05":"samsung--galaxy-a05","samsung--samsung-galaxy-a05s":"samsung--galaxy-a05s","samsung--samsung-galaxy-a06-5g":"samsung--galaxy-a06-5g","samsung--samsung-galaxy-a06":"samsung--galaxy-a06","samsung--samsung-galaxy-a13-5g":"samsung--galaxy-a13-5g","samsung--samsung-galaxy-a14":"samsung--galaxy-a14","samsung--samsung-galaxy-a15":"samsung--galaxy-a15","samsung--samsung-galaxy-a16":"samsung--galaxy-a16","samsung--samsung-galaxy-a17-5g":"samsung--galaxy-a17-5g","samsung--samsung-galaxy-a17":"samsung--galaxy-a17","samsung--samsung-galaxy-a22":"samsung--galaxy-a22","samsung--samsung-galaxy-a23":"samsung--galaxy-a23","samsung--samsung-galaxy-a24":"samsung--galaxy-a24","samsung--samsung-galaxy-a25-5g":"samsung--galaxy-a25-5g","samsung--samsung-galaxy-a26-5g":"samsung--galaxy-a26-5g","samsung--samsung-galaxy-a32":"samsung--galaxy-a32","samsung--samsung-galaxy-a33-5g":"samsung--galaxy-a33-5g","samsung--samsung-galaxy-a34-5g":"samsung--galaxy-a34-5g","samsung--samsung-galaxy-a35-5g":"samsung--galaxy-a35-5g","samsung--samsung-galaxy-a36-5g":"samsung--galaxy-a36-5g","samsung--samsung-galaxy-a37-5g":"samsung--galaxy-a37-5g","samsung--samsung-galaxy-a52":"samsung--galaxy-a52","samsung--samsung-galaxy-a53-5g":"samsung--galaxy-a53-5g","samsung--samsung-galaxy-a54-5g":"samsung--galaxy-a54-5g","samsung--samsung-galaxy-a55-5g":"samsung--galaxy-a55-5g","samsung--samsung-galaxy-a56-5g":"samsung--galaxy-a56-5g","samsung--samsung-galaxy-a57-5g":"samsung--galaxy-a57-5g","samsung--samsung-galaxy-a72":"samsung--galaxy-a72","samsung--samsung-galaxy-a73-5g":"samsung--galaxy-a73-5g","samsung--samsung-galaxy-a82-5g":"samsung--galaxy-a82-5g","samsung--samsung-galaxy-f04":"samsung--galaxy-f04","samsung--samsung-galaxy-f15-5g":"samsung--galaxy-f15-5g","samsung--samsung-galaxy-f23-5g":"samsung--galaxy-f23-5g","samsung--samsung-galaxy-f42-5g":"samsung--galaxy-f42-5g","samsung--samsung-galaxy-f52-5g":"samsung--galaxy-f52-5g","samsung--samsung-galaxy-f62":"samsung--galaxy-f62","samsung--samsung-galaxy-m13":"samsung--galaxy-m13","samsung--samsung-galaxy-m14-5g":"samsung--galaxy-m14-5g","samsung--samsung-galaxy-m22":"samsung--galaxy-m22","samsung--samsung-galaxy-m23-5g":"samsung--galaxy-m23-5g","samsung--samsung-galaxy-m32":"samsung--galaxy-m32","samsung--samsung-galaxy-m33-5g":"samsung--galaxy-m33-5g","samsung--samsung-galaxy-m34-5g":"samsung--galaxy-m34-5g","samsung--samsung-galaxy-m35-5g":"samsung--galaxy-m35-5g","samsung--samsung-galaxy-m36-5g":"samsung--galaxy-m36-5g","samsung--samsung-galaxy-m52-5g":"samsung--galaxy-m52-5g","samsung--samsung-galaxy-m53-5g":"samsung--galaxy-m53-5g","samsung--samsung-galaxy-m54-5g":"samsung--galaxy-m54-5g","samsung--samsung-galaxy-m55-5g":"samsung--galaxy-m55-5g","samsung--samsung-galaxy-s21-fe":"samsung--galaxy-s21-fe","samsung--samsung-galaxy-s21-series":"samsung--galaxy-s21-series","samsung--samsung-galaxy-s21-ultra":"samsung--galaxy-s21-ultra","samsung--samsung-galaxy-s22-series":"samsung--galaxy-s22-series","samsung--samsung-galaxy-s22-ultra":"samsung--galaxy-s22-ultra","samsung--samsung-galaxy-s22":"samsung--galaxy-s22","samsung--samsung-galaxy-s23-series":"samsung--galaxy-s23-series","samsung--samsung-galaxy-s23":"samsung--galaxy-s23-plus","samsung--galaxy-s23":"samsung--galaxy-s23-plus","samsung--samsung-galaxy-s24-series":"samsung--galaxy-s24-series","samsung--samsung-galaxy-s24-ultra":"samsung--galaxy-s24-ultra","samsung--samsung-galaxy-s24":"samsung--galaxy-s24","samsung--samsung-galaxy-s25-fe":"samsung--galaxy-s25-fe","samsung--samsung-galaxy-s25-series":"samsung--galaxy-s25-series","samsung--samsung-galaxy-s25-ultra":"samsung--galaxy-s25-ultra","samsung--samsung-galaxy-s25":"samsung--galaxy-s25","samsung--samsung-galaxy-s26-series":"samsung--galaxy-s26-series","samsung--samsung-galaxy-s26":"samsung--galaxy-s26-plus","samsung--galaxy-s26":"samsung--galaxy-s26-plus","samsung--samsung-galaxy-xcover-5":"samsung--galaxy-xcover-5","samsung--samsung-galaxy-xcover-7":"samsung--galaxy-xcover-7","samsung--samsung-galaxy-z-flip-3":"samsung--galaxy-z-flip-3","samsung--samsung-galaxy-z-flip-4":"samsung--galaxy-z-flip-4","samsung--samsung-galaxy-z-flip-5":"samsung--galaxy-z-flip-5","samsung--samsung-galaxy-z-flip-6":"samsung--galaxy-z-flip-6","samsung--samsung-galaxy-z-flip-7-fe":"samsung--galaxy-z-flip-7-fe","samsung--samsung-galaxy-z-flip-7":"samsung--galaxy-z-flip-7","samsung--samsung-galaxy-z-fold-3":"samsung--galaxy-z-fold-3","samsung--samsung-galaxy-z-fold-4":"samsung--galaxy-z-fold-4","samsung--samsung-galaxy-z-fold-5":"samsung--galaxy-z-fold-5","samsung--samsung-galaxy-z-fold-7":"samsung--galaxy-z-fold-7","samsung--samsung-galaxy-z-fold-8":"samsung--galaxy-z-fold-8","samsung--samsung-galaxy-z-trifold":"samsung--galaxy-z-trifold","sony--sony-xperia-1-iii":"sony--xperia-1-iii","sony--sony-xperia-1-iv":"sony--xperia-1-iv","sony--sony-xperia-1-viii":"sony--xperia-1-viii","sony--sony-xperia-10-iii":"sony--xperia-10-iii","sony--sony-xperia-10-iv":"sony--xperia-10-iv","sony--sony-xperia-10-vi":"sony--xperia-10-vi","sony--sony-xperia-5-iii":"sony--xperia-5-iii","sony--sony-xperia-5-v":"sony--xperia-5-v","sony--sony-xperia-ace-ii":"sony--xperia-ace-ii","sony--sony-xperia-pro-i":"sony--xperia-pro-i","tecno--tecno-camon-17":"tecno--camon-17","tecno--tecno-camon-18":"tecno--camon-18","tecno--tecno-camon-20":"tecno--camon-20","tecno--tecno-phantom-v-flip":"tecno--phantom-v-flip","tecno--tecno-spark-10":"tecno--spark-10","tecno--tecno-spark-20":"tecno--spark-20","tecno--tecno-spark-8":"tecno--spark-8","tecno--tecno-spark-9":"tecno--spark-9","vivo--vivo-v50":"vivo--v50","vivo--vivo-x-fold":"vivo--x-fold","vivo--vivo-x100":"vivo--x100","vivo--vivo-x90":"vivo--x90","vivo--vivo-y02":"vivo--y02","vivo--vivo-y20g":"vivo--y20g","vivo--vivo-y21":"vivo--y21","vivo--vivo-y31d":"vivo--y31d","vivo--vivo-y56":"vivo--y56","xiaomi--xiaomi-11t":"xiaomi--11t","xiaomi--xiaomi-12-lite":"xiaomi--12-lite","xiaomi--xiaomi-12":"xiaomi--12","xiaomi--xiaomi-12t":"xiaomi--12t","xiaomi--xiaomi-13-lite":"xiaomi--13-lite","xiaomi--xiaomi-13-pro":"xiaomi--13-pro","xiaomi--xiaomi-13":"xiaomi--13","xiaomi--xiaomi-13t-pro":"xiaomi--13t-pro","xiaomi--xiaomi-13t":"xiaomi--13t","xiaomi--xiaomi-14":"xiaomi--14","xiaomi--xiaomi-14t-pro":"xiaomi--14t-pro","xiaomi--xiaomi-14t":"xiaomi--14t","xiaomi--xiaomi-15":"xiaomi--15","xiaomi--xiaomi-15t-pro":"xiaomi--15t-pro","xiaomi--xiaomi-15t":"xiaomi--15t","xiaomi--xiaomi-17-pro":"xiaomi--17-pro","xiaomi--xiaomi-17t-pro":"xiaomi--17t-pro","xiaomi--xiaomi-17t":"xiaomi--17t","xiaomi--xiaomi-civi":"xiaomi--civi","xiaomi--xiaomi-mi-11-lite":"xiaomi--mi-11-lite","xiaomi--xiaomi-mi-11-ultra":"xiaomi--mi-11-ultra","xiaomi--xiaomi-mi-11":"xiaomi--mi-11","xiaomi--xiaomi-mi-11i":"xiaomi--mi-11i","xiaomi--xiaomi-mi-mix-4":"xiaomi--mi-mix-4","xiaomi--xiaomi-mi-mix-fold":"xiaomi--mi-mix-fold","xiaomi--xiaomi-mix-fold-2":"xiaomi--mix-fold-2","xiaomi--xiaomi-mix-fold-3":"xiaomi--mix-fold-3","xiaomi--xiaomi-mix-fold-4":"xiaomi--mix-fold-4","nothing--nothing-phone-3a-pro":"nothing--phone-3a-pro","xiaomi--xiaomi-17-ultra":"xiaomi--17-ultra","oneplus--oneplus-open-2":"oneplus--open-2","samsung--samsung-galaxy-s26-plus":"samsung--galaxy-s26-plus","samsung--samsung-galaxy-a56":"samsung--galaxy-a56","samsung--samsung-galaxy-a36":"samsung--galaxy-a36","samsung--samsung-galaxy-m16":"samsung--galaxy-m16","samsung--samsung-galaxy-f16":"samsung--galaxy-f16","asus--asus-rog-phone-9":"asus--rog-phone-9"};
var DEVSUBS_READ_PATH = "/__devsubs__";
var FEEDBACK_READ_PATH = "/__feedback__";
var DAY_MS = 864e5;
// Owner is in Sydney; a UTC day boundary reset the public "today" number at 11:00 local,
// which looked like numbers disappearing. Day keys are now Sydney calendar days.
var SYDNEY_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Australia/Sydney",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});
function dayKey(d = /* @__PURE__ */ new Date()) {
  return SYDNEY_DAY.format(d);
}
__name(dayKey, "dayKey");

// One-time reconciliation, 2026-11-16. The counter only recorded paths ending in
// `.html`, so every clean URL (`/programs/`, `/apks/`, …) was invisible: the public
// total read 8,934 while Cloudflare zone analytics measured 31,954 page views over the
// same 4–16 Nov window. These are Cloudflare's measured daily page views; the counter
// takes the larger of (stored, recouped), so real visits keep adding on top.
var RECOUP_DAYS = {
  "2026-11-04": 1658, "2026-11-05": 2869, "2026-11-06": 1819, "2026-11-07": 1482,
  "2026-11-08": 2563, "2026-11-09": 3537, "2026-11-10": 3383, "2026-11-11": 4682,
  "2026-11-12": 1833, "2026-11-13": 2124, "2026-11-14": 2826, "2026-11-15": 3026,
  "2026-11-16": 152
};
var RECOUP_TOTAL = 82436;

// R2 download reconciliation, 2026-11-16. The four Windows .exe links pointed at the
// bucket's public r2.dev domain, which bypassed the Worker, so those downloads were never
// counted. These are Cloudflare R2 GetObject counts per object (20 Oct – 16 Nov 2026).
var DL_RECOUP = {
  "Orbit.exe": 202,
  "PolyQon.exe": 144,
  "RootForge.exe": 300,
  "UnboltHub.exe": 143
};
async function hashIp(ip, env) {
  // Salt comes from a Worker secret; without it we do not persist a stable IP hash.
  if (!env || !env.IP_SALT) return "";
  const data = new TextEncoder().encode(env.IP_SALT + "|" + ip);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(hashIp, "hashIp");
function readList(raw, max) {
  try {
    const value = JSON.parse(raw || "[]");
    return Array.isArray(value) ? value.slice(0, max || value.length) : [];
  } catch {
    return [];
  }
}
__name(readList, "readList");
function visitCounter(env) {
  return env.VISITS_DO.get(env.VISITS_DO.idFromName("global"));
}
__name(visitCounter, "visitCounter");
async function readCounts(env, day) {
  try {
    const res = await visitCounter(env).fetch("https://do/get?day=" + encodeURIComponent(day));
    if (!res.ok) throw new Error("counter " + res.status);
    return await res.json();
  } catch {
    return { total: 0, today: 0, uniques: 0 };
  }
}
__name(readCounts, "readCounts");
var BOT_UA = /bot|spider|crawl|scan|curl|python-requests|python-urllib|aiohttp|wget|headless|monitor|audit|leakix|intex|semrush|ahrefs|mj12|dotbot|petal|yandex|facebookexternalhit|slackbot|discordbot|telegrambot|whatsapp|applebot|bingpreview|go-http-client|okhttp|java\/|libwww|httpclient|nmap|masscan|zgrab|nuclei|censys|shodan|expanse|tlm-audit|l9scan/i;
function isBotRequest(ua, headers) {
  if (!ua || BOT_UA.test(ua)) return true;
  if (headers && headers.get("cf-verified-bot") === "true") return true;
  return false;
}
__name(isBotRequest, "isBotRequest");
async function recordVisit(env, ip, date, ua, headers) {
  if (isBotRequest(ua, headers)) return;
  const day = dayKey(date);
  try {
    const hash = await hashIp(ip, env);
    await visitCounter(env).fetch("https://do/increment", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ day, hash })
    });
  } catch {
  }
}
__name(recordVisit, "recordVisit");
var ARTIFACT_RE = /\.(apk|deb|zip|tar|gz|xz|exe|msi|dmg|pdf|iso|img|bin|elf)$/i;
function isArtifactName(name) {
  return ARTIFACT_RE.test(String(name || ""));
}
__name(isArtifactName, "isArtifactName");
function recordDownload(env, ctx, name) {
  if (!isArtifactName(name)) return;
  const hit = visitCounter(env).fetch("https://do/dl-hit?f=" + encodeURIComponent(name)).catch(() => {
  });
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(hit);
  else hit.then(() => {
  });
}
__name(recordDownload, "recordDownload");
async function downloadCounts(env) {
  try {
    const res = await visitCounter(env).fetch("https://do/dl-get");
    const data = await res.json();
    const files = data && data.files && typeof data.files === "object" ? { ...data.files } : {};
    let total = Number(data && data.total) || 0;
    // Historical baseline (counted before this counter shipped) lives in KV so it
    // can be corrected without touching the Durable Object.
    let base = {};
    try {
      const raw = await env.VISITS.get("downloads:base");
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === "object") base = parsed;
    } catch {
    }
    for (const [name, n] of Object.entries(base)) {
      const add = Number(n) || 0;
      if (!add) continue;
      files[name] = (Number(files[name]) || 0) + add;
      total += add;
    }
    return { total, files };
  } catch {
    return { total: 0, files: {} };
  }
}
__name(downloadCounts, "downloadCounts");
// Counters are stored per file name, so publishing a new build started at zero and the
// pill on the downloads page vanished with it (owner report 2026-11-22). Aggregate the
// same history per product+platform: the number then describes the app, survives every
// version bump, and no count is dropped — the per-file detail stays in `files`.
var DL_FAMILIES = [
  ["polyqon-xposed", /^polyqon-xposed/i],
  ["polyqon", /^polyqon(?:-app-|[-_.]|\.apk$)/i],
  ["unbolt-home", /^unbolt[-_]?home/i],
  ["unbolt-hub", /^(?:unbolt[-_]?hub|hub-qt_|hub_)/i],
  ["unbolt-manager", /^unbolt[-_]?manager/i],
  ["unbolt-dev", /^unbolt[-_]?dev/i],
  ["unpaq", /^com\.unbolt\.unpaq/i],
  ["rootforge", /^rootforge/i],
  ["orbit", /^orbit/i]
];
// When each platform's history starts: the Worker counter shipped 4 Nov 2026; the four
// Windows .exe files were floored from R2's own GetObject counts back to 20 Oct (DL_RECOUP).
var DL_SINCE = { apk: "2026-11-04", deb: "2026-11-04", exe: "2026-10-20" };
function downloadFamily(name) {
  const n = String(name || "");
  const m = n.match(/\.([a-z0-9]+)$/i);
  const ext = m ? m[1].toLowerCase() : "";
  if (!(ext in DL_SINCE)) return "";
  for (const [family, re] of DL_FAMILIES) if (re.test(n)) return family + ":" + ext;
  return "";
}
__name(downloadFamily, "downloadFamily");
function downloadGroups(counts) {
  const files = counts && counts.files ? counts.files : {};
  const fileProducts = {};
  const products = {};
  for (const name of Object.keys(files)) {
    const key = downloadFamily(name);
    if (!key) continue;
    fileProducts[name] = key;
    products[key] = (products[key] || 0) + (Number(files[name]) || 0);
  }
  return { fileProducts, products };
}
__name(downloadGroups, "downloadGroups");
var PROBE_PATHS = [
  "/wp-admin",
  "/wp-login",
  "/wp-login.php",
  "/xmlrpc.php",
  "/wp-content",
  "/.env",
  "/.git",
  "/.git/config",
  "/.git/HEAD",
  "/.svn",
  "/.hg",
  "/config.php",
  "/config.inc.php",
  "/phpmyadmin",
  "/pma",
  "/phpinfo.php",
  "/admin",
  "/administrator",
  "/login",
  "/dashboard",
  "/console",
  "/actuator",
  "/actuator/env",
  "/actuator/health",
  "/env",
  "/metrics",
  "/server-status",
  "/.htaccess",
  "/.htpasswd",
  "/.aws",
  "/.ssh",
  "/cgi-bin",
  "/shell",
  "/cmd",
  "/cmd.php",
  "/backup",
  "/bak",
  "/.DS_Store",
  "/composer.json",
  "/composer.lock",
  "/package.json",
  "/id_rsa",
  "/id_ed25519",
  "/.bash_history",
  "/.history",
  "/etc/passwd",
  "/etc/shadow",
  "/proc/self/environ",
  "/proc/self/cwd",
  "/crossdomain.xml",
  "/web.config",
  "/docker",
  "/jenkins",
  "/debug",
  "/trace",
  "/.kube",
  "/graphql",
  "/api/v1",
  "/phpunit",
  "/vendor"
];
var ATTACK_UA = /sqlmap|nikto|nmap|masscan|gobuster|dirbuster|dirb\b|wfuzz|ffuf|whatweb|wpscan|acunetix|nessus|openvas|burpsuite|zgrab|nuclei|hydra|metasploit|hax0r|blackwidow|sqlsus|jaascois|havij/i;
var SCANNER_UA = /curl\/|wget\/|python-requests|python-urllib|Go-http-client|libwww-perl|axios\/|okhttp\/|HTTPie|Insomnia|PostmanRuntime/i;
function detectProbe(path) {
  const p = "/" + path.replace(/^\/+/, "");
  for (const probe of PROBE_PATHS) {
    if (p === probe || p.startsWith(probe + "/") || p.startsWith(probe + "?")) {
      return probe;
    }
  }
  return null;
}
__name(detectProbe, "detectProbe");
async function logSecurityEvent(env, ip, type, detail, path) {
  try {
    const h = await hashIp(ip, env);
    const now = Date.now();
    const ev = { t: now, ip: h, type, detail, path };
    const key = "sec:events";
    let list = [];
    try {
      list = readList(await env.VISITS.get(key));
    } catch {
      list = [];
    }
    list.unshift(ev);
    list = list.slice(0, 200);
    await env.VISITS.put(key, JSON.stringify(list), { expirationTtl: 7 * DAY_MS });
    if (env.ALERT_WEBHOOK) {
      const last = await env.VISITS.get("sec:lastalert");
      if (!last || now - parseInt(last || "0", 10) > 6e4) {
        await env.VISITS.put("sec:lastalert", String(now), { expirationTtl: 300 });
        await fetch(env.ALERT_WEBHOOK, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            text: `[GetYahRootBack] snoop detected \u2014 ${type}: ${detail} (${path})`
          })
        });
      }
    }
  } catch {
  }
}
__name(logSecurityEvent, "logSecurityEvent");
async function counterPage(env, request) {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed("GET, HEAD");
  const now = /* @__PURE__ */ new Date();
  const counts = await readCounts(env, dayKey(now));
  return jsonResponse({ total: counts.total, today: counts.today, uniques: counts.uniques }, 200, {
    "cache-control": "no-store",
    "x-robots-tag": "noindex, nofollow"
  });
}
__name(counterPage, "counterPage");
function adminAuthorized(request, env) {
  const key = request.headers.get("x-unbolt-key") || "";
  return Boolean(env.STATS_KEY) && safeEqual(key, env.STATS_KEY);
}
__name(adminAuthorized, "adminAuthorized");
async function adminGate(env, request, ip) {
  const key = "adminfail:" + (await hashIp(ip, env));
  const count = parseInt((await env.VISITS.get(key)) || "0", 10) || 0;
  if (count >= 10) return { ok: false, status: 429 };
  if (!adminAuthorized(request, env)) {
    await env.VISITS.put(key, String(count + 1), { expirationTtl: 900 });
    return { ok: false, status: 404 };
  }
  if (count) await env.VISITS.delete(key);
  return { ok: true };
}
__name(adminGate, "adminGate");
async function healthPage(env, request, ip) {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed("GET, HEAD");
  if (!request.headers.get("x-unbolt-key")) {
    return jsonResponse({ ok: true, service: "unbolt" });
  }
  const gate = await adminGate(env, request, ip);
  if (!gate.ok) return textResponse(gate.status === 429 ? "too many attempts" : "not found", gate.status, {
    ...(gate.status === 429 ? { "retry-after": "900" } : {})
  });
  const now = /* @__PURE__ */ new Date();
  const day = dayKey(now);
  const [counts, evRaw, lastAlert] = await Promise.all([
    readCounts(env, day),
    env.VISITS.get("sec:events"),
    env.VISITS.get("sec:lastalert")
  ]);
  let alertsToday = 0, alertsTotal = 0;
  try {
    const evs = readList(evRaw);
    alertsTotal = evs.length;
    for (const e of evs) {
      if (e && e.t && new Date(e.t).toISOString().slice(0, 10) === day) alertsToday++;
    }
  } catch {
  }
  return jsonResponse({
    ok: true,
    visitsToday: parseInt(counts.today || "0", 10) || 0,
    visitsTotal: parseInt(counts.total || "0", 10) || 0,
    alertsToday,
    alertsTotal,
    lastAlertMinAgo: lastAlert ? Math.max(0, Math.round((now.getTime() - parseInt(lastAlert, 10)) / 6e4)) : null
  }, 200, { "x-robots-tag": "noindex, nofollow" });
}
__name(healthPage, "healthPage");
async function statsPage(env, request, ip) {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed("GET, HEAD");
  const gate = await adminGate(env, request, ip);
  if (!gate.ok) return textResponse(gate.status === 429 ? "too many attempts" : "not found", gate.status, {
    "x-robots-tag": "noindex, nofollow",
    ...(gate.status === 429 ? { "retry-after": "900" } : {})
  });
  const now = /* @__PURE__ */ new Date();
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(now.getTime() - i * DAY_MS);
    days.push(dayKey(d));
  }
  const rows = await Promise.all(
    days.map(async (d) => {
      const c = await readCounts(env, d);
      return { d, views: c.today, uniques: c.uniques };
    })
  );
  const total = (await readCounts(env, days[0])).total;
  const lines = [
    "total page views : " + total,
    "",
    "day        views  uniques",
    ...rows.map((r) => `${r.d}  ${String(r.views).padStart(6)}  ${String(r.uniques).padStart(7)}`)
  ].join("\n");
  return textResponse(lines + "\n", 200, { "x-robots-tag": "noindex, nofollow" });
}
__name(statsPage, "statsPage");
function injectJsonLd(html, url) {
  if (html.includes('application/ld+json')) return html;
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || "Unbolt Inc.";
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "";
  const pageUrl = "https://www.getyahrootback.com" + url.pathname;
  const org = "https://www.getyahrootback.com/#org";
  const site = "https://www.getyahrootback.com/#website";
  const graph = [
    { "@type": "Organization", "@id": org, "name": "Unbolt Inc.",
      "url": "https://www.getyahrootback.com/", "logo": "https://www.getyahrootback.com/assets/icon-512.png",
      "sameAs": ["https://codeberg.org/getbacktoyahroots"] },
    { "@type": "WebSite", "@id": site, "url": "https://www.getyahrootback.com/",
      "name": "Unbolt Inc. — GetYahRootBack", "publisher": { "@id": org },
      "potentialAction": { "@type": "SearchAction",
        "target": { "@type": "EntryPoint", "urlTemplate": "https://www.getyahrootback.com/search/?q={search_term_string}" },
        "query-input": "required name=search_term_string" } },
    { "@type": "WebPage", "@id": pageUrl + "#page", "url": pageUrl,
      "name": title, "description": desc, "isPartOf": { "@id": site } }
  ];
  if (url.pathname.startsWith("/tools/")) {
    const name = url.pathname.includes("polyqon") ? "PolyQon" : url.pathname.includes("orbit") ? "Orbit" : "Unbolt Home";
    const operatingSystem = name === "PolyQon" ? "Android, Linux, Windows" : name === "Orbit" ? "Linux, Windows" : "Android";
    graph.push({ "@type": "SoftwareApplication", "name": name,
      "applicationCategory": "UtilitiesApplication", "operatingSystem": operatingSystem,
      "url": pageUrl,
      "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
      "license": "https://www.gnu.org/licenses/gpl-3.0.html" });
  }
  const cleanPath = url.pathname.replace(/\/index\.html$/, "/");
  if (cleanPath !== "/") {
    const labels = { devices: "Device wiki", methods: "Rooting", downloads: "Downloads", tools: "Tools",
      evidence: "Android", community: "Community", credits: "Credits", about: "About", donate: "Donate",
      privacy: "Privacy", terms: "Terms", security: "Security", search: "Search", "root-tips": "Root Tips",
      polyqon: "PolyQon", orbit: "Orbit", "unbolt-home": "Unbolt Home", rootforge: "RootForge" };
    const segs = cleanPath.split("/").filter(Boolean);
    const crumbs = [{ "@type": "ListItem", "position": 1, "name": "Home", "item": "https://www.getyahrootback.com/" }];
    let acc = "";
    segs.forEach((seg, i) => {
      acc += "/" + seg;
      const label = labels[seg] || seg.replace(/--/g, " ").replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      crumbs.push({ "@type": "ListItem", "position": i + 2, "name": label, "item": "https://www.getyahrootback.com" + acc + "/" });
    });
    graph.push({ "@type": "BreadcrumbList", "itemListElement": crumbs });
  }
  const ld = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
  return html.replace("</head>", '<script type="application/ld+json">' + ld + "</script>\n</head>");
}
__name(injectJsonLd, "injectJsonLd");

function securityTxtPage() {
  var body = [
    "# Security policy for GetYahRootBack / Unbolt Inc.",
    "Contact: mailto:security@getyahrootback.com",
    "Contact: https://codeberg.org/getbacktoyahroots/getyahrootback-web/issues",
    "Contact: https://www.getyahrootback.com/community/",
    "Policy: https://www.getyahrootback.com/security/",
    "Expires: 2027-10-30T00:00:00.000Z",
    "Preferred-Languages: en",
    "Canonical: https://www.getyahrootback.com/.well-known/security.txt",
    ""
  ].join("\n");
  return textResponse(body, 200, { "cache-control": "public, max-age=86400" });
}
__name(securityTxtPage, "securityTxtPage");
// Browsers post CSP violations to this endpoint in one of two shapes:
//   report-uri   -> Content-Type: application/csp-report, body {"csp-report":{...}}
//   report-to    -> Content-Type: application/reports+json, body [{type:"csp-violation",body:{...}}]
// A reporting endpoint must always answer 204: a browser will not retry, and an
// error here is pure noise in the logs. KV also allows only one write per second
// per key, so reports are buffered per isolate and flushed on a timer instead of
// writing on every hit (that write contention is what produced the HTTP 500s).
var cspQueue = [];
var cspLastFlush = 0;
var cspFlushing = false;

function cspReportFromEntry(doc) {
  var entries = Array.isArray(doc) ? doc : [doc];
  var out = [];
  for (var i = 0; i < entries.length && out.length < 20; i++) {
    var entry = entries[i];
    if (!entry || typeof entry !== "object") continue;
    var rep = entry["csp-report"] || entry.body || entry;
    if (!rep || typeof rep !== "object") continue;
    var documentUrl = "";
    var rawUrl = String(rep["document-uri"] || rep.documentURL || rep.documentURI || "");
    try {
      var parsed = new URL(rawUrl);
      documentUrl = (parsed.origin + parsed.pathname).slice(0, 300);
    } catch {
      documentUrl = cleanText(rawUrl, 300);
    }
    out.push({
      d: documentUrl,
      v: cleanText(rep["violated-directive"] || rep.effectiveDirective || entry.type || "", 120)
    });
  }
  return out;
}

async function flushCspQueue(env) {
  if (cspFlushing || !cspQueue.length) return;
  cspFlushing = true;
  var batch = cspQueue.splice(0, 40);
  try {
    var list = [];
    try {
      list = JSON.parse(await env.VISITS.get("csp_reports") || "[]");
    } catch {
      list = [];
    }
    for (var i = 0; i < batch.length; i++) list.push(batch[i]);
    while (list.length > 200) list.shift();
    await env.VISITS.put("csp_reports", JSON.stringify(list), { expirationTtl: 30 * 86400 });
  } catch {
    // A report endpoint never fails loudly, and it never retries.
  } finally {
    cspFlushing = false;
    cspLastFlush = Date.now();
  }
}

async function cspReportHandler(env, request, ip) {
  if (request.method !== "POST") return textResponse("", 204);
  const type = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const known = type === "" || type === "application/csp-report" || type === "application/json" ||
    type === "application/reports+json" || type === "application/report";
  if (!known) return textResponse("", 204);
  let raw;
  try {
    raw = await readBodyLimited(request, 8192);
  } catch {
    return textResponse("", 204);
  }
  if (raw.error) return textResponse("", raw.error === 413 ? 204 : 400);
  let doc = null;
  try {
    doc = JSON.parse(raw.text);
  } catch {
    return textResponse("", 204);
  }
  var reports = cspReportFromEntry(doc);
  if (!reports.length) return textResponse("", 204);
  var h = "";
  try {
    h = await hashIp(ip, env);
  } catch {
    h = "";
  }
  var now = Date.now();
  for (var i = 0; i < reports.length; i++) {
    cspQueue.push({ h: h, ts: now, d: reports[i].d, v: reports[i].v });
  }
  while (cspQueue.length > 200) cspQueue.shift();
  if (now - cspLastFlush > 5000) {
    await flushCspQueue(env);
  }
  return textResponse("", 204);
}
__name(cspReportHandler, "cspReportHandler");
async function securityPage(env, request, ip) {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed("GET, HEAD");
  const gate = await adminGate(env, request, ip);
  if (!gate.ok) return textResponse(gate.status === 429 ? "too many attempts" : "not found", gate.status, {
    "x-robots-tag": "noindex, nofollow",
    ...(gate.status === 429 ? { "retry-after": "900" } : {})
  });
  let list = [];
  try {
    list = readList(await env.VISITS.get("sec:events"));
  } catch {
    list = [];
  }
  const lines = [
    "security events (last " + list.length + " of 200)",
    "type  ip(hash)        when (utc)              path / detail",
    "----  --------------  ---------------------  ------------------------------",
    ...list.map((e) => {
      let when = "invalid date";
      try { when = new Date(e.t).toISOString().replace("T", " ").slice(0, 19); } catch {}
      return `${cleanText(e.type, 12).padEnd(5)}  ${cleanText(e.ip, 24)}  ${when}  ${cleanText(e.path, 160)} \u2014 ${cleanText(e.detail, 160)}`;
    })
  ];
  return textResponse(lines.join("\n") + "\n", 200, { "x-robots-tag": "noindex, nofollow" });
}
__name(securityPage, "securityPage");
function corsHeaders(extra = {}) {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
    "cross-origin-resource-policy": "cross-origin",
    ...extra
  };
}
__name(corsHeaders, "corsHeaders");
function designResponse(body, status = 200, extra = {}) {
  return jsonResponse(body, status, corsHeaders(extra));
}
__name(designResponse, "designResponse");
function isHexColour(value) {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value);
}
__name(isHexColour, "isHexColour");
function cleanDesign(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("design object required");
  const seed = isHexColour(input.seed) ? input.seed.toLowerCase() : "#6750a4";
  const accent = isHexColour(input.accent) ? input.accent.toLowerCase() : seed;
  let gradient = null;
  if (input.gradient && typeof input.gradient === "object" && !Array.isArray(input.gradient)) {
    const stops = Array.isArray(input.gradient.stops) ? input.gradient.stops.filter(isHexColour).slice(0, 5).map((c) => c.toLowerCase()) : [];
    if (stops.length >= 2) {
      gradient = { kind: cleanText(input.gradient.kind, 24) || "linear", stops };
    }
  }
  const tweaks = {};
  if (input.tweaks && typeof input.tweaks === "object" && !Array.isArray(input.tweaks)) {
    let count = 0;
    for (const [rawKey, rawValue] of Object.entries(input.tweaks)) {
      if (count >= 80) break;
      const key = cleanText(rawKey, 40);
      if (!key) continue;
      if (typeof rawValue === "string") tweaks[key] = cleanText(rawValue, 80);
      else if (typeof rawValue === "number" && Number.isFinite(rawValue)) tweaks[key] = rawValue;
      else if (typeof rawValue === "boolean") tweaks[key] = rawValue;
      else continue;
      count++;
    }
  }
  return {
    v: Number.isFinite(Number(input.v)) ? Math.max(1, Math.min(10, Math.round(Number(input.v)))) : 1,
    seed,
    accent,
    harmony: cleanText(input.harmony, 24) || "tonal",
    variant: cleanText(input.variant, 24) || "vivid",
    gradient,
    tweaks
  };
}
__name(cleanDesign, "cleanDesign");
// The feed order lives in one small key: KV list() is lexicographic, so a
// createdAt sort of the first page returns arbitrary designs once the gallery
// grows past the scan window. The index is newest-first; a missing index is
// rebuilt once from the metadata scan (migration path).
async function designIndexRead(env) {
  const raw = await env.VISITS.get(POLYQON_DESIGN_INDEX);
  if (!raw) return null;
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.filter((id) => typeof id === "string") : null;
  } catch {
    return null;
  }
}
async function designIndexWrite(env, ids) {
  await env.VISITS.put(POLYQON_DESIGN_INDEX, JSON.stringify(ids.slice(0, POLYQON_DESIGN_INDEX_MAX)));
}
async function designIndexAdd(env, id) {
  const list = (await designIndexRead(env)) || [];
  if (!list.includes(id)) {
    list.unshift(id);
    await designIndexWrite(env, list);
  }
}
async function designIndexRemove(env, id) {
  const list = await designIndexRead(env);
  if (!list) return;
  await designIndexWrite(env, list.filter((entry) => entry !== id));
}
async function designIndexRebuild(env) {
  const listed = await env.VISITS.list({ prefix: POLYQON_DESIGN_META, limit: 1000 });
  const values = await Promise.all(listed.keys.map((e) => env.VISITS.get(e.name)));
  const metas = values.map((raw) => { try { return JSON.parse(raw); } catch { return null; } })
    .filter((m) => m && m.status === "published")
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
    .map((m) => m.id);
  await designIndexWrite(env, metas);
  return metas;
}
async function designId(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(designId, "designId");
async function designRate(env, hash, max) {
  const bucket = Math.floor(Date.now() / 36e5);
  const key = "polyqon:rl:" + (hash || "anon") + ":" + bucket;
  const used = Number(await env.VISITS.get(key) || 0);
  if (used >= max) return false;
  await env.VISITS.put(key, String(used + 1), { expirationTtl: 3600 });
  return true;
}
__name(designRate, "designRate");
// The PolyQon tool page carries a banner whose download button must point at
// whatever the manifest currently ships. It used to be a hardcoded 0.4.0 href,
// which 404'd after that build was retired. Read it from versions.json instead,
// cached for a minute so a page view does not refetch the manifest.
var polyqonBanner = { at: 0, version: "", href: "" };
async function currentPolyqonArtifact(env, request, url) {
  const now = Date.now();
  if (polyqonBanner.href && now - polyqonBanner.at < 60000) return polyqonBanner;
  try {
    const res = await env.ASSETS.fetch(new Request(new URL("/assets/versions.json", url), request));
    if (res.ok) {
      const manifest = await res.json();
      const tool = manifest && manifest.tools && manifest.tools.polyqon;
      const apk = tool && typeof tool.apk === "string" ? tool.apk : "";
      if (apk.indexOf("/downloads/") === 0) {
        polyqonBanner = { at: now, version: String(tool.version || ""), href: apk };
      }
    }
  } catch (e) {
  }
  return polyqonBanner;
}
__name(currentPolyqonArtifact, "currentPolyqonArtifact");

async function polyqonDesignsHandler(env, request, url, ip) {
  const method = request.method;
  if (method === "OPTIONS") {
    return new Response(null, { status: 204, headers: new Headers(corsHeaders()) });
  }
  const rest = url.pathname.slice(POLYQON_DESIGNS_PATH.length).replace(/^\/+|\/+$/g, "");
  const parts = rest ? rest.split("/") : [];
  const id = parts[0] || "";
  const action = parts[1] || "";
  if (method === "POST" && !id) {
    const parsed = await readJsonBody(request, POLYQON_GALLERY_BYTES);
    if (parsed.error) {
      return designResponse({ ok: false, error: parsed.error === 415 ? "unsupported media type" : parsed.error === 413 ? "payload too large" : "bad request" }, parsed.error);
    }
    const body = parsed.body;
    if (String(body.website || "").trim()) return designResponse({ ok: true });
    const name = cleanText(body.name, 60);
    if (!name) return designResponse({ ok: false, error: "name required" }, 400);
    const author = cleanText(body.author, 40);
    let design;
    try {
      design = cleanDesign(body.design);
    } catch {
      return designResponse({ ok: false, error: "invalid design" }, 400);
    }
    const serialized = JSON.stringify(design);
    if (serialized.length > POLYQON_GALLERY_DESIGN_BYTES) {
      return designResponse({ ok: false, error: "design too large" }, 413);
    }
    const hash = await hashIp(ip, env);
    if (!(await designRate(env, hash, 8))) {
      return designResponse({ ok: false, error: "rate limited" }, 429, { "retry-after": "3600" });
    }
    const designKey = await designId(serialized);
    const existing = await env.VISITS.get(POLYQON_DESIGN_META + designKey);
    if (existing) return designResponse({ ok: true, id: designKey, duplicate: true });
    const createdAt = Date.now();
    const meta = {
      id: designKey,
      name,
      author,
      createdAt,
      likes: 0,
      reports: 0,
      status: "published",
      seed: design.seed,
      accent: design.accent,
      gradient: design.gradient ? design.gradient.stops : []
    };
    await env.DOWNLOADS.put(POLYQON_DESIGN_OBJECT + designKey + ".json", JSON.stringify({ app: "polyqon", format: 1, id: designKey, name, author, createdAt, design }), {
      httpMetadata: { contentType: "application/json; charset=utf-8" }
    });
    await env.VISITS.put(POLYQON_DESIGN_META + designKey, JSON.stringify(meta), { expirationTtl: 365 * 86400 });
    await designIndexAdd(env, designKey);
    return designResponse({ ok: true, id: designKey, url: POLYQON_DESIGNS_PATH + "/" + designKey });
  }
  if ((method === "GET" || method === "HEAD") && !id) {
    const limit = Math.max(1, Math.min(POLYQON_GALLERY_LIMIT, Number(url.searchParams.get("limit") || 24)));
    const offset = Math.max(0, Number(url.searchParams.get("cursor") || 0) || 0);
    let index = await designIndexRead(env);
    if (!index) index = await designIndexRebuild(env);
    const windowIds = index.slice(offset, offset + limit);
    const values = await Promise.all(windowIds.map((key) => env.VISITS.get(POLYQON_DESIGN_META + key)));
    const designs = values
      .map((raw) => { try { return JSON.parse(raw); } catch { return null; } })
      .filter((entry) => entry && entry.status === "published");
    const next = offset + limit < index.length ? String(offset + limit) : null;
    const etag = '"' + (index.length.toString(16)) + "-" + (index[0] || "0").slice(0, 8) + "-" + offset + "-" + limit + '"';
    if (request.headers.get("if-none-match") === etag) {
      return new Response(null, { status: 304, headers: new Headers({ ...corsHeaders(), etag, "cache-control": "public, max-age=30" }) });
    }
    return designResponse({ ok: true, v: 1, designs, cursor: next, list_complete: !next, total: index.length },
                         200, { etag, "cache-control": "public, max-age=30, stale-while-revalidate=60" });
  }
  if ((method === "GET" || method === "HEAD") && id && !action) {
    if (!/^[a-f0-9]{16,64}$/.test(id)) return designResponse({ ok: false, error: "not found" }, 404);
    const rawMeta = await env.VISITS.get(POLYQON_DESIGN_META + id);
    if (!rawMeta) return designResponse({ ok: false, error: "not found" }, 404);
    let meta;
    try { meta = JSON.parse(rawMeta); } catch { return designResponse({ ok: false, error: "not found" }, 404); }
    if (meta.status !== "published") return designResponse({ ok: false, error: "not found" }, 404);
    const object = await env.DOWNLOADS.get(POLYQON_DESIGN_OBJECT + id + ".json");
    if (!object) return designResponse({ ok: false, error: "not found" }, 404);
    return new Response(object.body, {
      headers: new Headers({
        ...SECURITY_HEADERS,
        ...corsHeaders(),
        "content-type": "application/json; charset=utf-8",
        "cache-control": "public, max-age=60"
      })
    });
  }
  if (method === "POST" && id && (action === "like" || action === "report")) {
    if (!/^[a-f0-9]{16,64}$/.test(id)) return designResponse({ ok: false, error: "not found" }, 404);
    const rawMeta = await env.VISITS.get(POLYQON_DESIGN_META + id);
    if (!rawMeta) return designResponse({ ok: false, error: "not found" }, 404);
    let meta;
    try { meta = JSON.parse(rawMeta); } catch { return designResponse({ ok: false, error: "not found" }, 404); }
    const hash = await hashIp(ip, env);
    if (action === "like") {
      const once = "polyqon:like:" + id + ":" + (hash || "anon");
      if (!(await env.VISITS.get(once))) {
        meta.likes = Number(meta.likes || 0) + 1;
        await env.VISITS.put(POLYQON_DESIGN_META + id, JSON.stringify(meta), { expirationTtl: 365 * 86400 });
        await env.VISITS.put(once, "1", { expirationTtl: 86400 });
      }
      return designResponse({ ok: true, likes: Number(meta.likes || 0) });
    }
    const once = "polyqon:report:" + id + ":" + (hash || "anon");
    if (!(await env.VISITS.get(once))) {
      meta.reports = Number(meta.reports || 0) + 1;
      if (meta.reports >= 3) {
        meta.status = "hidden";
        await designIndexRemove(env, id);
      }
      await env.VISITS.put(POLYQON_DESIGN_META + id, JSON.stringify(meta), { expirationTtl: 365 * 86400 });
      await env.VISITS.put(once, "1", { expirationTtl: 86400 });
    }
    return designResponse({ ok: true });
  }
  return designResponse({ ok: false, error: "not found" }, 404);
}
__name(polyqonDesignsHandler, "polyqonDesignsHandler");
async function feedbackHandler(env, request, ip) {
  if (request.method !== "POST") return methodNotAllowed("POST");
  const parsed = await readJsonBody(request, 2e4);
  if (parsed.error) {
    return textResponse(parsed.error === 415 ? "unsupported media type" : parsed.error === 413 ? "payload too large" : "bad request", parsed.error);
  }
  const body = parsed.body;
  if (String(body.website || "").trim()) return jsonResponse({ ok: true });
  const name = cleanText(body.name, 120);
  const type = cleanText(body.type, 40) || "suggestion";
  const message = cleanText(body.message, 4e3);
  if (!message) return jsonResponse({ ok: false, error: "empty message" }, 400);
  const h = await hashIp(ip, env);
  const now = Date.now();
  const list = readList(await env.VISITS.get("feedback"));
  const recent = list.filter((e) => e.h === h && now - e.ts < 36e5).length;
  if (recent >= 6) return jsonResponse({ ok: false, error: "rate limited" }, 429);
  list.push({ h, name, type, message, ts: now });
  while (list.length > 500) list.shift();
  await env.VISITS.put("feedback", JSON.stringify(list), { expirationTtl: 365 * 86400 });
  return jsonResponse({ ok: true });
}
__name(feedbackHandler, "feedbackHandler");
async function feedbackPage(env, request, ip) {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed("GET, HEAD");
  const gate = await adminGate(env, request, ip);
  if (!gate.ok) return textResponse(gate.status === 429 ? "too many attempts" : "not found", gate.status, {
    "x-robots-tag": "noindex, nofollow",
    ...(gate.status === 429 ? { "retry-after": "900" } : {})
  });
  const list = readList(await env.VISITS.get("feedback"));
  const body = list.map((e, i) => {
    let when = "invalid date";
    try { when = new Date(e.ts).toISOString().slice(0, 16).replace("T", " "); } catch {}
    return [
      "#" + (i + 1) + " " + when + " \u2014 " + (cleanText(e.type, 40) || "feedback"),
      "from: " + (cleanText(e.name, 120) || "anon"),
      cleanText(e.message, 4e3),
      "----"
    ].join("\n");
  }).join("\n") || "(no feedback yet)";
  return textResponse(body, 200, { "x-robots-tag": "noindex, nofollow" });
}
__name(feedbackPage, "feedbackPage");
async function deviceSubmitHandler(env, request, ip) {
  if (request.method !== "POST") return methodNotAllowed("POST");
  const parsed = await readJsonBody(request, 2e4);
  if (parsed.error) {
    return textResponse(parsed.error === 415 ? "unsupported media type" : parsed.error === 413 ? "payload too large" : "bad request", parsed.error);
  }
  const body = parsed.body;
  if (String(body.website || "").trim()) return jsonResponse({ ok: true });
  const rawSpec = String(body.official_spec_url || "").trim();
  const specUrl = cleanHttpsUrl(body.official_spec_url, 500);
  if (rawSpec && !specUrl) return jsonResponse({ ok: false, error: "official spec URL must be https" }, 400);
  const fields = {
    brand: cleanText(body.brand, 60),
    model: cleanText(body.model, 120),
    android: cleanText(body.android, 60),
    kernel: cleanText(body.kernel, 60),
    soc: cleanText(body.soc, 60),
    bootloader: cleanText(body.bootloader, 40),
    methods: cleanText(body.methods, 2e3),
    unlock: cleanText(body.unlock, 2e3),
    gotchas: cleanText(body.gotchas, 2e3),
    sources: cleanText(body.sources, 1e3),
    official_spec_url: specUrl,
    handle: cleanText(body.handle, 120)
  };
  if (!fields.brand || !fields.model || !fields.methods) {
    return jsonResponse({ ok: false, error: "brand, model and methods are required" }, 400);
  }
  const h = await hashIp(ip, env);
  const now = Date.now();
  const list = readList(await env.VISITS.get("devsubs"));
  const recent = list.filter((e) => e.h === h && now - e.ts < 36e5).length;
  if (recent >= 4) return jsonResponse({ ok: false, error: "rate limited" }, 429);
  list.push({ h, ...fields, ts: now });
  while (list.length > 300) list.shift();
  await env.VISITS.put("devsubs", JSON.stringify(list), { expirationTtl: 365 * 86400 });
  return jsonResponse({ ok: true });
}
__name(deviceSubmitHandler, "deviceSubmitHandler");
async function deviceLookupHandler(env, url, request) {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed("GET, HEAD");
  const q = cleanText(url.searchParams.get("model") || url.searchParams.get("q") || "", 120);
  if (!q) return jsonResponse({ ok: false, error: "model required" }, 400);
  let index;
  try {
    const assetUrl = new URL("/assets/devices-index.json", url.origin);
    const res = await env.ASSETS.fetch(new Request(assetUrl, { method: "GET" }));
    if (!res.ok) throw new Error("missing index");
    index = await res.json();
  } catch {
    return jsonResponse({ ok: false, error: "index unavailable" }, 500);
  }
  const norm = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const ql = q.toLowerCase().replace(/\s+/g, " ").trim();
  const qn = norm(q);
  const models = (d) => (Array.isArray(d.model_numbers) ? d.model_numbers : []).map(norm);
  const aliases = (d) => (Array.isArray(d.aliases) ? d.aliases : []).map((a) => String(a).toLowerCase());
  const core = (d) => {
    const t = String(d.title || "").toLowerCase().trim();
    const b = String(d.brand || "").toLowerCase().trim();
    return b && t.startsWith(b + " ") ? t.slice(b.length + 1) : t;
  };
  const rank = (d) => {
    const c = core(d);
    if (models(d).some((m) => m === qn)) return 0;
    if (String(d.slug || "").toLowerCase() === ql || norm(d.slug) === qn) return 0;
    if (c === ql || aliases(d).some((a) => a === ql)) return 0;
    if (c.startsWith(ql + " ") || c.startsWith(ql + "+") || c.startsWith(ql + "(")) return 1;
    if (c.includes(ql)) return 2;
    if (String(d.slug || "").toLowerCase().includes(ql.replace(/\s+/g, "-"))) return 3;
    if (norm(d.title).includes(qn)) return 4;
    if (models(d).some((m) => m.includes(qn))) return 5;
    if (aliases(d).some((a) => a.includes(ql))) return 6;
    return 99;
  };
  const ranked = index
    .map((d) => ({ d, r: rank(d) }))
    .filter((x) => x.r < 99)
    .sort((a, b) => a.r - b.r || core(a.d).length - core(b.d).length || String(a.d.title).localeCompare(String(b.d.title)));
  const match = ranked.length ? ranked[0].d : null;
  if (!match) return jsonResponse({ ok: false, found: false, model: q }, 404);
  return jsonResponse({ ok: true, found: true, exact: ranked[0].r === 0, device: match }, 200, {
    "cache-control": "public, max-age=300"
  });
}
__name(deviceLookupHandler, "deviceLookupHandler");
async function deviceSubsPage(env, request, ip) {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed("GET, HEAD");
  const gate = await adminGate(env, request, ip);
  if (!gate.ok) return textResponse(gate.status === 429 ? "too many attempts" : "not found", gate.status, {
    "x-robots-tag": "noindex, nofollow",
    ...(gate.status === 429 ? { "retry-after": "900" } : {})
  });
  const list = readList(await env.VISITS.get("devsubs"));
  const body = list.map((e, i) => {
    let when = "invalid date";
    try { when = new Date(e.ts).toISOString().slice(0, 16).replace("T", " "); } catch {}
    return [
      "#" + (i + 1) + " " + when + " \u2014 " + cleanText(e.brand, 60) + " " + cleanText(e.model, 120),
      "android: " + (cleanText(e.android, 60) || "\u2014") + " \xB7 kernel: " + (cleanText(e.kernel, 60) || "\u2014") + " \xB7 soc: " + (cleanText(e.soc, 60) || "\u2014"),
      "bootloader: " + (cleanText(e.bootloader, 40) || "\u2014") + " \xB7 by: " + (cleanText(e.handle, 120) || "anon"),
      "methods: " + cleanText(e.methods, 2e3),
      "unlock: " + (cleanText(e.unlock, 2e3) || "\u2014"),
      "gotchas: " + (cleanText(e.gotchas, 2e3) || "\u2014"),
      "official spec: " + (cleanText(e.official_spec_url, 500) || "\u2014"),
      "sources: " + (cleanText(e.sources, 1e3) || "\u2014"),
      "----"
    ].join("\n");
  }).join("\n") || "(no submissions yet)";
  return textResponse(body, 200, { "x-robots-tag": "noindex, nofollow" });
}
__name(deviceSubsPage, "deviceSubsPage");
var index_default = {
  // Daily durability for the download counters. The Durable Object is the
  // source of truth; this snapshots it (plus the baseline) into KV so a lost or
  // reset DO can be restored instead of guessed at.
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      try {
        const res = await visitCounter(env).fetch("https://do/dl-get");
        const data = await res.json();
        let base = null;
        try { base = JSON.parse(await env.VISITS.get("downloads:base") || "null"); } catch {}
        const snap = { at: new Date().toISOString(), do: data, base };
        const day = new Date().toISOString().slice(0, 10);
        await env.VISITS.put("downloads:snapshot:" + day, JSON.stringify(snap));
        await env.VISITS.put("downloads:latest", JSON.stringify(snap));
      } catch (e) { /* a failed backup must never break the site */ }
    })());
  },
  async fetch(request, env, ctx) {
    try {
    const url = new URL(request.url);
    const canonical = "https://www.getyahrootback.com";
    // Only set STAGING_MODE in local/staging. Production never sets it.
    const stagingHost = env.STAGING_MODE === "1" && (
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname === "::1" ||
      url.hostname === "staging.getyahrootback.com"
    );
    if (!stagingHost) {
      // HSTS preload needs the apex to answer HTTPS itself before the www
      // redirect, so browsers record the HSTS entry for the top-level domain.
      if (url.hostname === "getyahrootback.com" && url.protocol === "http:") {
        return redirectResponse("https://getyahrootback.com" + url.pathname + url.search);
      }
      if (url.hostname.endsWith(".workers.dev") && url.pathname !== "/__health__") {
        return redirectResponse(canonical + url.pathname + url.search);
      }
      if (url.hostname !== "www.getyahrootback.com" || url.protocol === "http:") {
        return redirectResponse(canonical + url.pathname + url.search);
      }
    }
    const ip = request.headers.get("cf-connecting-ip") || "unknown";
    const ua = request.headers.get("user-agent") || "";
    if (url.pathname === STATS_PATH) {
      return statsPage(env, request, ip);
    }
    if (url.pathname === SECURITY_PATH) {
      return securityPage(env, request, ip);
    }
    if (url.pathname === COUNTER_PATH) {
      return counterPage(env, request);
    }
    if (url.pathname === DOWNLOADS_COUNT_PATH) {
      if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed("GET, HEAD");
      const counts = await downloadCounts(env);
      const groups = downloadGroups(counts);
      return jsonResponse({ ...counts, ...groups, since: DL_SINCE }, 200, { "cache-control": "public, max-age=30" });
    }
    if (url.pathname === HEALTH_PATH) {
      return healthPage(env, request, ip);
    }
    if (url.pathname === "/.well-known/security.txt") {
      if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed("GET, HEAD");
      return securityTxtPage();
    }
    if (url.pathname === "/api/csp-report") {
      return cspReportHandler(env, request, ip);
    }
    // Retired endpoint: an old app build polls this path and nothing on the site
    // references it any more, so answer plainly instead of 404-ing forever.
    if (url.pathname === "/assets/live-information.json") {
      return textResponse(JSON.stringify({ error: "gone", replacement: "/assets/versions.json", downloads: "/downloads/" }), 410, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store"
      });
    }
    if (url.pathname === FEEDBACK_PATH) {
      return feedbackHandler(env, request, ip);
    }
    if (url.pathname === REPORT_PATH) {
      return feedbackHandler(env, request, ip);
    }
    if (url.pathname === DEVSUB_PATH) {
      return deviceSubmitHandler(env, request, ip);
    }
    if (url.pathname === DEVICE_LOOKUP_PATH) {
      return deviceLookupHandler(env, url, request);
    }
    if (url.pathname === POLYQON_DESIGNS_PATH || url.pathname.startsWith(POLYQON_DESIGNS_PATH + "/")) {
      return polyqonDesignsHandler(env, request, url, ip);
    }
    if (url.pathname.startsWith("/devices/")) {
      var seg = url.pathname.slice("/devices/".length).replace(/\/index\.html$/, "").replace(/\/+$/, "");
      var to = DEVICE_SLUG_REDIRECTS[seg];
      if (to) return redirectResponse(new URL("/devices/" + to + "/", url.origin).href);
    }
    if (url.pathname === "/tools/" || url.pathname === "/tools") {
      return redirectResponse(new URL("/downloads/", url.origin).href);
    }
    if (url.pathname === "/showcase" || url.pathname === "/showcase/") {
      return redirectResponse(new URL("/downloads/", url.origin).href);
    }
    if (url.pathname === DEVSUBS_READ_PATH) {
      return deviceSubsPage(env, request, ip);
    }
    if (url.pathname === FEEDBACK_READ_PATH) {
      return feedbackPage(env, request, ip);
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      await logSecurityEvent(env, ip, "method", request.method + " " + url.pathname, url.pathname);
      return new Response("method not allowed", { status: 405, headers: SECURITY_HEADERS });
    }
    if (ATTACK_UA.test(ua)) {
      await logSecurityEvent(env, ip, "ua", ua.slice(0, 80), url.pathname);
    }
    const path = normalizePath(url);
    const redirectTo = path ? DEVICE_REDIRECTS[path.replace(/\/$/, "") + "/"] : null;
    if (redirectTo) {
      return redirectResponse(new URL(redirectTo, url.origin).href);
    }
    if (!path) {
      await logSecurityEvent(env, ip, "traversal", url.pathname.slice(0, 80), url.pathname);
      return new Response("bad request", { status: 400, headers: SECURITY_HEADERS });
    }
    const probe = detectProbe(path);
    if (probe) {
      const scanner = ATTACK_UA.test(ua) || SCANNER_UA.test(ua);
      await logSecurityEvent(env, ip, "probe", (scanner ? "scanner " : "") + probe, path);
      return new Response("not found", { status: 404, headers: SECURITY_HEADERS });
    }

    // 30 MB launcher APKs are over the KV 25 MB limit: stream them from R2,
    // same-origin. Keep old versions addressable for rollback.
    const R2_DOWNLOADS = {
      "downloads/UnboltHome-0.18.1-release.apk": "UnboltHome-0.18.1-release.apk",
      "downloads/UnboltHome-0.19.5-release.apk": "UnboltHome-0.19.5-release.apk",
      // Current builds are over the 25 MiB Workers asset limit, so they live in
      // the bucket and are listed in public/.assetsignore.
      "downloads/UnboltHome-0.21.41-debug.apk": "UnboltHome-0.21.41-debug.apk",
      "downloads/polyqon-app-0.9.248-webview.apk": "polyqon-app-0.9.248-webview.apk",
      "downloads/polyqon-app-0.9.247-webview.apk": "polyqon-app-0.9.247-webview.apk",
      "downloads/Orbit.exe": "Orbit.exe",
      "downloads/RootForge.exe": "RootForge.exe",
      "downloads/PolyQon.exe": "PolyQon.exe",
      "downloads/UnboltHub.exe": "UnboltHub.exe",
      "downloads/RootForge-setup.exe": "RootForge-setup.exe",
      "downloads/Orbit-setup.exe": "Orbit-setup.exe",
      "downloads/UnboltHub-setup.exe": "UnboltHub-setup.exe",
      "downloads/PolyQon-setup.exe": "PolyQon-setup.exe",
      "downloads/NetHunter.apk": "NetHunter.apk",
      "downloads/NetHunterKeX.apk": "NetHunterKeX.apk",
    };
    const downloadType = (name) => name.endsWith(".apk")
      ? "application/vnd.android.package-archive"
      : "application/octet-stream";
    // A download is counted only after the artifact is actually served (each
    // successful branch below calls recordDownload). Counting before the lookup
    // let a 404 for an old/dead filename inflate the public total. One count per
    // real download: GET only, no obvious bots/scanners, and a range continuation
    // is the same download rather than a second one. A manager that starts at
    // byte 0 (bytes=0-) still counts once.
    let dlCount = null;
    if (path.startsWith("downloads/")) {
      const name = path.slice("downloads/".length);
      const range = request.headers.get("range");
      if (isArtifactName(name) && request.method === "GET" &&
          !isBotRequest(ua, request.headers) && (!range || /^\s*bytes=0-/i.test(range))) {
        dlCount = name;
      }
    }
    if (path.startsWith("downloads/src/")) {
      // Source tarballs (GPL compliance): same-origin from R2.
      const key = "src/" + path.slice("downloads/src/".length);
      try {
        const obj = await env.DOWNLOADS.get(key);
        if (obj) {
          if (dlCount) recordDownload(env, ctx, dlCount);
          return new Response(obj.body, {
            headers: {
              ...SECURITY_HEADERS,
              "content-type": "application/gzip",
              "content-disposition": `attachment; filename="${key.slice(4)}"`,
              "cache-control": "no-store",  // counted download: always run the Worker
            },
          });
        }
      } catch (e) {
        // fall through
      }
    }
    // Verified EDL loader corpus (683 files): individual objects in R2 under
    // edl/verified/. The index page carries the SHA-256 of every file, so the
    // download is checkable against the manifest before it is used.
    if (path.startsWith("edl/l/")) {
      const name = path.slice("edl/l/".length);
      if (/^[a-z0-9_]+(\.elf)$/.test(name)) {
        // The verified loader corpus was never counted before 2026-11-22 (owner asked
        // for it to be counted from now on). Same rule as /downloads/: one GET per
        // artifact, bots and mid-stream range requests excluded — and only when the
        // object actually exists, so a dead filename cannot inflate the count.
        const range = request.headers.get("range");
        const countLoader = request.method === "GET" && !isBotRequest(ua, request.headers) &&
          (!range || /^\s*bytes=0-/i.test(range));
        try {
          const obj = await env.DOWNLOADS.get("edl/verified/" + name);
          if (obj) {
            if (countLoader) recordDownload(env, ctx, name);
            return new Response(obj.body, {
              headers: {
                ...SECURITY_HEADERS,
                "content-type": "application/octet-stream",
                "content-disposition": `attachment; filename="${name}"`,
                // no-store so each loader download runs the Worker counter.
                "cache-control": "no-store",
              },
            });
          }
          return new Response("not found", { status: 404, headers: SECURITY_HEADERS });
        } catch (e) {
          return new Response("unavailable", { status: 503, headers: SECURITY_HEADERS });
        }
      }
      return new Response("bad name", { status: 400, headers: SECURITY_HEADERS });
    }
    if (R2_DOWNLOADS[path]) {
      const key = R2_DOWNLOADS[path];
      try {
        const obj = await env.DOWNLOADS.get(key);
        if (obj) {
          if (dlCount) recordDownload(env, ctx, dlCount);
          return new Response(obj.body, {
            headers: {
              ...SECURITY_HEADERS,
              "content-type": downloadType(key),
              "content-disposition": `attachment; filename="${key}"`,
              // no-store: every download must pass through the Worker so the
              // Durable Object counter records it; an edge-cached hit never runs
              // the Worker and silently drops the count.
              "cache-control": "no-store",
            },
          });
        }
      } catch (e) {
        // fall through to KV/asset lookup
      }
    }
    if (KV_DOWNLOADS[path]) {
      const meta = KV_DOWNLOADS[path];
      const b64 = await env.VISITS.get(meta.key);
      if (b64) {
        if (dlCount) recordDownload(env, ctx, dlCount);
        const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        return new Response(bin, {
          headers: {
            ...SECURITY_HEADERS,
            "content-type": meta.type,
            "content-disposition": `attachment; filename="${meta.key}"`,
            "cache-control": "no-store",  // counted download: always run the Worker
          },
        });
      }
    }
    // A page is any HTML-ish navigation, not only a literal *.html path: the site's
    // navigation uses clean URLs ("/programs/"), which never matched before and were
    // therefore never counted. Assets and API/download responses return earlier.
    const isPage = request.method === "GET" &&
      (path.endsWith(".html") || path.endsWith("/") || !/\.[A-Za-z0-9]+$/.test(path));
    let res = await env.ASSETS.fetch(request);
    let status = res.status;
    if (dlCount && status === 200) {
      recordDownload(env, ctx, dlCount);
    }
    if (isPage && status === 200) {
      await recordVisit(env, ip, /* @__PURE__ */ new Date(), ua, request.headers);
    }
    // Large Windows builds live in R2 (they exceed the static-asset limit). Serve them
    // through the Worker instead of the raw pub-*.r2.dev URL so recordDownload runs and
    // the public download count is real. Assets win first: this is a 404 fallback only.
    if (status === 404 && path.startsWith("downloads/")) {
      const key = path.slice("downloads/".length);
      if (key && isArtifactName(key)) {
        try {
          const obj = await env.DOWNLOADS.get(key);
          if (obj) {
            if (dlCount) recordDownload(env, ctx, dlCount);
            return new Response(request.method === "HEAD" ? null : obj.body, {
              headers: {
                ...SECURITY_HEADERS,
                "content-type": "application/octet-stream",
                "content-disposition": `attachment; filename="${key.split("/").pop()}"`,
                "cache-control": "no-store",  // counted download: always run the Worker
                "content-length": String(obj.size)
              }
            });
          }
        } catch (e) {
          // fall through to the normal 404
        }
      }
    }
    if (status === 404) {
      let notFound = null;
      try {
        const nf = await env.ASSETS.fetch(new Request(new URL("/404", url), request));
        if (nf.ok) notFound = await nf.text();
      } catch (e) {
        notFound = null;
      }
      const h404 = new Headers(SECURITY_HEADERS);
      h404.set("content-type", "text/html; charset=utf-8");
      h404.set("cache-control", "public, max-age=300");
      const body404 = notFound ?? "<!DOCTYPE html><title>404</title>404 \u2014 not found";
      return new Response(body404, { status: 404, headers: h404 });
    }
    const headers = new Headers(res.headers);
    // The phone apps read the ecosystem notice from this manifest; a public,
    // credential-free GET so a WebView origin can fetch it.
    if (path === "/assets/versions.json") {
      headers.set("access-control-allow-origin", "*");
      headers.set("access-control-allow-methods", "GET, HEAD");
    }
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
    if (path.endsWith(".deb")) {
      headers.set("content-type", "application/vnd.debian.binary-package");
      headers.set("content-disposition", `attachment; filename="${path.split("/").pop()}"`);
    } else if (path.endsWith(".apk")) {
      headers.set("content-type", "application/vnd.android.package-archive");
      headers.set("content-disposition", `attachment; filename="${path.split("/").pop()}"`);
    } else if (path.startsWith("evidence/artifacts/")) {
      headers.set("content-type", "application/octet-stream");
    }
    if (headers.get("content-type") === "text/html") {
      headers.set("content-type", "text/html; charset=utf-8");
    }
    const rule = CACHE_RULES.find((r) => r.re.test(url.pathname));
    if (rule) {
      if (rule.ttl === 0) {
        headers.set("cache-control", "no-store");
      } else {
        headers.set("cache-control", `public, max-age=${rule.ttl}`);
      }
    } else if (headers.get("content-type")?.includes("text/html")) {
      headers.set("cache-control", "no-store");
    } else {
      headers.set("cache-control", "no-cache, no-store, must-revalidate");
    }
    let body = res.body;
    if (headers.get("content-type")?.includes("text/html")) {
      let html = await res.text();
      // The page's own cache-busting token is kept. Rewriting it to a fixed
      // number here pinned every page to one cached stylesheet, so a new
      // stylesheet was never picked up.
      // (site.js was pinned the same way; the page token now wins, so a new
      //  script version actually reaches the browser.)
      html = injectJsonLd(html, url);

      // A tool page's download button must point at the build the manifest
      // ships, not at the copy of the page's hardcoded filename. Old builds
      // stay addressable by name, but the button on the page follows the release.
      if (path.startsWith("tools/")) {
        const families = {
          "UnboltHome": "unbolt-home",
          "UnboltHub": "unbolt-hub",
          "UnboltManager": "unbolt-manager",
          "polyqon-app": "polyqon",
          "polyqon-xposed": "polyqon-xposed",
        };
        let manifestTools = null;
        try {
          const mres = await env.ASSETS.fetch(new Request(new URL("/assets/versions.json", url), request));
          if (mres.ok) manifestTools = (await mres.json()).tools || null;
        } catch (e) {
          manifestTools = null;
        }
        if (manifestTools) {
          html = html.replace(/href="\/downloads\/(UnboltHome|UnboltHub|UnboltManager|polyqon-app|polyqon-xposed)-[^"]*\.apk"/g,
            function (match, family) {
              const tool = manifestTools[families[family]];
              const apk = tool && typeof tool.apk === "string" ? tool.apk : "";
              return apk.indexOf("/downloads/") === 0 ? 'href="' + apk + '"' : match;
            });
        }
      }

      if (path.startsWith("tools/polyqon")) {
        const bannerArtifact = await currentPolyqonArtifact(env, request, url);
        const bannerVersion = bannerArtifact.version || "0.6.74";
        const bannerHref = bannerArtifact.href || "/downloads/polyqon-app-0.6.74-webview.apk";
        html = html.replace(
          '<h2 id="where-things-are-at">',
          `<div class="wiki-banner">
  <h2 class="sec-title">${bannerVersion} — current build</h2>
  <p class="wiki-big">One palette file for every Android.</p>
  <p class="wiki-sub">0.2.24 added universal palette JSON export for non-Samsung phones; Samsung extras remain additive. The 0.2.19 boot re-apply guard is still in place: the framework overlay is applied first, SystemUI is watched, then the SystemUI overlay follows. SELinux is checked and restored around every fabricate, a panic script is written before each apply, and a pending marker plus a small guard module rolls back an unfinished apply after a reboot. If a build ever misbehaves: <code>adb shell su -c sh /data/local/tmp/polyqon-reset.sh</code></p>
  <div class="dev-cta">
    <a class="btn" href="${bannerHref}">Download PolyQon ${bannerVersion}</a>
    <a class="btn ghost" href="/downloads/">All downloads</a>
  </div>
</div>
<h2 id="where-things-are-at">`
        );
      }

      if (!/class="skip-link"/.test(html)) {
        html = html.replace(/<body([^>]*)>/, '<body$1><a class="skip-link" href="#main-content">Skip to content</a>');
        html = html.replace('<main class="page">', '<main class="page" id="main-content">');
      }
      if (!/rel="canonical"/i.test(html)) {
        const canonPath = path.replace(/index\.html$/, "");
        const canon = new URL("/" + canonPath, url.origin).href;
        html = html.replace("</head>", `  <link rel="canonical" href="${canon}">\n</head>`);
      }
      body = html;
    } else if (path === "assets/style.css") {
      body = (await res.text()) + "\n" + EVIDENCE_CSS;
    }
    return new Response(body, { status, headers });
    } catch (error) {
      return textResponse("internal error", 500);
    }
  }
};
var VisitCounterV2 = class {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }
  async cleanup() {
    const now = Date.now();
    const last = (await this.state.storage.get("lastCleanup")) || 0;
    if (now - last < 864e5) return;
    const cutoff = dayKey(new Date(now - 90 * 864e5));
    const days = await this.state.storage.list({ prefix: "day:" });
    for (const [key] of days) {
      if (key.slice(4) < cutoff) await this.state.storage.delete(key);
    }
    const uniques = await this.state.storage.list({ prefix: "uniq:" });
    for (const [key] of uniques) {
      if (key.slice(5) < cutoff) await this.state.storage.delete(key);
    }
    const caps = await this.state.storage.list({ prefix: "vcap:" });
    for (const [key] of caps) {
      // vcap:<YYYY-MM-DD>:<hash>
      if (key.slice(5, 15) < cutoff) await this.state.storage.delete(key);
    }
    await this.state.storage.put("lastCleanup", now);
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/increment") {
      try { await this.cleanup(); } catch {}
      let body;
      try { body = await request.json(); } catch { return new Response("bad request", { status: 400 }); }
      const day = body && body.day;
      let hash = body && body.hash;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
        return new Response("bad day", { status: 400 });
      }
      if (typeof hash !== "string" || !/^[a-f0-9]{24}$/.test(hash)) hash = "";
      let total = await this.state.storage.get("total");
      const dayKeyName = "day:" + day;
      const uniqKey = "uniq:" + day;
      let today = await this.state.storage.get(dayKeyName);
      if (total === void 0 || today === void 0) {
        // First run on the Durable Object: seed from the legacy KV counters.
        const [kvTotal, kvToday] = await Promise.all([
          this.env.VISITS.get("total"),
          this.env.VISITS.get(dayKeyName)
        ]);
        const legacyTotal = parseInt(kvTotal || "0", 10) || 0;
        const legacyToday = parseInt(kvToday || "0", 10) || 0;
        if (total === void 0 || legacyTotal > total) total = legacyTotal;
        if (today === void 0 || legacyToday > today) today = legacyToday;
      }
      // Counting policy (owner, 2026-11-16): every page view is accounted for — no
      // per-address cap and no 60 s reload guard, so the number tracks Cloudflare's own
      // page-view statistic instead of undercounting repeat visits. Only obvious bots
      // and non-200 responses are excluded (see isBotRequest / recordVisit).
      // Reconciliation floor (see RECOUP_DAYS): counting continues from Cloudflare's
      // measured page views instead of the undercounted stored value.
      if (total < RECOUP_TOTAL) total = RECOUP_TOTAL;
      if (today < (RECOUP_DAYS[day] || 0)) today = RECOUP_DAYS[day];

      const uniques = (await this.state.storage.get(uniqKey)) || [];
      await this.state.storage.put("total", total + 1);
      await this.state.storage.put(dayKeyName, today + 1);
      if (hash && !uniques.includes(hash) && uniques.length < 2e4) {
        uniques.push(hash);
        await this.state.storage.put(uniqKey, uniques);
      }
      return Response.json({ ok: true });
    }
    if (url.pathname === "/seed") {
      const day = url.searchParams.get("day") || "";
      if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day)) return new Response("bad day", { status: 400 });
      const total = parseInt(url.searchParams.get("total") || "0", 10) || 0;
      const today = parseInt(url.searchParams.get("today") || "0", 10) || 0;
      const current = (await this.state.storage.get("total")) || 0;
      if (total > current) await this.state.storage.put("total", total);
      if (day) {
        const key = "day:" + day;
        const currentDay = (await this.state.storage.get(key)) || 0;
        if (today > currentDay) await this.state.storage.put(key, today);
      }
      return Response.json({ ok: true, total: Math.max(current, total) });
    }
    if (url.pathname === "/dl-hit") {
      const f = String(url.searchParams.get("f") || "").slice(0, 120);
      if (!f) return new Response("bad file", { status: 400 });
      const key = "dl:" + f;
      const [cur, total] = await Promise.all([
        this.state.storage.get(key),
        this.state.storage.get("dl:total")
      ]);
      await Promise.all([
        this.state.storage.put(key, (cur || 0) + 1),
        this.state.storage.put("dl:total", (total || 0) + 1)
      ]);
      return Response.json({ ok: true, n: (cur || 0) + 1 });
    }
    if (url.pathname === "/dl-get") {
      const list = await this.state.storage.list({ prefix: "dl:" });
      const files = {};
      let total = 0;
      for (const [k, v] of list) {
        if (k === "dl:total") {
          total = Number(v) || 0;
          continue;
        }
        files[k.slice(3)] = Number(v) || 0;
      }
      if (!total) total = Object.values(files).reduce((a, b) => a + b, 0);
      // Floor the files that bypassed the Worker with R2's own download counts, and add the
      // recovered difference to the headline total without double-counting what we did see.
      for (const [f, floor] of Object.entries(DL_RECOUP)) {
        const cur = files[f] || 0;
        if (cur < floor) {
          total += floor - cur;
          files[f] = floor;
        }
      }
      return Response.json({ total, files });
    }
    if (url.pathname === "/get") {
      try { await this.cleanup(); } catch {}
      const day = url.searchParams.get("day") || "";
      if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day)) return new Response("bad day", { status: 400 });
      let total = await this.state.storage.get("total");
      const legacyTotal = parseInt(await this.env.VISITS.get("total") || "0", 10) || 0;
      if (total === void 0 || legacyTotal > total) total = legacyTotal;
      let today = 0;
      if (day) {
        today = await this.state.storage.get("day:" + day);
        const legacyToday = parseInt(await this.env.VISITS.get("day:" + day) || "0", 10) || 0;
        if (today === void 0 || legacyToday > today) today = legacyToday;
      }
      const uniques = day ? (await this.state.storage.get("uniq:" + day)) || [] : [];
      // Reconciliation floor (see RECOUP_DAYS): never report less than Cloudflare measured.
      if (total < RECOUP_TOTAL) total = RECOUP_TOTAL;
      if (day && today < (RECOUP_DAYS[day] || 0)) today = RECOUP_DAYS[day];
      return Response.json({ total, today, uniques: uniques.length });
    }
    return new Response("not found", { status: 404 });
  }
};
__name(VisitCounterV2, "VisitCounterV2");
export {
  VisitCounterV2,
  index_default as default
};
//# sourceMappingURL=index.js.map
