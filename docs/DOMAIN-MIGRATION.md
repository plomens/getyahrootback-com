# Moving off `getyahrootback.admindashboard.dev`

The site is a Worker on `admindashboard.dev` with a `*.workers.dev` fallback. A dedicated domain is
better for trust, cookies, and not looking like a subdomain of an unrelated dashboard. This is a
DNS/registrar task, not a code change.

## Recommended shape

- `getyahrootback.com` (or `unbolt.dev`) as the canonical host.
- `www` 301 → apex; keep `getyahrootback.admindashboard.dev` as a permanent 301 to the new host for
  at least a year (old links, APK update checks).
- Cloudflare zone on the same account; Worker route `example.com/*` and `www.example.com/*`.
- Keep the `workers.dev` hostname enabled as a fallback until the new domain is stable.

## One-command switch

When the domain is live in Cloudflare:

```bash
cd ~/site-deploy
./scripts/switch-domain.sh getyahrootback.com
```

It rewrites the host in site HTML/JS/JSON/XML, RootForge's updater/donate URLs and Hub's `SITE_BASE`,
then prints the remaining Cloudflare/app-rebuild steps. Review `git diff` before deploying.

## Code changes needed

1. `wrangler.jsonc`: add `"routes": [{ "pattern": "getyahrootback.com/*", "zone_name": "getyahrootback.com" }]`
   (or configure the route in the dashboard).
2. `src/index.js`: make absolute URLs host-relative where possible. The only hard-coded hosts today are
   `https://getyahrootback.admindashboard.dev` in the sitemap, canonical links, and a few meta tags.
3. `public/sitemap.xml`: replace the host, resubmit in Search Console.
4. `tools/versions.meta.json`: no host is stored; `versions.json` uses relative `/downloads/...` paths, so
   update checks follow the host automatically.
5. Hub/PolyQon/RootForge `SITE_BASE` constants (BuildConfig / Python config) need the new host.
6. Re-issue the Cloudflare cache rules and HSTS for the new zone.

## Checklist

- [ ] Buy the domain / add it to Cloudflare.
- [ ] Worker custom domain + DNS.
- [ ] 301 the old subdomain.
- [ ] Update sitemap, canonical, og:url, meta.
- [ ] Update app `SITE_BASE` constants and ship a build.
- [ ] Verify APK update checks and download links on the new host.
- [ ] Keep the old host resolving for a year.
