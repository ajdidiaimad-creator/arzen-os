# تقرير اختبارات القبول E01–E16

التاريخ: 2026-12-20T14:18:49.524Z · البيئة: قاعدة اختبار منفصلة `arzen_test` (PostgreSQL 16، بيانات TEST معلنة) · commit `88c1d09` · الأمر: `npm test`

النتيجة الإجمالية: **112/112 PASS**، 0 FAIL.

اختبارات المتصفح (`npm run test:e2e`، Chromium، ديسكتوب 1440 + موبايل Pixel 7، staging): 7/7 PASS مرتين متتاليتين — شراء COD (ديسكتوب وموبايل)، MATCH، تأكيد طلب من الإدارة، فتح كل شاشات الإدارة بدون أخطاء، بيع POS بإيصال.

ما هو BLOCKED بسبب مزود خارجي (WhatsApp/SMS/Email، الدفع الإلكتروني، شركة التوصيل، واجهات Meta/TikTok، مفتاح AI) مختبر بمسار "بدون مزود" وبمزود sandbox في بيئة الاختبار فقط، ولا يُعتبر مكتملًا حتى يُختبر مع المزود الحقيقي.

## E01 الكتالوج — PASS (5/5)

الملف: `tests/e01-catalog.test.ts`

- ✅ creates an IBRAQ product + SKU; publishing is refused until it is complete (13 ms)
- ✅ stock role cannot edit the catalog or prices; receiving 10 units sets real cost (22 ms)
- ✅ two images + Arabic description → publish; cashier cannot publish (8 ms)
- ✅ appears in search (Arabic, typo, barcode), product page and POS lookup — without cost (14 ms)
- ✅ price change keeps history; fake compare-at price is refused (3 ms)

## E02 طلب ويب — PASS (2/2)

الملف: `tests/e02-web-order.test.ts`

- ✅ places, fulfils and delivers a COD order with correct effects everywhere (51 ms)
- ✅ rejects unsigned webhooks and invalid coupons clearly (4 ms)

## E03 POS — PASS (2/2)

الملف: `tests/e03-pos.test.ts`

- ✅ sells by barcode to the web customer, with points, approved discount and commission (62 ms)
- ✅ never sells the last unit twice across web and POS (same branch, concurrent) (21 ms)

## E04 ARZEN Flash — PASS (5/5)

الملف: `tests/e04-flash.test.ts`

- ✅ quota is held out of regular stock and nothing sells before the start (13 ms)
- ✅ 50 concurrent attempts → exactly 30 sold, no negative stock, per-customer limit enforced (379 ms)
- ✅ a second campaign overlapping today is refused at approval (4 ms)
- ✅ server ends the campaign at its time regardless of client clock; expired price refused; cancellation does not revive (13 ms)
- ✅ tomorrow's teaser never leaks the product before start, then reveals on time (5 ms)

## E05 التقسيم — PASS (5/5)

الملف: `tests/e05-decant.test.ts`

- ✅ opening the bottle removes it from sellable stock (mother bottle never sold sealed) (15 ms)
- ✅ produces 10 × 5ml with 2ml waste, consumes packaging, computes unit cost (15 ms)
- ✅ refuses a production that needs more than the 48ml left (3 ms)
- ✅ sells decants at POS and gifts one as a sample with a web order; COGS uses the batch cost (40 ms)
- ✅ traces batch → bottle → source lot → worker → sales and gifts; bottle report is consistent (5 ms)

## E06 Discovery — PASS (5/5)

الملف: `tests/e06-discovery.test.ts`

- ✅ builder lists samples with real stock; an out-of-stock component is refused (no silent substitution) (25 ms)
- ✅ box order reserves each sample; delivery issues the credit exactly once (43 ms)
- ✅ credit applies only to a tried full size, and only once (11 ms)
- ✅ feedback after delivery drives an explained recommendation (personalized only with consent) (7 ms)
- ✅ returning a box revokes its unused credit; opened samples go to quarantine, not back on sale (44 ms)

## E07 الولاء — PASS (5/5)

الملف: `tests/e07-loyalty.test.ts`

- ✅ 5 qualifying orders across web and POS fill the card and create one entitlement (102 ms)
- ✅ a 6th order of exactly 800 MAD does not qualify (strict threshold) (6 ms)
- ✅ a 6th order above 800 MAD reserves the real gift; cancelling gives the entitlement and stock back (16 ms)
- ✅ two parallel checkouts cannot use the same gift twice (17 ms)
- ✅ delivery consumes the card and starts a new cycle; points voucher cannot exceed the balance (26 ms)

## E08 الإحالة والشركاء — PASS (7/7)

الملف: `tests/e08-referral-partners.test.ts`

- ✅ self-referral is refused with a clear reason (5 ms)
- ✅ friend link gives the friend discount; with both codes only ONE attribution (referral by priority) (10 ms)
- ✅ the friend discount is for the first order only (3 ms)
- ✅ delivery qualifies the referral; after maturity the referrer gets credit; partner commission never paid on the same order (18 ms)
- ✅ partner link order: commission pending on delivery, approved after maturity, settled with proof (29 ms)
- ✅ a return reverses the partner commission and the referral reward per policy (26 ms)
- ✅ partner portal shows orders and commission without any customer private data; other partners are refused (6 ms)

## E09 الاستيراد — PASS (5/5)

الملف: `tests/e09-import.test.ts`

- ✅ PO with frozen FX; costs allocated by weight / value / direct; preview proves Σ allocations = Σ costs (30 ms)
- ✅ partial receipt at provisional landed cost; a real sale books COGS at that cost (32 ms)
- ✅ final receipt with one damaged unit spreads its cost; report total = sum of costs (13 ms)
- ✅ late invoice after receipt: remaining stock and COGS adjusted, history kept (7 ms)
- ✅ two-step transfer and an approved stock count; stock never negative; GL still equals valuation (17 ms)

## E10 COD — PASS (5/5)

الملف: `tests/e10-cod.test.ts`

- ✅ signed carrier webhook delivers once; duplicate and unsigned/replayed events are rejected (46 ms)
- ✅ settlement 700 → 665 received + 35 fee, matched to the order (8 ms)
- ✅ multi-order settlement with one partial collection and one refused parcel (return fee), goods re-sorted from quarantine (63 ms)
- ✅ receivable report equals the ledger; refused order never booked revenue (3 ms)
- ✅ CSV status import works as the manual fallback and reports bad lines (18 ms)

## E11 المرتجع — PASS (4/4)

الملف: `tests/e11-returns.test.ts`

- ✅ cancel before shipping releases the reservation and books nothing; shipped orders cannot be cancelled (46 ms)
- ✅ partial return of a sealed unit refunds the paid share (discount included), restocks, reverses COGS and points (44 ms)
- ✅ an opened unit goes to quarantine (never straight back on sale); destroying it after inspection moves cost to shrinkage (19 ms)
- ✅ POS return reverses the employee commission and pays cash from the shift (24 ms)

## E12 التسويق — PASS (10/10)

الملف: `tests/e12-marketing.test.ts`

- ✅ templates: unknown variables and marketing SMS without opt-out are refused; approval needs marketing.approve (8 ms)
- ✅ campaign: preview counts only consenting customers; approval requires a test send; sends nothing before approval (15 ms)
- ✅ no provider: messages become needs_provider with a ready wa.me manual link (BLOCKED, not faked) (8 ms)
- ✅ enqueue: no consent → suppressed; same dedupe key twice → one message (4 ms)
- ✅ sandbox provider (test env only): quiet hours defer, daily cap defers, then sends with a provider id (15 ms)
- ✅ unsubscribe cancels queued marketing messages and suppresses future ones (3 ms)
- ✅ abandoned cart journey: one message per cart; buying the cart cancels the pending message (31 ms)
- ✅ social: no publish without approval; sandbox Instagram stores Post ID + permalink; TikTok uses the manual path with URL proof (24 ms)
- ✅ ads: no launch without owner approval of the exact budget; never spends from the system (8 ms)
- ✅ integration center lists every provider with BLOCKED status, needs and manual path; secrets never returned (2 ms)

## E13 AI — PASS (8/8)

الملف: `tests/e13-ai.test.ts`

- ✅ today's profit: answer figures equal the P&L, with period, source and link; nothing unverified (12 ms)
- ✅ a model that invents a figure is flagged: the number is marked unverified, never shown as fact (3 ms)
- ✅ Flash product: candidates come from real stock/cost; the AI only proposes; approval creates a DRAFT that still needs owner approval (18 ms)
- ✅ marketing plan: built from real consents/stock; a template is proposed, saved only after approval, as an unapproved draft (13 ms)
- ✅ permissions: support cannot see or call expenses/profit tools; no tool exposes secrets; a forced call is refused and logged (8 ms)
- ✅ kill switch: AI off answers "disabled" without calling the model, and a web order still completes (20 ms)
- ✅ provider not connected → BLOCKED with the manual path; monthly token budget stops calls (6 ms)
- ✅ tool output reaches the model wrapped as untrusted data (10 ms)

## E14 CMS — PASS (4/4)

الملف: `tests/e14-cms.test.ts`

- ✅ theme: colour and font change with contrast guard, publish and rollback (16 ms)
- ✅ home page: draft, staff preview, publish, hero/image change, rollback; script stripped; unsafe link refused (35 ms)
- ✅ article revision: publish, edit, rollback; body sanitized (15 ms)
- ✅ cart, favorites and checkout from the cart; a confirmed order keeps its snapshot after discount/shipping/loyalty changes (41 ms)

## E15 الأمن والموثوقية — PASS (12/12)

الملف: `tests/e15-security.test.ts`

- ✅ login: generic error, lockout after repeated failures, rate limit per email (278 ms)
- ✅ owner must enrol and pass TOTP MFA; until then the session has no permissions; CSRF token is checked (53 ms)
- ✅ weak passwords are refused; only an owner can create an owner (19 ms)
- ✅ IDOR: a customer cannot read another customer's order by changing the id; branch staff cannot see other branches (49 ms)
- ✅ privacy: a customer asks for deletion; export needs PII rights; erasure is refused with open orders, then anonymises and keeps the books (28 ms)
- ✅ XSS: scripts, event handlers and javascript: links are stripped; only https/relative links allowed (3 ms)
- ✅ uploads: real type checked by content; SVG/HTML or a renamed script are refused; alt text required (9 ms)
- ✅ duplicate delivery events never double count; test fixtures are hidden from the production storefront (53 ms)
- ✅ backup + restore into a fresh database reproduces every table count and the ledger/stock totals (1160 ms)
- ✅ encrypted backup: no plaintext dump is kept, restore needs the key, and a wrong key is refused (1066 ms)
- ✅ migrations apply on an empty database, roll back completely and re-apply (2045 ms)
- ✅ no secrets or keys committed in the source tree (27 ms)

## E16 التقارير — PASS (6/6)

الملف: `tests/e16-reports.test.ts`

- ✅ day and month comparison: gross, discounts, returns, net and gross profit from the journal (7 ms)
- ✅ branch and channel comparison add up to the total (3 ms)
- ✅ dashboard KPIs drill down to records that sum to the KPI; missing data is unavailable, not zero (10 ms)
- ✅ export equals the screen (same records, same total) and is formula-injection safe (2 ms)
- ✅ permissions: a cashier cannot read reports; a manager cannot see profit KPIs without finance access (3 ms)
- ✅ expenses: four-eyes approval, posting and payment feed the P&L (8 ms)

