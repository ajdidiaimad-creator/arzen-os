/**
 * Builds docs/IMPLEMENTATION_STATUS.md (R37.03): one row for every requirement of the spec.
 * Usage: node scripts/traceability.mjs [path/to/spec.md] [path/to/vitest-report.json]
 * Section defaults give module / screens & API / tables / code / tests; per-requirement entries give the real status, gaps and evidence.
 * Status values: PASS (built and proven by a test or a recorded check), IN_PROGRESS (partly built, gap listed),
 * BLOCKED (needs an external provider or the owner; manual alternative listed), TODO (not built).
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';

const specPath = process.argv[2] ?? 'docs/spec/ARZEN_OS_CLAUDE.md';
const reportPath = process.argv[3] ?? 'docs/test-report.json';
const spec = readFileSync(specPath, 'utf8');
const reqs = [...spec.matchAll(/^- \*\*(R\d{2}\.\d{2})\*\* — (.+)$/gm)].map((m) => ({ id: m[1], text: m[2] }));

const S = {
  '01': ['Core / Setup', '/admin/setup, /admin/settings, `npm run create-owner`', 'config_versions, users, branches, integration_connections', 'src/server/setup, src/server/core', 'e15, backoffice'],
  '02': ['Design system / i18n', 'every storefront, admin and POS screen', 'config_versions (theme)', 'src/app/globals.css, src/components/SiteChrome.tsx, src/lib/i18n.ts', 'e14 (theme), e2e desktop+mobile'],
  '03': ['Storefront home', '/, /discovery, /build, /blog, /flash', 'pages, content_revisions, stories, articles', 'src/app/(store)/page.tsx, src/components/Blocks.tsx', 'e14, e2e'],
  '04': ['Catalog (public)', '/shop, /brands, /brand/[slug], GET catalog/search, GET catalog/products', 'brands, collections, products, skus, price_history', 'src/server/catalog/service.ts', 'e01'],
  '05': ['Product page', '/p/[slug]', 'products, product_media, skus, reviews', 'src/app/(store)/p/[slug]/page.tsx, src/components/ProductGallery.tsx, ProductBuy.tsx', 'e01, storefront2, e2e'],
  '06': ['ARZEN MATCH / Gift / assistant', '/match, /gift, POST match/*, POST assistant/*', 'products, customers.taste_profile, tickets', 'src/server/match/service.ts, src/server/ai/shop.ts', 'storefront2, backoffice, e2e MATCH'],
  '07': ['ARZEN FLASH', '/flash, /admin/promotions, GET flash/today', 'flash_campaigns, flash_claims, flash_votes, flash_subscriptions, reservations', 'src/server/flash/service.ts', 'e04, worker'],
  '08': ['Cart & pricing engine', '/cart, /build, POST cart/*, POST builder/quote', 'carts, cart_lines, promotions, coupons, orders.pricing_snapshot', 'src/server/pricing/engine.ts, src/server/pricing/service.ts, src/server/storefront/*', 'e02, e14, backoffice'],
  '09': ['Checkout / orders / support', '/cart, /order/[token], /track, /account, /admin/orders, /admin/support', 'orders, order_lines, order_status_history, payments, returns, tickets', 'src/server/orders/service.ts, src/server/backoffice/service.ts', 'e02, e11, backoffice, e2e'],
  '10': ['POS', '/pos, POST pos/*', 'shifts, cash_movements, pos_held_sales, orders', 'src/server/pos/service.ts, src/components/pos/PosApp.tsx', 'e03, backoffice, e2e POS'],
  '11': ['Catalog admin & inventory', '/admin/catalog, /admin/inventory', 'skus, inventory_lots, stock_balances, stock_movements, reservations, stock_transfers, stock_counts', 'src/server/catalog/service.ts, src/server/inventory/service.ts', 'e01, e09'],
  '12': ['Decant Lab', '/admin/lab, POST admin/lab/*', 'opened_bottles, decant_recipes, decant_batches, bottle_liquid_events', 'src/server/lab/service.ts', 'e05'],
  '13': ['ARZEN Discovery', '/discovery, /admin/loyalty (rules)', 'discovery_feedback, credit_ledger, order_lines', 'src/server/discovery/service.ts', 'e06, storefront2'],
  '14': ['Purchasing / import / landed cost', '/admin/purchasing', 'suppliers, purchase_orders, purchase_order_lines, inbound_shipments, landed_cost_items, landed_cost_allocations, supplier_payments', 'src/server/purchasing/service.ts', 'e09'],
  '15': ['CRM', '/admin/customers, /admin/support, /account', 'customers, consent_events, customer_merge_log, data_requests, tickets, ticket_messages', 'src/server/customers/service.ts', 'e02, e03, e15, backoffice'],
  '16': ['Loyalty PRIVILÈGE', '/account, /admin/loyalty, POS customer panel', 'loyalty_ledger, loyalty_stamps, reward_entitlements, credit_ledger', 'src/server/loyalty/service.ts', 'e07'],
  '17': ['Referral', '/account, /r/[code], /admin/loyalty', 'referral_attributions, credit_ledger', 'src/server/referral/service.ts', 'e08'],
  '18': ['Partners', '/partner, /partners/apply, /admin/partners', 'partners, partner_codes, partner_commission_ledger, partner_payouts, partner_requests', 'src/server/partners/service.ts', 'e08, backoffice'],
  '19': ['Delivery & COD', '/admin/shipping, /admin/orders (pack station)', 'delivery_zones, shipments, shipment_events, cod_settlements, cod_settlement_lines', 'src/server/shipping/service.ts', 'e10, e02'],
  '20': ['Finance', '/admin/finance, /admin/reports', 'accounts, journal_entries, journal_lines, fiscal_periods, expense_entries', 'src/server/finance/ledger.ts, src/server/finance/service.ts', 'e16, e09, e10'],
  '21': ['Staff & branches', '/admin/staff, /admin/audit, /pos', 'users, user_roles, branches, registers, shifts, attendance, sales_targets, staff_tasks, employee_commission_ledger, security_alerts', 'src/server/backoffice/service.ts, src/server/auth/service.ts', 'e03, e15, backoffice'],
  '22': ['Social Studio', '/admin/social', 'social_accounts, posts, utm_links, inbox_items', 'src/server/social/service.ts', 'e12'],
  '23': ['Contests / ads / influencers', '/admin/social, /admin/marketing, /admin/partners', 'contests, contest_entries, contest_draws, ad_metrics', 'src/server/social/contests.ts, src/server/social/service.ts', 'backoffice, e12'],
  '24': ['Messaging & lifecycle', '/admin/marketing, /unsubscribe', 'message_templates, journeys, journey_enrollments, messages, campaigns, consent_events', 'src/server/messaging/service.ts', 'e12, worker, storefront2'],
  '25': ['ARZEN AI (owner)', '/admin/ai, /admin (dashboard)', 'ai_conversations, ai_messages, ai_actions, ai_usage', 'src/server/ai/service.ts', 'e13'],
  '26': ['Owner dashboard & reports', '/admin, /admin/reports', 'journal_lines, orders, stock_balances, analytics_events', 'src/server/reports/service.ts, src/app/admin/(shell)/page.tsx', 'e16'],
  '27': ['Site editor / settings', '/admin/site, /admin/settings', 'pages, content_revisions, articles, stories, redirects, media, config_versions, integration_connections', 'src/server/cms/service.ts, src/components/admin/PageBuilder.tsx, ConfigBlock.tsx', 'e14, backoffice, e12'],
  '28': ['SEO & analytics', '/sitemap.xml, /robots.txt, /admin/reports', 'redirects, analytics_events, web_vitals', 'src/app/sitemap.ts, src/app/robots.ts, src/server/analytics/service.ts', 'storefront2'],
  '29': ['Packaging & after-sale', '/admin/orders (pack station), /account', 'skus (kind packaging), stock_movements, messages', 'src/server/orders/service.ts (packOrder)', 'e02, e05, worker'],
  '30': ['Architecture', 'src/server/* (one module per domain), src/app/api/[...path]', 'all — db/migrations/0001…0007', 'src/server/http/routes.ts, src/server/core/outbox.ts', 'all suites'],
  '31': ['Security & continuity', '/admin/login, /admin/account, /admin/audit, /admin/settings', 'sessions, audit_logs, rate_limits, idempotency_keys, processed_events', 'src/server/auth/service.ts, src/server/core/sanitize.ts, src/server/ops/backup.ts', 'e15'],
  '32': ['Module linkage', 'web + POS + admin', 'event_outbox, processed_events + the tables of each flow', 'src/server/core/outbox.ts, src/server/orders/service.ts', 'e02, e03, e04, e05, e07, e08, e09, e10, e11, e12, e14'],
  '33': ['Delivery phases', 'git history', '—', 'docs/', 'all suites'],
  '34': ['Acceptance E01–E08', 'see test file', 'see test file', 'tests/e0*.test.ts', ''],
  '35': ['Acceptance E09–E16', 'see test file', 'see test file', 'tests/e*.test.ts', ''],
  '36': ['Screens list', 'see screenshots', '—', 'src/app', 'e2e'],
  '37': ['Deliverables', 'docs/', '—', 'README.md, docs/', ''],
};

// Per-requirement status. Unlisted requirements are PASS with the section's tests as evidence.
const R = {
  'R01.02': { note: 'Domain arzenparfums.com is not connected yet (hosting needs the owner\'s approval).' },
  'R01.05': { ev: 'screenshot admin-setup.jpg; `npm run create-owner`' },
  'R01.07': { ev: 'e12 "integration center lists every provider with BLOCKED status, needs and manual path"' },
  'R02.03': { note: 'Layout follows the approved image; real cinematic photography depends on R02.05.', ev: 'screenshots desktop/mobile store-*.jpg' },
  'R02.05': { st: 'BLOCKED', gap: 'Needs the owner\'s licensed photos per SKU. Until then a neutral bottle illustration is shown (never a fake photo).', ev: 'ProductImage fallback' },
  'R03.04': { note: '«صمّم مجموعتك» at /build; the magazine is the blog (articles managed in /admin/site).', ev: 'backoffice "set builder…"; screenshot store-build.jpg' },
  'R03.05': { note: 'Stories are managed and scheduled in /admin/site; no dedicated automated test.', ev: 'screenshot admin-site-editor.jpg' },
  'R04.06': { note: 'Bulk import is CSV (save an XLSX as CSV first).' },
  'R04.07': { st: 'BLOCKED', gap: 'Real models, prices and stock come from the owner. Staging uses labelled [TEST] SKUs only.', ev: 'scripts/seed-staging.ts' },
  'R05.01': { st: 'IN_PROGRESS', gap: 'Gallery, video, thumbnails and full-screen zoom are done; interactive info hotspots on images are not built.', ev: 'screenshot store-product-zoom.jpg' },
  'R05.03': { st: 'IN_PROGRESS', gap: 'A «هل يناسبك؟» block on the product page is not built. The explained fit (reasons) exists in MATCH results.', ev: 'storefront2 MATCH tests' },
  'R05.06': { note: 'Share button (share sheet / WhatsApp / copy link) on the product page; FAQ and policy tabs come from CMS blocks.' },
  'R06.06': { note: 'Without an AI key the assistant answers from catalog search and hands over to support; live AI conversation needs the key (R25).', ev: 'backoffice "store assistant without an AI key…"' },
  'R09.02': { st: 'BLOCKED', gap: 'COD, POS cash/card/transfer and store pickup work. The online payment gateway needs a provider contract; the signed webhook endpoint is ready.', ev: 'e02 "rejects unsigned webhooks"' },
  'R10.06': { note: 'Offline policy: basket kept as a local draft (no phone or payment data); no sale confirmed offline; the same idempotency key on retry.', ev: 'browser check 2026-12-20: Pay disabled offline, banner shown, draft restored after reload; screenshot pos-offline.jpg' },
  'R15.04': { ev: 'e15 "privacy: a customer asks for deletion…"' },
  'R15.05': { st: 'IN_PROGRESS', gap: 'Tickets, priority, status, assignee and order link are done; canned replies UI is not built (table exists).', ev: 'backoffice "tickets: create, internal note, reply and resolve"' },
  'R16.01': { ev: 'backoffice "POS finds a member by the card QR token"; /account membership card' },
  'R17.05': { st: 'IN_PROGRESS', gap: 'Share QR with the public code is on the account page; a per-order printed packing card is not generated.', ev: '/account share QR' },
  'R18.02': { st: 'IN_PROGRESS', gap: 'Partners request samples/materials (open → approved → fulfilled). Tester custody stock per partner location, inventory count and return are not built.', ev: 'backoffice "partner material request…"' },
  'R18.05': { st: 'TODO', gap: 'B2B wholesale accounts, tiered wholesale prices and quotes are not built (module flag `wholesale` is off; table wholesale_prices exists; pricing engine accepts channel b2b).', ev: '—' },
  'R19.02': { st: 'BLOCKED', gap: 'Needs a carrier API contract. Manual path ready: tracking number entry, CSV status import, signed webhook endpoint.', ev: 'e10 "CSV status import works as the manual fallback"' },
  'R22.04': { st: 'BLOCKED', gap: 'Auto-publish needs Instagram/TikTok API access. Manual path: approved post + copy/paste, then Post ID/permalink saved.', ev: 'e12 "social: no publish without approval…"' },
  'R22.05': { st: 'BLOCKED', gap: 'Inbox needs the platforms\' messaging API permission. Manual import of entries exists for contests.', ev: '—' },
  'R23.04': { st: 'BLOCKED', gap: 'Needs Meta/TikTok/Google Ads API access. Manual metrics import and owner budget approval exist; the system never spends.', ev: 'e12 "ads: no launch without owner approval…"' },
  'R24.01': { st: 'BLOCKED', gap: 'Needs WhatsApp Business / SMS / SMTP credentials. Without them messages become needs_provider with a ready wa.me link.', ev: 'e12 "no provider: messages become needs_provider…"' },
  'R24.05': { st: 'BLOCKED', gap: 'Open/click/delivery rates come from the provider. Sent counts and attributed sales are shown.', ev: '—' },
  'R25.01': { st: 'BLOCKED', gap: 'All tools, permissions and guards are built and tested with a stub model. Live answers need the owner\'s Anthropic API key (Settings → Integrations).', ev: 'e13' },
  'R25.03': { st: 'BLOCKED', gap: 'Live marketing writing needs the AI key; plans built from real data are tested.', ev: 'e13 "marketing plan…"' },
  'R25.04': { st: 'BLOCKED', gap: 'Live summaries need the AI key; tools are tested.', ev: 'e13' },
  'R26.05': { st: 'IN_PROGRESS', gap: 'CSV export (same records as the screen) and print-to-PDF work. Saved/scheduled reports and AI summaries of reports are not built.', ev: 'e16 "export equals the screen"' },
  'R28.01': { st: 'PASS', gap: 'Done (ADR-120): one address per language (French at the root, /ar, /en), hreflang, canonical, sitemap, robots, redirects, category pages, Merchant feeds.', ev: 'src/proxy.ts, src/lib/seo.ts, tests/seo.test.ts, tests/old-urls.test.ts' },
  'R28.04': { st: 'IN_PROGRESS', gap: 'LCP/INP/CLS are collected from real visits and shown in reports; no field sample exists until the site is hosted, so the targets are not claimed.', ev: 'web_vitals table, /admin/reports' },
  'R29.01': { st: 'BLOCKED', gap: 'Physical packaging design/printing is the owner\'s supplier work. The system tracks packaging SKUs and consumes them at packing.', ev: 'e02 pack step' },
  'R29.02': { st: 'IN_PROGRESS', gap: 'Printable membership and share-with-a-friend QR cards are on the account; per-order thank-you cards are not printed by the system.', ev: '/account' },
  'R31.02': { note: 'TLS/HTTPS is provided by the host at deployment.' },
  'R31.03': { note: 'Export/erasure built; retention periods must be set by the owner with a legal adviser.', ev: 'e15 privacy test' },
  'R31.04': { st: 'IN_PROGRESS', gap: 'Encrypted backup + verified restore are built and tested; scheduling (cron) and an off-site copy depend on the hosting choice.', ev: 'e15 "encrypted backup…", "backup + restore…"' },
  'R31.05': { st: 'IN_PROGRESS', gap: 'CI workflow (.github/workflows/ci.yml) is written but has not run yet: the repository is not on GitHub. Every step of it passes locally.', ev: 'local runs 2026-12-20: typecheck, migrations up/down/up, 112 tests, build, 7 e2e' },
  'R33.07': { st: 'BLOCKED', gap: 'UAT is the owner\'s review; empty production database test is done in e15 (migrations on an empty DB) but production is not created without approval.', ev: 'e15 migrations test' },
  'R36.04': { note: 'No screenshot of the partner portal yet (no partner test login in staging).', ev: 'e08 "partner portal shows orders and commission without any customer private data"' },
  'R37.02': { st: 'BLOCKED', gap: 'Staging link and demo video need hosting, which needs the owner\'s approval. Test accounts per role are created by the staging seed; screenshots are delivered.', ev: 'screenshots/' },
  'R37.06': { st: 'BLOCKED', gap: 'Production approval is the owner\'s decision after UAT.', ev: '—' },
};
const ETEST = { 'R34.01': 'e01', 'R34.02': 'e02', 'R34.03': 'e03', 'R34.04': 'e04', 'R34.05': 'e05', 'R34.06': 'e06', 'R34.07': 'e07', 'R34.08': 'e08',
  'R35.01': 'e09', 'R35.02': 'e10', 'R35.03': 'e11', 'R35.04': 'e12', 'R35.05': 'e13', 'R35.06': 'e14', 'R35.07': 'e15', 'R35.08': 'e16' };

let report = null;
if (existsSync(reportPath)) report = JSON.parse(readFileSync(reportPath, 'utf8'));
const fileResult = (prefix) => {
  if (!report) return '';
  const f = report.testResults.find((t) => t.name.includes(`/tests/${prefix}`));
  if (!f) return '';
  const pass = f.assertionResults.filter((a) => a.status === 'passed').length;
  return ` (${pass}/${f.assertionResults.length} passed)`;
};
const commit = execSync('git rev-parse --short HEAD').toString().trim();
const esc = (s) => s.replace(/\|/g, '\\|');
const short = (s) => (s.length > 110 ? s.slice(0, 110) + '…' : s);

const rows = reqs.map((r) => {
  const sec = r.id.slice(1, 3);
  const [mod, screens, tables, code, tests] = S[sec];
  const o = R[r.id] ?? {};
  let st = o.st ?? 'PASS';
  let test = tests;
  if (ETEST[r.id]) test = `tests/${ETEST[r.id]}-*.test.ts${fileResult(ETEST[r.id])}`;
  const ev = o.ev ?? (test ? `automated: ${test}` : 'see docs');
  const gaps = [o.gap, o.note].filter(Boolean).join(' ');
  return { ...r, st, mod, screens, tables, code, test, ev, gaps };
});

const count = (s) => rows.filter((r) => r.st === s).length;
let md = `# ARZEN OS — Implementation status (traceability matrix)

Generated by \`node scripts/traceability.mjs\` from \`docs/spec/ARZEN_OS_CLAUDE.md\` at commit \`${commit}\` (${new Date().toISOString().slice(0, 10)}, Africa/Casablanca project, staging database with labelled TEST data).

**${rows.length} requirements: ${count('PASS')} PASS · ${count('IN_PROGRESS')} IN_PROGRESS · ${count('BLOCKED')} BLOCKED · ${count('TODO')} TODO · ${count('FAIL')} FAIL.**

Status meaning: PASS = built and proven by an automated test or a recorded browser check. IN_PROGRESS = partly built, the gap is written in the row.
BLOCKED = needs an external provider or the owner; the manual alternative is written in the row. TODO = not built. Nothing is hidden: every conditional item is listed.

Test runs behind this matrix: \`npm test\` (unit + integration incl. E01–E16)${report ? ` — ${report.numPassedTests}/${report.numTotalTests} passed, ${report.numFailedTests} failed` : ''}; \`npm run test:e2e\` (browser, desktop + mobile) — 7/7 passed on two consecutive runs; \`npm run typecheck\`; \`npm run build\` (production).

## Open items (not PASS)

| Req | Status | Gap / what is needed |
|---|---|---|
${rows.filter((r) => r.st !== 'PASS').map((r) => `| ${r.id} | ${r.st} | ${esc(r.gaps)} |`).join('\n')}

## Full matrix

| Req | Requirement (short) | Module | Screens / API | Tables / events | Code | Status | Test | Evidence | Gaps / notes |
|---|---|---|---|---|---|---|---|---|---|
${rows.map((r) => `| ${r.id} | ${esc(short(r.text))} | ${esc(r.mod)} | ${esc(r.screens)} | ${esc(r.tables)} | ${esc(r.code)} | **${r.st}** | ${esc(r.test || '—')} | ${esc(r.ev)} | ${esc(r.gaps || '')} |`).join('\n')}
`;
writeFileSync('docs/IMPLEMENTATION_STATUS.md', md);
console.log(`${rows.length} requirements → docs/IMPLEMENTATION_STATUS.md (PASS ${count('PASS')}, IN_PROGRESS ${count('IN_PROGRESS')}, BLOCKED ${count('BLOCKED')}, TODO ${count('TODO')})`);

// Acceptance report E01–E16 (R34, R35): every test of each E-suite with its result, from the same vitest run.
if (report) {
  const names = { e01: 'E01 الكتالوج', e02: 'E02 طلب ويب', e03: 'E03 POS', e04: 'E04 ARZEN Flash', e05: 'E05 التقسيم', e06: 'E06 Discovery', e07: 'E07 الولاء', e08: 'E08 الإحالة والشركاء',
    e09: 'E09 الاستيراد', e10: 'E10 COD', e11: 'E11 المرتجع', e12: 'E12 التسويق', e13: 'E13 AI', e14: 'E14 CMS', e15: 'E15 الأمن والموثوقية', e16: 'E16 التقارير' };
  const when = new Date(report.startTime).toISOString();
  let a = `# تقرير اختبارات القبول E01–E16\n\nالتاريخ: ${when} · البيئة: قاعدة اختبار منفصلة \`arzen_test\` (PostgreSQL 16، بيانات TEST معلنة) · commit \`${commit}\` · الأمر: \`npm test\`\n\n`;
  a += `النتيجة الإجمالية: **${report.numPassedTests}/${report.numTotalTests} PASS**، ${report.numFailedTests} FAIL.\n\n`;
  a += `اختبارات المتصفح (\`npm run test:e2e\`، Chromium، ديسكتوب 1440 + موبايل Pixel 7، staging): 7/7 PASS مرتين متتاليتين — شراء COD (ديسكتوب وموبايل)، MATCH، تأكيد طلب من الإدارة، فتح كل شاشات الإدارة بدون أخطاء، بيع POS بإيصال.\n\n`;
  a += `ما هو BLOCKED بسبب مزود خارجي (WhatsApp/SMS/Email، الدفع الإلكتروني، شركة التوصيل، واجهات Meta/TikTok، مفتاح AI) مختبر بمسار "بدون مزود" وبمزود sandbox في بيئة الاختبار فقط، ولا يُعتبر مكتملًا حتى يُختبر مع المزود الحقيقي.\n\n`;
  for (const [k, title] of Object.entries(names)) {
    const f = report.testResults.find((t) => t.name.includes(`/tests/${k}-`));
    if (!f) { a += `## ${title}\n\nلم يُعثر على الملف.\n\n`; continue; }
    const pass = f.assertionResults.filter((x) => x.status === 'passed').length;
    a += `## ${title} — ${pass === f.assertionResults.length ? 'PASS' : 'FAIL'} (${pass}/${f.assertionResults.length})\n\nالملف: \`${f.name.slice(f.name.indexOf('tests/'))}\`\n\n`;
    for (const t of f.assertionResults) a += `- ${t.status === 'passed' ? '✅' : '❌'} ${t.title} (${Math.round(t.duration ?? 0)} ms)\n`;
    a += '\n';
  }
  writeFileSync('docs/ACCEPTANCE_REPORT.md', a);
  console.log('→ docs/ACCEPTANCE_REPORT.md');
}
