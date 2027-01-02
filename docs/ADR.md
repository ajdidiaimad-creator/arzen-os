# Architecture decisions (ADR)

Each record: context → decision → consequences. Dates are the build date (December 2026).

## ADR-001 Modular monolith on one PostgreSQL database
**Context.** The spec requires one source of truth shared by store, POS, admin, finance and marketing (R30.01, R32), for a single
Moroccan retailer with a small team. **Decision.** One Next.js application with one module per domain under `src/server/<domain>`
(catalog, pricing, inventory, orders, pos, lab, discovery, purchasing, customers, loyalty, referral, partners, shipping, payments,
finance, reports, cms, messaging, social, ai, analytics, ops). Modules call each other through exported functions inside one database
transaction. **Consequences.** A web order, a POS sale and a decant production all change stock, ledger and CRM atomically; no
synchronisation between services. Splitting a module out later is possible because modules do not share tables informally.

## ADR-002 Plain SQL migrations with rollback files
**Decision.** `db/migrations/000N_*.sql` forward and `db/migrations/down/000N_*.sql` backward, run by `scripts/migrate.ts`
inside a transaction. **Consequences.** The schema is readable by any developer; a test applies all migrations to an empty
database, rolls them all back and re-applies them (R31.05).

## ADR-003 Money as integer centimes, MAD, with frozen FX on purchases
**Decision.** All amounts are `bigint` centimes. Purchase orders keep their currency and the exchange rate frozen at approval;
landed cost is converted once. **Consequences.** No floating-point drift; the journal always balances to the centime (E16).

## ADR-004 Double-entry ledger fed by business events
**Decision.** `finance/ledger.ts` posts balanced journal entries (`journal_entries`, `journal_lines`) with a reference
(order, shipment, receipt, return, shift, payout…) for every money event: delivery recognises revenue and COGS, COD settlement
moves the receivable, returns reverse. Reports read the journal and stock movements, never a separate counter.
**Consequences.** Dashboard KPIs drill down to the records that make them (R26, E16). The chart of accounts must be reviewed by a
Moroccan accountant before production (listed in OWNER_SETTINGS).

## ADR-005 Inventory = lots + movements + reservations
**Decision.** Stock lives in `inventory_lots` per location; every change is a `stock_movements` row; FIFO consumption gives real
COGS; orders reserve (`reservations`) on confirmation and consume on shipping/sale. Flash quotas and Discovery samples are
reservations, bundles reserve their components. Row locks prevent overselling the last unit across web and POS (E03, E04).

## ADR-006 One pricing engine for web, POS and B2B
**Decision.** `pricing/engine.ts` is a pure function (lines + promotions + context → priced lines, discounts, shipping, points,
credit). `pricing/service.ts` loads its inputs from the database; the browser never sends a price. The checkout stores an immutable
`pricing_snapshot` per order (R08.06). **Consequences.** A promotion configured once applies in the cart, the set builder and
the till; historical orders never change when rules change (E14).

## ADR-007 Configuration as versioned documents
**Decision.** Business rules (loyalty, referral, shipping, Flash, checkout, theme, AI, modules…) are JSON documents in
`config_versions` with draft → publish → rollback and audit. Defaults are deliberately empty (no invented discounts or fees).
**Consequences.** The owner changes rules without a developer (R27.04); every change is dated and reversible.

## ADR-008 Single route table with built-in guards
**Decision.** `src/server/http/routes.ts` declares every API as `'METHOD path' → { who, schema, run }`. The handler enforces
the audience (public, customer, staff, partner), zod validation, CSRF, rate limits and idempotency keys before `run`.
Permissions are checked again inside services (`requirePerm`, branch scope). **Consequences.** No endpoint can skip validation;
IDOR and permission tests cover the services directly (E15).

## ADR-009 Events through an outbox
**Decision.** Services `emit()` domain events into `event_outbox` in the same transaction; the worker (`npm run worker`) processes
them and side jobs (messages, maturity of points and commissions, reservation expiry, Flash start/end). Incoming webhooks are
signed (HMAC) and de-duplicated in `processed_events`. **Consequences.** Duplicate deliveries never double count (E10, E15).

## ADR-010 External providers are optional and explicit
**Decision.** Each provider (payment, carrier, WhatsApp/SMS/Email, Instagram/TikTok, ads, AI) is a row in
`integration_connections` with encrypted secrets (AES-256-GCM with `APP_ENCRYPTION_KEY`). Without it the feature reports
**BLOCKED**, states what it needs, and offers a manual path. A sandbox provider exists only in the test environment.
**Consequences.** Nothing pretends to send, publish or charge (R01.07, R24, R22).

## ADR-011 AI proposes, people approve
**Decision.** ARZEN AI uses tool calls that read the same services as the screens, filtered by the user's permissions. Tool output
is wrapped as untrusted data; numbers not coming from a tool are flagged; any write becomes a draft or a pending action that a person
approves. A kill switch and a monthly budget stop calls without affecting sales (E13). The storefront assistant shows product cards
only from tool results and falls back to catalog search when AI is off.

## ADR-012 Security baseline
Argon2 password hashes, session rotation, TOTP MFA for owner/finance/admin roles, lockout and rate limits, CSRF tokens,
HTML sanitisation, content-checked uploads (no SVG/HTML), audit log of sensitive changes, security alerts, encrypted backups with a
verified restore, test fixtures hidden from production queries, and a test that fails if a secret is committed.

## ADR-013 Offline POS policy
The till never confirms a sale offline: stock and money are decided by the server. The basket is kept as a local draft (no customer
phone or payment data) and the sale is sent with the same idempotency key when the connection returns (R10.06).

## ADR-014 Storefront rendering
Server components render catalogue pages from the database on each request (prices and stock always current; no customer data cached).
Client components are limited to interactive parts (cart, MATCH, set builder, gallery, assistant). Arabic RTL first, French via
`?lang=fr`; replaced by one address per language in ADR-120.

## ADR-015 — Storefront restyled to a deeper luxury palette (owner request, 2026-12-20)
- **Context:** after seeing the online demo, the owner asked to change the overall design and colours to something "beautiful and luxurious".
- **Decision:** keep the white/ivory base required by the original brief, and move accents to deep ink (#14110D), champagne gold (#B08D57 / #D9BF8C) and ivory (#F7F2EA). Dark announcement bar, dark hero (uses a real product lifestyle photo when the owner has not uploaded a hero image), jewel-tone taste tiles, dark footer with the white logo, boutique product cards (4:5 photos, hover second photo) and a sticky two-column product page.
- **Owner control:** colours stay editable in Admin → Site → Theme (contrast guard unchanged); the defaults above apply until the owner publishes another theme.
- **Update (owner, later the same day):** after several iterations the owner chose a **white background** with navy + gold accents and **square product photos** (cards and product page). Palette classes remain available for preview with `?pal=navy|emerald|bordeaux|noir`.

## ADR-016 — Storefront rebuilt as a "clean modern shop" (owner choice, 2026-12-21)
- **Context:** the owner rejected the boutique/luxury iterations and picked the "clean modern shop" direction (Sephora / Notino style).
- **Decision:** white background, black type in one sans family (Tajawal), flat black buttons, gold only as a small hint; header with a large always-visible search bar and a brand/category menu; home = photo banner + brand tiles + product grids with "view all"; shop page with filters always visible in a side column (collapsible on mobile); square product photos; product page with trust list (COD, delivery, authenticity).

## ADR-017 — "Atelier" signature identity (owner asked for a unique, stunning design, 2026-12-21)
- Home: giant outlined ARZEN wordmark behind a floating trio of real bottle photos, drifting scent "auras", rotating notes (عود، مسك، عنبر…), key facts, scrolling brand ribbon, numbered editorial sections (houses list with hover photos, mood tiles with coloured auras, numbered picks scroller, discovery-box story with animated vials, new arrivals).
- Motion: CSS only plus a tiny IntersectionObserver for scroll reveals; disabled under prefers-reduced-motion; content stays visible if JS is off.
- Shop/product pages keep the clean modern usability layer, with rounded aura-glow cards.

## ADR-018 — Floral bloom (owner request: «ادخال الوان مزهرة»)
- Each product photo sits on a soft floral backdrop (rose, peach, jasmine, mint, sky, lavender, peony) chosen from its bottle colour.
- `scripts/product-colors.ts` reads the bottle colour from the main photo (cap ignored, strongest hue wins) into `products.theme.accent` with `accentSource: 'photo'`; an owner-set colour (`accentSource: 'owner'`) is never overwritten. The demo workflow runs it after import.
- `src/lib/floral.ts` maps colour → flower; beige/gold bottles rotate through warm flowers so the grid stays varied.
- Atelier accents move from saffron to a rose → coral → lavender gradient; hero gets four flower-coloured auras and falling petals (hidden with reduced motion).
- Photos keep white source files; `mix-blend-mode: multiply` lets the backdrop show through.

## ADR-019 — Moroccan touch (owner request: «ضف لمسة مغربية على نفس الديزاين»)
- Same floral Atelier design; Moroccan elements added on top, no new photos or fonts.
- Zellige khatam (eight-pointed star) tile as inline SVG: a band under the hero, a band on top of the footer, faint fill in the discovery box.
- A Moroccan arch (doorway) with zellige fill and a star finial frames the hero bottles; mood cards become arched doorways.
- Section numbers sit inside a khatam star; brand ribbon alternates ❀ with the star. Majorelle blue (#2f4fb5) is the Moroccan accent.
- Hero line «عطور الخليج بذوق مغربي».

## ADR-019 — Moroccan touch (reverted)
- Tried zellige bands, arch frames and Majorelle accents; the owner asked to go back («لا رجعه كيف كان»). Reverted to ADR-018 floral design.

## ADR-020 — Official brand logos and «عطر اليوم» on the home page
- Logos: `scripts/fetch-brand-logos.mjs` (workflow "Fetch brand logos", branch `brand-logos`) collects logo candidates from each brand's official website; one per brand was picked by eye, background removed and trimmed into `imports/<brand>/logo.png` (sources in `imports/LOGO_SOURCES.json`). `scripts/import-brand-logos.ts` attaches them to `brands.logo_media_id`; a logo the owner uploads in the back-office is never overwritten. Shown on the home houses list, brand ribbon, /brands, brand pages, product pages and the perfume of the day.
- Perfume of the day: `perfumeOfTheDay()` picks one in-stock published perfume from the Morocco date (same for everyone, changes at Moroccan midnight, countdown to the change). Normal price only, never an invented discount. When the owner has an approved ARZEN FLASH live, the spotlight shows that offer instead (real reference price, flash price, quota, server countdown). Shown on the home page under the hero and on /flash.

## ADR-021 — IBRAQ catalogue replaced by the owner's photo set (ابراق.zip)
- Owner: «حط هاد العطور مكان الموجودة ديال ابراق». `imports/ibraq/manifest.json` now lists the 49 perfumes of the owner's set (3 square photos each: styled scene, box, notes), with `replace: true`.
- In replace mode the importer archives (never deletes) the brand's products not in the manifest, refreshes photos/names/collection of perfumes already in the store (stock and price history kept), and creates missing collections (Diamond, Tobacco, Summer, LTHR, Irth, Signatures, Coffrets). Reruns change nothing.
- 10 units each; DEMO prices on staging only (Diamond 790, Tobacco 690, sets 590, Summer 590, minis 450, LTHR 750, Irth 650, boxes 1290, signatures 1490 MAD). Source pages from the owner's sheet are kept per product.
- Arabic names are transliterations written by us; sizes come from the official product URLs (Diamond 150 ml, Tobacco 100 ml) or the set names; others left empty.
- Home hero trio shows three scene photos (one per collection) as fanned framed shots when scene photos exist.

## ADR-022 — Emerald & gold palette (owner choice)
- Owner found the pastel colours washed out and wanted something luxurious and easy on the eyes; from three deep palettes (emerald, bordeaux, plum) they chose emerald green and gold. White background kept.
- Applied by a `.pal-emerald` wrapper in the storefront layout (back-office untouched): emerald buttons and announcement bar, gold accents, soft sage photo backdrops instead of pastel flowers, no falling petals.
- Brand ribbon: one slow row on a deep emerald band with ivory logos, gold hairlines and gold dots between houses.

## ADR-023 — Sixth brand is Dkhoon Emirates (دخون الإماراتية)
- Owner: «خلي براند دخوني هو دخون الاماراتية مع عطورها الاصلية». Brand renamed by migration 0008 (slug `dukhni` kept so links still work): «دخون الإماراتية» / Dkhoon Emirates, Latin label DKHOON, search synonyms for every spelling.
- Catalogue and logo come from the brand's official store https://dkhoonemirates.com (its logo reads «دخوني DKHONI»). 13 items kept: perfumes, oud and bakhoor. Home fresheners and promo bundles whose photos print Saudi prices were left out; SAR prices were stripped from descriptions. The UK «Dukhni» catalogue (dukhni.com) is archived.
- 10 units each, DEMO prices on staging (perfumes 590, Sense 75 ml 490, oud/bakhoor 450, Oud Moroki 28 g 1290, gift set 890 MAD).
- Fix: gift boxes sold as one item use SKU kind `full` (kind `bundle` means stock comes from listed parts and showed «غير متوفر»).

## ADR-024 — Home hero: cut-out floating perfumes, gold ARZEN; houses list removed from home
- Owner asked (2026-12-21) for the hero perfumes «بدون خلفية وتتحرك» and the big ARZEN word in a colour that reads as luxurious.
- `scripts/make-hero-cutouts.ts` cuts IBRAQ packshots (`imports/ibraq/<slug>-box.webp`, cream studio sweep) to transparent WebP in `public/hero/<product-slug>.webp`: backdrop = per-row blend of edge colours, plus darker copies of it (soft shadow), flood-filled from the border so light parts inside the product stay. Default trio: Blue Diamond Aqua, Balas Rose, Arabian Tobacco (all real IBRAQ product photos).
- `heroBottles` prefers products that have a cut-out; the hero renders them unframed (`.a-trio-cut`) with a slow drift and a breathing ground shadow. Falls back to the framed scene photos when no cut-out exists. Motion off under `prefers-reduced-motion`.
- ARZEN word on the emerald palette: gold outline (#b8955a) with a faint gold sheen fill that moves slowly.
- Owner asked to remove the «الدور» houses list from the home page; brands remain in the ribbon, the nav and /brands. Section numbers renumbered.
- Also removed four stray CSS lines left over from earlier palettes (invalid rule).
- Revision (same day): owner wants the hero perfumes to change, not stay the same three. `heroCutouts` lists every published product with a cut-out (16 clean IBRAQ packshots, interleaved by collection); `HeroRotator` shows three at a time and swaps to the next three every 6 s (rise-and-blur in, lift-and-fade out), pauses on hover, and stops rotating under reduced motion. The gold outline ARZEN was rejected; it is now a solid metallic-gold gradient fill at 42% (option C of four shown to the owner).
- Revision 2 (same day): owner wants bottles only, no carton («بدون كارتون»). IBRAQ's photos all include the box, so the hero now rotates 11 bottle-only studio shots from Assaf, Dkhoon Emirates and Laverne (cut from their white sweep; shots with speckles or reflections left out). The ARZEN word now uses the logo's own letterforms: `public/brand/arzen-wordmark.png` as a CSS mask over a metallic-gold gradient at 50%.

## ADR-025 — POS redone in the storefront's emerald & gold, with a photo shelf
- Owner (2026-12-21): «نقطة البيع اعدها كلها، ما فيها عطور ظاهرة، وشكلها مو حلو، والالوان حط نفس الوان الموقع».
- `pos/search` now also browses: with an empty box it lists every published POS SKU (or one brand via `brand`), with a photo (first bottle image) and branch stock. Barcode/SKU/name search and scanner Enter are unchanged.
- Till layout: emerald header with the ivory wordmark, search bar, brand chips, photo cards (brand, name, size, price, stock, a badge with the quantity already in the cart); cart with thumbnails, customer and extras folded, totals on cream, emerald pay button with a gold edge. Open-shift and receipt screens on an emerald backdrop. Pricing, payments, hold/resume, cash in/out and shift close are untouched.
- Root cause of «ما فيها عطور»: imported stock sits in the online branch; the boutique had none. Staging demo only: `scripts/demo-store-stock.ts` moves 3 units of each SKU to every store branch with a till through a normal audited stock transfer, so web and POS draw on the same ledger. Production stock placement stays the owner's call (receive into the store, or transfer from the back-office).

## ADR-026 — Back-office in emerald & gold, owner's logo everywhere, printable POS receipt
- Owner (2026-12-21): colours must also apply to the back-office; the POS receipt was not nice to print; sent the official ARZEN PARFUMS logo.
- Logo: `imports/arzen-logo-source.jpg` (owner's file) cut to transparent PNGs in `public/brand/` (full logo and ARZEN-only wordmark, dark and white). Used by the storefront header/footer, back-office sidebar, POS header, open-shift card, receipt, and the hero's gold ARZEN mask.
- Back-office (`.admin`): emerald sidebar with the white wordmark and a gold marker on the current page, emerald buttons with a gold edge, emerald active tabs, cream table headers. Layout and screens unchanged.
- POS receipt: rendered from the structured `pos/receipt` data (not the plain-text block): logo, branch, ticket number/date/seller, items with qty × price, discounts, total, payments, change, referral code, thank-you line; bilingual labels. Print CSS targets an 80 mm roll (`@page size: 80mm auto`) and prints only the receipt. The 42-column text (`receiptText`) stays for ESC/POS printers.
- Fixed: the open-shift button was invisible (emerald variables were only defined inside the till).

## ADR-027 — Hero cut-outs by a neural model; ribbon and hero keep moving on phones
- Owner: «العطور المتحركة في مشاكل عند ازالة الخلفية» and «في التلفون مكيتحركوش هما الشريط ديال البراندات».
- Cut-outs are now made with rembg's ISNet model (`scripts/hero-cutouts.py`) instead of the colour flood-fill (removed). 18 bottles from Assaf, Dkhoon Emirates and Laverne, each checked zoomed in; shots that kept a cast shadow or stray line are excluded.
- The phone had reduced motion switched on, which stopped every animation. By the owner's choice the slow brand ribbon, the floating bottles and the hero rotation now run even then; everything else still honours reduced motion. A tap on a phone no longer pauses the ribbon or the rotation (pause only under a mouse hover).

## ADR-028 — Owner review: trust row, free delivery over 800 MAD, real reviews, mobile fixes
- Free delivery over 800 MAD (owner, 2026-12-21): migration 0009 sets `delivery_zones.free_threshold_minor` default 80000 and fills empty zones; still editable per zone in Shipping. The pricing engine already applies it and shows "remaining for free delivery".
- Shown up front from the owner's own settings (`shipping.publicDeliveryInfo`): announcement bar ("توصيل مجاني فوق 800 درهم"), and a trust row under the hero: authenticity guarantee (emerald, first), free delivery threshold, delivery from the cheapest zone price (with days only when the owner sets them), cash on delivery. Nothing hard-coded.
- Reviews: customers rate lines of their delivered/completed orders from their account (`POST reviews`); one per line; saved as `pending`; shown only after the owner publishes them in Catalog → Reviews. The home shows "آراء الزبناء" (first name, "شراء مؤكد", product link, average) only once real published reviews exist; no placeholder reviews.
- Mobile: hero bottles sized in pixels so each bottle shows whole; «اسألنا» becomes a small round chat button in the free corner above the tab bar.
- Still needed from the owner before launch: real prices, descriptions, delivery fees per city and delivery days.

## ADR-029 — Scent twin and pro product page from declared notes only
- Owner roadmap, priorities 1 and 2. Rule kept: no perfume data invented. Notes, performance and season come only from the house's own page, the supplier, or a labelled "رأي ARZEN".
- `imports/official-notes.json`: notes, wear time and performance quotes copied from the official product pages saved in the brand manifests (Assaf 11, Dkhoon 7, Laverne 3 = 21 perfumes), each with its page link. `scripts/import-official-notes.ts` writes them as `source: official`; it never overwrites a profile edited in the back-office. IBRAQ pages in the manifest carry no notes, so IBRAQ stays without notes until the owner adds them.
- `src/lib/scent.ts`: a translation dictionary (note → Arabic/French/olfactive family, ~110 notes with EN/FR/AR/Darija spellings) and the similarity: shared notes weighted by pyramid tier (base 1, heart/key .85, top .6) relative to the smaller pyramid, blended 60/40 with the cosine of family profiles. Results need ≥30% and two shared notes (or ≥50%). The UI says "تشابه فالنوتات", never "copy" or "same smell".
- Scent twin (`/twin`, migration 0010): `scent_references` are global perfumes the owner enters with official notes and a required source URL; `scent_twin_picks` lets the owner pin products first ("اختيار ARZEN"); `scent_twin_searches` logs submitted searches so the back-office lists the global perfumes customers asked for that have no reference yet. Customers without a name pick notes (only notes some published perfume declares).
- Six demo references (Aventus, Sauvage, BR540, Tobacco Vanille, La Vie Est Belle, Libre) exist only in staging as test fixtures with a "مرجع تجريبي" badge, hidden in production; the owner verifies and enters real ones.
- Product page: notes pyramid with family-coloured chips and source link, "الطابع" family bars computed from the declared notes (labelled as computed), performance cards (longevity, sillage, day/night, season) only when set, the house's own quote, a link to the twin, and "عطور نوتاتها قريبة" from the same engine.
- Back-office: catalog tab «التوأم العطري» (references, owner picks, unmatched searches, notes coverage) and a «النوتات والأداء» form on each product (replaces the raw JSON field). Saving product info no longer wipes notes/performance/seasons.

## ADR-030 — Bundles and smart discounts
- Owner roadmap, priority 3. The engine already had `tiered_qty`; what was missing was setting it simply, showing it, and nudging.
- Back-office (Promotions): a «باقة» form — name, % for 2 / 3 / 4+ perfumes, optional brands, dates, web or web+POS → a `tiered_qty` draft the owner activates. Tiers must grow with quantity; each product's minimum margin still caps the discount.
- Engine: tiered offers now emit `progress` (kind `tier`, `remainingQty`, next and current %) instead of a "not eligible" rejection, unless another exclusive offer won.
- Store: `bundleOffers()` lists active web tier offers; a banner on each covered product page links to «الباقات» (/build, now defaulting to full bottles and listed in the nav); /build shows the tiers. Cart «العروض» panel: savings so far, "زيد عطر واحد وخذ 15%", free-delivery bar (from the zones' threshold even before the city is chosen), gift threshold, and «كمّل الباقة» — in-stock perfumes whose declared notes are closest to the cart (`completeTheSet`, nothing shown when no close match).
- Demo only: `scripts/demo-bundle-offer.ts` activates «باقة ARZEN (عرض تجريبي)» 2 → 10%, 3 → 15% on staging; real percentages are the owner's call.

## ADR-031 — Perfume of the day: always discounted, the day as a dial
- Owner: the perfume of the day is always sold below its price. The % is the owner's setting (`config.day_perfume.discount_pct`, back-office Promotions → «عطر اليوم»); empty means normal price. No default is invented; staging sets a 15% demo value that the page labels as a demo.
- Picks are stored per Morocco day (`day_perfumes`, migration 0011): same perfume all day, tomorrow's teaser stays true, no repeat within 14 days, a sold-out automatic pick is replaced, and the owner can choose any future day (today is locked).
- Pricing: `priceCart` adds a stackable `percent` pseudo-promotion (id −2, "عطر اليوم −X%") on today's SKUs only, web and optionally POS; flash lines are excluded and margin floors still cap it. The page price uses the same rounding as the engine. If a bundle tier also applies, the day % is taken on the already-discounted line.
- Design: emerald card with the bottle inside a gold watch dial whose ring empties until midnight (server clock, 24 hour ticks, moving spark, time left), a gold "−X% غير اليوم" seal, the declared notes, saving line, gold CTA "خوذو بـ…", and a three-day strip: yesterday (grey, "رجع لثمنو"), today, tomorrow's secret (black silhouette + house + one declared note). Live ARZEN FLASH keeps its own layout on /flash.

## ADR-032 — Hero v2 from the owner's brief
- Headline «تغيب… ويبقى أثرك.» (owner's pick), kicker «✦ مختارات من أرقى دور العطور الخليجية», subtitle «عطور خليجية أصلية، لكل شخصية حكاية ولكل حضور بصمة.», filled emerald CTA «اكتشف المجموعة» + gold-outline «اكتشف عطرك في 60 ثانية», one-line trust (delivery all Morocco · free over 800 · authenticity with live count · COD). The four trust cards were removed to cut competing elements.
- Owner palette: ivory #FAF8F3, emerald #073D30, champagne #C4A46A, silk #E9DFCF, charcoal #222522; ARZEN wordmark watermark at 6.5%; headline font IBM Plex Sans Arabic (next/font) with one gold word that shimmers.
- Scenes every 7 s with arrows, dots with progress, pause button, hover pauses: prestige («تغيب… ويبقى أثرك.»), oud & amber («هيبة تسبق حضورك.»), rose & vanilla («نعومة تأسر الحواس.»), freshness («انتعاش بلا حدود.»), musk («نقاء يشبهك.»). `heroScenes()` puts a bottle in a themed scene only when its declared official notes lean that way (family profile ≥ 0.35); a theme with fewer than 3 bottles is skipped (musk today), and bottles without notes stay in prestige. Each scene tints the glow behind the bottles.
- Bottles: centre one 15% taller, slow float, soft reflection, a light sweep masked to the bottle shape, mouse parallax, incense threads and slow gold dust. Hover/focus card shows only real data: house, name, first declared notes, current price, «اكتشف العطر».
- «اكتشف سحر …» cycles العود الملكي / المسك الأبيض / العنبر الدافئ / الورد الناعم / الفانيلا الساحرة / الزعفران الفاخر — all notes our perfumes declare ("الورد الطائفي" became "الورد الناعم": no perfume declares Taif rose).
- Phone: kicker → headline → bottles → subtitle → buttons → trust, so the bottles and the headline both sit in the first screen. Motion stays on under reduced-motion (owner's choice, ADR-027) and the pause button stops it.

## ADR-033 — Owner colour system "Emerald Royal + Mocha Luxury" (2026-12-21)
**Context.** The owner gave a final colour table for the whole site (17 codes) with proportions 60% ivory/warm white, 20% beige/sand, 15% emerald, 4% champagne gold, 1% burgundy, and asked that gold stay on thin lines, icons, stars and small ornaments, never small text on white.
**Decision.** One last CSS layer in `globals.css` defines `--c-*` variables with the owner's exact codes and maps every storefront role to them: page #FAF8F4, header #FFFDF9, announcement bar #082F27, nav #222522, hero gradient #FAF8F4→#EDE4D6, headings #0B352B, secondary text #68645E, cards #FFFFFF, perfume image backgrounds #F3EFE8, prices #103E32, buy buttons #104536 with hover #062A21, discount badges and the «عطر اليوم» nav link #8A3040, stars/ornaments #C3A16A, borders #E8E2D9, cart/checkout ivory with white panels, footer #061F19 (logo turned ivory there). Older hard-coded emeralds and golds were replaced with the nearest owner code. Small labels that were gold (eyebrows, hero card labels, POS brand line, the rotating word) are now emerald, with a thin gold line as the ornament. The back office sidebar and POS top bar use #082F27→#061F19; their accents use the same codes. Theme defaults in `core/config.ts` now match (background, surface, text, accent, border, danger), so a fresh install starts in this palette; a theme the owner publishes from the site editor still wins for its own tokens.
**Consequences.** Colour changes now happen in one place (`--c-*`). Earlier palette layers stay in the file but are overridden; a later clean-up can remove them.

## ADR-034 — Hero: ARZEN wordmark as the bottles' plinth (2026-12-21)
**Context.** The owner asked for the background ARZEN to be clearly visible, then for the bottles and the word to read as one composition.
**Decision.** The wordmark moved from a full-width watermark into the bottle stage. Word and bottles share one box (112% of the stage on desktop, 100% on phone, sized with container units). The bottles stand on the word's cap line, centred on R, Z and E (positions measured from the wordmark file), and A and N frame them. Thin champagne lines mark the cap line and the baseline. Word opacity 42%, champagne gradient. Bottle float reduced to 5 px so they stay on the line; reflections removed because they would cover the letters.
**Consequences.** The word is always fully legible under the bottles at every scene; the composition moves as one piece with the parallax.

## ADR-035 — Hero "Golden night" with spotlights (2026-12-21)
**Context.** The owner rejected the wordmark plinth and asked for a fantastical, luxurious idea. Three concepts were built in the real page (Moroccan arch, gold orbit, golden night) and shown side by side; the owner picked golden night, then asked that the light look like spotlights above the perfumes.
**Decision.** The hero section becomes an emerald night (#0E3F31 → #051A15) while the rest of the site keeps the ivory palette. A giant ARZEN in the logo's own letters (wordmark mask) carries a slow light sweep. Each bottle has its own spotlight: a small dark lamp with a gold rim and a glowing lens at the top, a soft warm cone that widens down to the bottle, and a pool of light at its foot on a mirror floor with faint reflections. Copy switches to ivory, the primary button to champagne with dark text, the secondary to an ivory outline. The spotlight is part of each bottle element, so it always lines up with the bottle in every scene. The arch and orbit concepts were removed from the code.
**Consequences.** Light text sits on a dark ground with good contrast; gold stays for ornaments and the large headline word.

## ADR-036 — Hero 3D carousel and the onyx palette (2026-12-21)
**Context.** The owner turned down the golden-night hero and green as a colour. Three new concepts were shown, each with its own non-green palette (3D carousel in onyx, gold silk in mocha, magazine cover in bordeaux). The owner picked the carousel in onyx and asked to develop it.
**Decision.** The home hero is a 3D carousel of every cut-out bottle (up to 8). One angle drives it each frame: bottles always face the visitor; depth sets their light, blur and stacking; the front bottle grows slightly, stands in a pool of gold light on a double gold ring, and is named below with its house and price. Visitors can drag or swipe to turn it, step with the arrows, or click a side bottle to bring it forward; it pauses under the mouse. The large ARZEN wordmark sits behind with a slow light sweep. The site colours move from emerald to onyx: every emerald code in the stylesheet was mapped to onyx (#1B1815 headings, prices and buttons, #000 hover, #141210 announcement bar, #0F0D0B footer), keeping ivory backgrounds, champagne gold for ornaments and burgundy for offers. Admin sidebar and POS follow the same codes. The golden night, arch, orbit, silk and magazine concepts were removed from the code.
**Consequences.** ADR-033's emerald codes are superseded by onyx; the `--c-*` variables still hold the palette in one place.

## ADR-037 — «اختار مزاجك» as floating notes (2026-12-21)
**Context.** The owner asked to upgrade the mood section. Three concepts with real bottles were shown (noir vitrine, opening panels, floating notes); the owner picked floating notes.
**Decision.** Each mood card (seduction, prestige, fresh) shows real cut-out bottles chosen from the hero scenes, which are grouped by the perfumes' declared notes (rose and musk → seduction, oud and prestige → prestige, fresh → fresh). One bottle at a time stands on a slowly turning gold ring and gives way to the next every 4 seconds, staggered between cards. The mood's notes float around it as drawn ingredients (rose, fruit, vanilla, oud wood, leather, amber, citrus, sea and shell, white musk) in round ivory medallions with gold outlines, hand-made SVG in `NoteArt.tsx`, no stock images. The card stays ivory with the onyx title and turns gold-edged on hover. The noir and panels concepts were removed.

## ADR-038 — «التقسيمات»: vial shelf on the home page and decants for every perfume (2026-12-21)
**Context.** The owner clarified that the old «صندوق الاكتشاف» section is about decants (التقسيمات), and that every perfume will have them. Three pictures were shown (open gift box, vial shelf, three steps); the owner picked the vial shelf.
**Decision.** The home section is titled «التقسيمات» and shows six SVG glass vials (gold caps, tinted juice) on an onyx shelf with a gold edge, each tagged with a real perfume's name. The other concepts and the `?disc=` switch were removed. On phones five vials show.
In the system, the owner enters decant sizes once (admin, Catalogue → التقسيمات, or per perfume). For each perfume with an active full bottle, the system creates one decant SKU per size, linked to that bottle (`parent_sku_id`). It starts as draft with no price, so it is hidden on the site and in POS. The owner's first price turns it active. Removing the price hides it again. Sizes and prices are never invented by the system, and decant stock comes only from lab production (open bottle → decant recipe).
**Consequences.** The product page size picker, cart and POS already handle `kind='decant'` SKUs, so priced decants appear there with no extra code. The admin screen shows the price per ml next to the bottle's price per ml to help the owner set prices.

## ADR-039 — One consistent, smooth site (2026-12-21)
**Context.** The owner asked to review every section so they feel like one site and browse smoothly. A review of the home page and 10 inner pages on desktop and phone found: a white band between the hero and the brand ribbon; uneven gaps between sections; page titles in five different sizes and styles; footers floating mid-screen on short pages; browser-blue sliders and checkboxes; lavender and pink behind the brand logos; product cards whose add buttons wrapped to two lines and sat at different heights on phones; builder picks with a small photo floating in an empty card; and a decants page still titled «صمّم صندوق اكتشافك» saying "not available".
**Decision.** A single consistency layer at the end of globals.css: the brand ribbon sits directly under the hero and sections share one spacing rhythm (64px desktop, 40–46px phone); every inner page title uses the home section style (large display title over an ink rule); the footer stays at the bottom of the screen; native controls use the onyx colour; brand logos sit on the ivory photo colour; product cards have equal heights, a two-line name limit and the add button pinned to the bottom on one line; builder picks have a square photo like the shop cards; anchor scrolling glides and focus rings are gold. The /discovery page becomes «التقسيمات», matching the home section: it lists only real, priced, active decants per perfume with a size picker and add to cart. With none priced yet it says so and links to all perfumes.
**Consequences.** No new colours or fonts; all values come from the `--c-*` palette.

## ADR-040 — Decant sizes 5/10/15/20/30 ml for every perfume, all shown on «التقسيمات» (2026-12-22)
**Context.** The owner set the decant sizes (5, 10, 15, 20 and 30 ml) and asked that the decants page show every perfume with these sizes. No prices were given.
**Decision.** The sizes live in config (`decants.sizes_ml`) and prefill the admin form. `scripts/decant-sizes.ts` creates, for every perfume with an active full bottle, one decant SKU per size linked to that bottle, as draft with no price (re-runnable; the demo runs it on deploy). /discovery lists every published perfume with all five sizes and a brand filter. A size without a price shows «الثمن غادي يتحدد قريبا» and a disabled «قريبا» button. A size the owner prices in admin becomes active and orderable there, on the product page, in the cart and in POS. No price is ever invented.
**Consequences.** Fixed an infinite loop in SKU code generation for long bottle codes (the suffix was cut by the 41-char limit). Decant stock still comes only from lab production.

## ADR-041 — «عطر اليوم» as a day calendar sheet; brands strip as white logo cards (2026-12-22)
**Context.** The owner found the dark dial of «عطر اليوم» and the black brands band out of step with the ivory site. Three ideas were shown for each; the owner picked the day calendar sheet and the white logo cards.
**Decision.** «عطر اليوم» is a tear-off calendar page on two offset sheets: a big date number with month and weekday, the day's perfume photo, brand, name, notes, price (with the owner's discount when set, never invented), add to cart, and a gold line counting down to midnight along the dashed tear line. Yesterday (back to its price) and tomorrow's hint sit under the sheet. A live ARZEN FLASH still takes the same spot. The brands strip shows each official logo in a white rounded card gliding inside the page width, with a gold border on hover. The other concepts, the `?day=` and `?marq=` switches and the old dial component were removed.
**Consequences.** Every home section now uses the same ivory, ink and gold language.

## ADR-042 — «عطر اليوم» luxury finish and a clear one-day offer (2026-12-22)
**Context.** The owner asked for the calendar sheet to feel more luxurious and to make it obvious at a glance that a perfume is cheaper for a limited time, a chance that won't come back.
**Decision.** When the owner has set a day discount: a black ribbon with a gold shine across the sheet («عرض ديال نهار واحد · كيسالي مع نص الليل · الثمن كيرجع عادي غدا»); a gold-foil seal with the percentage on the photo; an offer box showing the usual price struck through, today's price large, and the amount saved; big black-and-gold countdown tiles (hours, minutes, seconds, server clock) until midnight. The sheet gets a gold-foil edge, an inner gold line and a gold-stamped date. All numbers are the system's real price, the owner's discount and the real midnight change; with no discount, the sheet shows the normal price and the simple countdown line, never an invented offer. The copy says the price returns to normal tomorrow rather than "never again", because a perfume can come back as perfume of the day later.
**Consequences.** Motion respects reduced-motion settings.

## ADR-043 — «اختيارات الأتولييه» as gold frames (2026-12-22)
**Context.** The owner found the atelier picks row out of step with the site: white cards on ivory, outlined numbers cut behind the photos, a heavy black button on every card, a grey scrollbar and cards cut at the screen edges. Three looks were shown (gallery, slider, gold frames); the owner picked gold frames.
**Decision.** Eight perfumes in a 4 × 2 grid inside the page width (2 columns on phones). Each sits in a cream frame with a thin gold inner line, like the «عطر اليوم» sheet, with a rounded photo, a small rank label on the photo, house, name, real price and a light round add-to-cart button. Only perfumes with a real photo are shown; real best-seller order once there are sales, otherwise houses alternate. The old scrolling row and the other concepts were removed.

**Update (same day).** The owner renamed the section «اختياراتنا الأكثر مبيعا». It follows real sales (sum of non-cancelled order lines); while no perfume has sold yet, a small line under the title says the shelf is the atelier's selection until sales begin, so the title never claims sales that did not happen.

## ADR-044 — Loyalty club band first on the home page (2026-12-22)
**Context.** The owner asked for the loyalty programme to come first and catch every visitor's eye. It was a thin grey line at the bottom of the page.
**Decision.** A «نادي ARZEN» band right after the hero carousel: an onyx panel with a gold hairline and a slow gold sweep, a floating gold membership card, the headline «كل عطر كتشريه كيرجع ليك», three steps (points with every order, stamp card, refer a friend) and a gold «دخل للنادي» button to the account page. Each step shows the real figure from the loyalty and referral settings (points per dirham, point value, stamps required, referrer reward) once the owner sets it; until then the step explains how it works without a number and a gold pill says «المكافآت كتتعلن قريبا». The old bottom strip is removed from the built-in home page (CMS pages keep it). Motion stops under reduced-motion.

## ADR-044 (revised) — «كيفاش تربح هديتك» right after the hero (2026-12-22)
After four rounds the owner asked for something a visitor understands at once. The band is three big steps with icons: «سجّل برقمك» → «طلب عطورك» (each order = a stamp + points per dirham) → «خوذ هديتك» (the rewards as short chips), a referral line and one «بدا دابا» button. Every figure comes from the rewards settings; a reward with no value is not shown, and with none set the gift step says «الهدية كتتعلن قريبا».

## ADR-045 — The owner's four rewards, editable in the admin and applied at checkout (2026-12-22)
**Rules (owner).** 5 stamps = a free 10 ml decant; 1 point per dirham, 1000 points = 50 MAD; 10% off the 2nd order; referral: 50 MAD for the customer, 50 MAD off the friend's first order.
**Admin.** Loyalty → «المكافآت» tab: plain fields (stamps, gift size, points per dirham, points ↔ dirhams, Nth order and %, referral amounts). Saving publishes a new settings version (rollback in «القواعد»); an empty field turns that reward off. The home band, cart and orders read the same settings.
**Checkout (web, new).** 10% on the Nth order is a loyalty setting applied by the pricing engine. Signed-in customers can use points in whole steps (1000 = 50 MAD) with a live total, and pick the free decant when their card is full (only decants in stock at the online branch; otherwise the gift stays theirs). Points and the gift are spent only by the signed-in owner of the order's phone number.
**Combination (default, changeable).** The Nth-order discount competes with the other exclusive offers (the best one for the customer applies); points and the stamp gift stack on top of any offer. The referral reward is credited after the friend's order passes the return window.

## ADR-046 — Home hero: the owner's reference layout with a spray-mist ARZEN logo (2026-12-22)
**Context.** The owner rejected the perfume carousel in the hero, the logo backdrops, three centred concepts and a dark "Onyx" scene. They sent a screenshot of an earlier hero (white, big «عطرك بصمتك.», changing scent word, one button and a link) and asked for the same without perfumes, with a logo that moves in a way that says "perfume". Three options were shown (spray mist, rising vapour, liquid gold); the owner picked **spray mist**.
**Decision.** `HeroLux` is the home hero: black and gold on white (green stays retired), headline «عطرك بصمتك.», the line «فيه ريحة …» cycling through notes, «اكتشف المجموعة», «لقى عطرك ف60 ثانية» and the twin link. On its own half, a canvas sprays fine gold mist from the side; the particles settle on the logo's pixels, condense into a gold logo, hold, evaporate and spray again (11 s loop). The logo never sits behind the text and is never cut. The canvas pauses off-screen; with reduced motion it shows the finished gold logo. The perfume carousel (`HeroStage`) and the bottle fallback are no longer used on the built-in home; CMS pages are unchanged.
**Consequences.** No product photos are needed for the hero. The `?hero=` preview parameter is gone.

## ADR-047 — Home hero background: the owner's five palace pictures, crossfading (2026-12-22)
**Context.** After the spray-mist hero (ADR-046) the owner wanted a picture behind it tied to perfume and to Morocco, covering even the top bar. Stock photos were refused; a 3D riad render was tried and then replaced when the owner made five pictures themselves (a cream palace gallery with our IBRAQ bottles on marble) and asked for them to change one after another while keeping the ARZEN logo.
**Decision.** The home hero shows the five pictures (`public/brand/hero-s1..5.jpg`) still, changing every 6.5 s with a plain 1.6 s fade (the owner asked that the picture itself not move), loading each picture one step ahead. The pictures show at full strength with no wash; the announce bar, header and menu are fully see-through over them, with dark text. The bottles keep the left side; the logo, headline and buttons sit on the empty wall on the right. Over the picture the mist logo is larger and a deeper bronze-gold with a soft shadow; the spray lasts about 2 s and the logo then stays fully formed for most of its 14 s cycle. On phones the picture band sits on top, cropped from the left so whole bottles show, with the logo and copy below. One label in the owner's picture read "BLAE DIAMOND"; it was repainted to "BLUE DIAMOND". With reduced motion the first picture stays still. `?bg=none` shows the plain ivory hero. The 3D riad render is removed.
**Consequences.** Changing the pictures means replacing the five files (same size, bottles on the left).

## ADR-048 — Back-office: «الرواق» with illustrated, animated section icons (2026-12-22)
**Context.** The owner chose the gallery direction (top menu, no side menu) over the glass one, then asked to remove the photo, use beautiful icons and add movement. Earlier the 3D objects and the thin line icons were rejected.
**Decision.** Every back-office page uses the frosted top bar (`TopNav`): six group menus with summed live badges and an account menu; the side menu is removed. The home shows today's greeting and net sales (against the shop's own 29-day daily average) beside up to eight sections the person may open, each a large illustrated duotone icon (`LuxIcons.tsx`: gold gradient body, onyx details) in a cream medallion. Each icon has one slow idle motion (wheels turn, bell swings, lid lifts, mist rises, bars breathe…), quicker on hover; tiles enter in a stagger, a gold ring turns round tiles that need a person, counters come from `GET admin/pulse` (orders awaiting confirmation, ready to ship, open tickets, low-stock SKUs; real rows, test fixtures excluded, permission-filtered, polled every 30 s) and a tile rings once when its counter goes up. `prefers-reduced-motion` turns the motion off. Below: the ledger with period chips, today's priorities and ARZEN AI.
**Consequences.** The other back-office pages get the same white-card style once the owner approves the home.

## ADR-049 — Two-step sign-in off by default (owner's decision, 2026-12-22)
**Context.** R31.01 asks for MFA for the owner, finance and admin. The owner asked to remove the QR code step at back-office sign-in.
**Decision.** The default security policy requires two-step sign-in for no role, so staff sign in with email and password. TOTP stays fully built: adding roles under Staff › Security policy turns it back on (tested). Password hashing, lockout after failed attempts, per-email rate limits, session rotation, CSRF and RBAC are unchanged.
**Consequences.** A stolen owner password is enough to enter the back office. This deviates from R31.01 at the owner's request; turning it back on for the owner before real customers and money is recommended.

## ADR-050 — Back-office catalogue: one row per perfume, every control behind icons in the row (2026-12-22)
**Context.** The owner asked for the catalogue to show each perfume with its small picture, to be easier, and to control everything about a perfume from there with icons.
**Decision.** The catalogue opens on «العطور»: a live search (name, house, code), status filters (all, shown, hidden, no price, low stock) with counts, and house chips. Each perfume is one row: its first picture, name and house, each size with its price (click to change in place) and its sellable stock, and a shown/hidden switch. Under it, labelled icons open panes inside the row: details, pictures (upload), prices (with history), stock (receive goods; corrections and counts stay in Inventory with their reasons), decants (sizes and prices), scent notes, offers (Flash draft and «عطر النهار»), delete (archives after a confirmation; past orders keep their data). Every pane calls the existing routes, so permissions, publish rules and the audit log are unchanged. The old SKU table stays as «جدول SKU».
**Consequences.** `?p=<id>&pane=<name>` links open a perfume's pane directly (used by the decants table).

## ADR-051 — «المتجر الإلكتروني» in the back office (2026-12-22)
**Context.** The owner asked to add the online store to the admin panel.
**Decision.** A new top-bar group «المتجر» holds «المتجر الإلكتروني» (`/admin/store`, permission cms.edit) and the existing site editor; the home gets an animated store tile. The page opens the live store, links to everything that feeds it (catalogue, offers, loyalty, colours and fonts, pages, store info), and arranges the store's home page: each section (hero, loyalty, houses strip, perfume of the day, moods, best sellers, decants, new arrivals, reviews) shows its icon, a show/hide switch, up/down and a link to where its content is edited. The announcement bar can be hidden or given an Arabic and French text (empty = the automatic text). Saving writes a `storefront_home` config draft; «معاينة» shows the draft only to a signed-in editor (`?draft=1` plus a 15-minute cookie for the header); «نشر» publishes it (cms.publish, audited, rollback through config versions). Section contents stay driven by live data.
The same draft also carries the hero (its changing pictures: order, add from the media library or upload, remove; only the bundled palace slides or public library images are accepted; empty = the five palace pictures) and its words in Arabic and French (small line, two-line title, button, link), and the three moods' names and lines. Empty text keeps the default wording.
**Consequences.** New home sections must be added to `HOME_SECTIONS`; saved layouts get them appended, shown.

## ADR-052 — «أولويات اليوم» rebuilt (2026-12-22)
**Context.** The owner asked to develop the daily priorities on the home.
**Decision.** `ai.briefing` returns up to eight tasks from live rows only (test fixtures excluded, each permission-filtered): orders to confirm (with the oldest wait), late orders, orders to ship, open customer messages, selling perfumes out of stock, stock running out within a week, published perfumes without a price, decants hidden for lack of a price, reviews waiting, unsettled COD, unsent messages, failing integrations, slow movers, no Flash today. Each has a level (now / today / this week), a count, the reason and the page that does it; they are sorted by level, then priority, then count. The card shows each with its animated illustrated icon, a level chip, the count and an action button; «لغدا» sets a task aside on this device until the next Moroccan day; when nothing is left it shows a drawn check. The same data still feeds ARZEN AI.

## ADR-053 — نقطة البيع «الرواق»: كل ما يحتاجه المحل، ومربوطة بحساب الزبون فالموقع
**السياق.** المالك طلب: «الحين طور نقطة البيع»، «خلي فيها اي شيئ نقدر نحتاجه في المحل»، «تكون مشبوكة مع الموقع نفس الزباين وكبوناتهم».
**القرار.**
- الشاشة: رف العطور بالصور (فلتر الكل/قنينات/ديكونت + الماركات بالشعار)، بحث وسكان باركود (Enter على باركود مطابق يزيد مباشرة)، سلة بـ +/−، أدوات بأيقونات (كوبون/كود، خصم بنسب 5/10/15/20 أو مبلغ، تعليق، إلغاء)، دفع بأزرار كبيرة: كاش (أزرار سريعة «بالضبط» و50/100/200 والباقي ظاهر)، بطاقة (رقم عملية TPE)، تحويل، مجزأ. اختصارات: F2 بحث، F8 تعليق، F9 دفع، Esc.
- الربط مع الموقع (`lookupCustomer` → `wallet`): نفس الحساب بالهاتف أو QR بطاقة العضوية؛ النقاط وقيمتها بالدرهم (استعمال بلمسة)، الرصيد وكل قسيمة (مصدرها وتاريخ انتهائها)، هدية الطلب السادس بأسماء العطور، الكوبونات الصالحة فالمحل فقط (نشطة، قناة pos، تحت حد الزبون والحد العام)، كود الإحالة، آخر الطلبات (المحل/الموقع)، وسلة الموقع المفتوحة مع الكوبون ديالها تتحمّل للصندوق بلمسة. الثمن كيبقى من محرك التسعير نفسه.
- الإرجاع والتبديل فالكونتوار (`GET pos/order`، `POST pos/return`): نفس خدمة الإرجاع ديال الإدارة مربوطة بالوردية؛ المسدود يرجع للبيع، المحلول للحجر، الخاسر للإتلاف، الديكونت ما كيرجعش للبيع؛ الاسترداد كاش (يخرج من الدرج)، بطاقة، أو رصيد للزبون (كيبان فحسابو فالموقع). التبديل = إرجاع ثم بيع.
- تقرير اليوم: المبيعات، حسب طريقة الدفع، الخصومات، الدخول/الخروج، المرتجعات النقدية، الأكثر مبيعًا؛ يتطبع على طابعة التيكي؛ الإغلاق بالعدّ الأعمى كما كان.
- إصلاح: مسار `admin/orders/return` كان كيبعث `bank`/`credit` وقاعدة البيانات كتقبل `bank_transfer`/`store_credit` فقط، يعني الإرجاع للبنك أو كرصيد من الإدارة كان كيطيح؛ دابا كيتحوّل للأسماء الصحيحة.
**الأجهزة.** الطباعة من المتصفح (أي طابعة تيكي 80mm بالدرايفر ديالها)؛ قارئ الباركود USB/بلوتوث كيخدم كلوحة مفاتيح؛ جهاز TPE منفصل (كنسجلو رقم العملية فقط، ما كاينش ربط مباشر مع البنك)؛ درج النقود كيتحل من الطابعة إلا كانت كتدعم ذلك. بلا انترنت: السلة كتحفظ فالجهاز والبيع ما كيتأكدش حتى يرجع الاتصال (R10.06).
**التحقق.** `tests/pos-counter.test.ts` (3: الحساب المربوط والكوبونات وسلة الموقع، إرجاع كرصيد مع رجوع المخزون، إرجاع كاش فالتقرير ورفض إرجاع ثاني)، e2e الكاشير: بيع كاش بالباقي + طباعة + إرجاع نفس الفاتورة. vitest 148/148.

## ADR-054 — الهيرو أهدأ: بلا طيف القنينات ملي كتبدل الصورة
**السياق.** المالك: «لازم نعيد النظر هنا» على صورة الهيرو. كان كيبان طيف القنينات الكبار ديال الصورة القديمة من ورا القنينات الجداد (تلاشي متقاطع 1.6 ثانية)، والنص مزحوم.
**القرار.** الصورة الجديدة كتنكشف فوق القديمة بمسحة ناعمة (قناع متدرج 1.8 ثانية) والقديمة كتبقى كاملة تحتها، فما كتبانش جوج صور نص شفافة. حيدنا الظل ديال اللوغو الذهبي (كان كيدير خط رقيق تحت حروف PARFUMS)، زدنا المسافات بين اللوغو والجملة الصغيرة والعنوان والأزرار، وحيدنا رابط «التوأم» من الهيرو (موجود فالقائمة). reduced-motion: بلا مسحة.

## ADR-055 — أفكار جديدة لشريط الماركات (معاينة فقط)
**السياق.** المالك: «اريد افكار ثانية لشريط البراندات». الأفكار السابقة (foil, ink, tiles, cards) تعرضات.
**القرار.** أربع أفكار جديدة كتعتمد على اللوغوهات (ما خلطناش تصاور المنتجات حيت ماشي كل دار عندها صورة قنينة بخلفية شفافة)، كتبان غير بـ `?brands=arches|seals|index|spotlight`؛ الصفحة العادية باقية بالشريط الحالي حتى يختار المالك:
- arches: كل دار فقوس مغربي مع نجمة زليج خفيفة، السمية وعدد العطور تحت.
- seals: أختام ذهبية مدورة، حلقة نص كتدور بشوية (MAISON · عدد العطور).
- index: فهرس أنيق: رقم، لوغو، سمية، عدد، وخط ذهبي كيترسم ملي تمرّ.
- spotlight: دار وحدة كبيرة تحت قوس ذهبي كتبدل كل 4 ثواني، والباقي أزرار باللوغو.

## ADR-056 — الكاتالوج = العطور لي عند المالك فعلاً (2026-12-22)
- المالك بعث صور العطور لي عندو: إبراق (13)، دخون (9)، ريف (6)، وزوج ديور جداد: أوسما (9) والعز للعود (3). عساف ولافيرن وقصة **يبقاو** كيف ما كانو (جواب المالك: «يبقاو»).
- `imports/<brand>/manifest.json` بـ `replace:true`: العطور القديمة ديال هاد الديور كتولي **مؤرشفة** (ما كتتمسحش)، والجداد كيدخلو مسودات بلا ثمن وبلا مخزون.
- ما تخترع حتى ثمن ولا مخزون: `qty: 0` وما كيتسجل حتى رصيد افتتاحي. الثمن كيبقى غير للعطور لي كان عندها ثمن تجريبي فالستيجينغ (9 ديال إبراق + كوتور ديال دخون)؛ فالإنتاج كلشي بلا ثمن حتى يدخلو المالك.
- العطر بلا ثمن ما كيبانش فالمتجر (قاعدة النشر)، كيبان فالكاتالوج تحت «بلا ثمن» باش يعمرو المالك من الثمن المباشر.
- migration 0012 كتزيد الديور `osma` و`alizz` (اللوغو كيتزاد من لوحة التحكم ملي يعطيه المالك).
- الصور: PNG ديال المالك → WebP 1000px؛ الصورة 1 قنينة بيضا، 2 صورة فخمة، 3 النوتات/التفاصيل.

## ADR-057 — رجوع للكاتالوج لي كان (2026-12-22)
- بعد ما شاف التبديل، المالك قال «رجعها كيف كان». الكاتالوج رجع للحالة لي كان عليها قبل ADR-056: إبراق 49، دخون 13، ريف (عطور الاختبار)، بنفس الصور والأثمنة التجريبية.
- العطور والصور لي بعث المالك ما تمسحاتش: محطوطين فـ `imports-parked/owner-stock-2026-12-22/` (برا `imports/` باش حتى ديبلوي ما يقراهم). فالقاعدة المحلية مؤرشفين.
- الديور `osma` و`alizz` كيبقاو فالقاعدة ولكن **مخبيين** (`published=false`).
- تصليح `qty: 0` فسكريبت الاستيراد بقى: ما كيتسجل حتى رصيد افتتاحي إلا ما عطاه المالك.

## ADR-058 — ترتيب المتجر بعد المراجعة (2026-12-23)
- الجمل الداخلية ما بقاتش كتبان للزبون (ملاحظة «المالك كيحددها من لوحة التحكم»، «عرض تجريبي»، «سعر ووصف تجريبيان»). فالستيجينغ كاين شريط صغير واحد «نسخة تجريبية» فوق (`showTestFixtures()`)، وفالإنتاج ما كيبانش.
- التقسيمات: البطاقات غير للعطور لي عندها تقسيمة بثمن؛ الباقي لائحة قصيرة «كيتزادو قريبا» (التليفون من ~21700px لـ ~5900px).
- القائمة: 12 رابط ولاو 7، العلامات و«اكتشف ذوقك» فقوائم صغيرة. أسماء الماركات كتجي من القاعدة باش تكون نفسها فكل بلاصة.
- البطائق: الاسم العربي هو الأول والاسم اللاتيني تحتو.
- صفحة العطر: ما بقاش الاسم كيتعاود، والمشاركة تحت زر الشراء؛ «عطور قريبة» كتبان غير إلا كانو 2 ولا كثر.
- الفوتر: المتجر، خدمة الزبناء (التتبع، الحساب، واتساب/تيليفون/إيميل غير إلا تعمرو فالإعدادات، صفحات السياسات المنشورة)، والثقة (الدفع عند الاستلام والتوصيل من إعدادات المناطق). ما تزاد حتى معلومة ما مدخلاش.
- الهدايا، MATCH، المجلة: عنوان ومقدمة بحال باقي الصفحات؛ المناسبات مترجمين؛ المجلة الخاوية كتعطي روابط بلاصة «لا توجد مقالات»، ورابطها كيتخبى من الفوتر حتى تتنشر مقالة.

## ADR-059 — الإنجليزية لغة ثالثة فالمتجر (2026-12-23)
- `Lang = 'ar' | 'fr' | 'en'`. زر اللغة فالهيدر ولا ثلاثي: عربي · FR · EN (كوكي `arzen_lang`، وروابط `?lang=` كتبدل اللغة وكتحيد البارامتر).
- النصوص: كل جملة فرنسية فالمتجر (338) ولات عندها الإنجليزية حداها فنفس البلاصة. المصطلحات المشتركة (العائلات، النوتات، المواسم، الأحجام، المجموعات) كتترجم من `src/lib/en.ts`.
- الهيرو فـ LTR: النص كيمشي لليمين باش ما يغطيش القنينات (كيصلح حتى الفرنسية). الأسهم كتقلب فـ LTR.
- البيانات لي كيكتبها المالك بلغتين فقط (نصوص الهيرو، أسماء العروض بالعربية) فالإنجليزية كتاخد النص الافتراضي الإنجليزي ولا عنوان عام («Bundle offer»).
- المساعد كيجاوب بالإنجليزية إلا كان الزبون بالإنجليزية. migration 0013 كتقبل `en` فـ `customers.lang`.
- لوحة التحكم ونقطة البيع بقاو بالعربية (للخدامة).

## ADR-061 — «عطر اليوم» يبقى كما كان
The owner turned down the four concepts (ADR-060) and the simple version. Both previews and the `?day=` switch were removed; the live section is the original DayPerfume, unchanged.

## ADR-062 — Store review: errors fixed, phone layout calmer
Owner: «فيه اخطاء صلحها ومو منظم نظمه». Fixed: page titles follow the visitor's language (no «ar · fr» mix, no doubled «| ARZEN»); import placeholder descriptions are hidden from visitors; a house quote shows only in its own script; the add-to-cart label no longer breaks on phones; the chat bubble waits for the cookie choice; the 404 page speaks the visitor's language and offers search. Organized: the phone header hides on scroll down and returns on scroll up; the shop shows title, count, sort chips, then filters; the three moods are short rows on phones; the set builder filters by house; the empty cart offers three next steps. «عطر اليوم» and the brands strip are untouched.

## ADR-063 — SEO: one address per language
Language used to live only in a cookie, so Google saw Arabic everywhere and the old `?lang=` hreflang links redirected to the same page. Now Arabic is at the root, French under `/fr`, English under `/en` (the proxy rewrites to the same pages and passes the language; old `?lang=` links redirect 308). Store links keep the visitor inside their language (`LLink`), the language switch moves to the matching address. Every page has its own title and description per language, canonical + hreflang (ar/fr/en/x-default); the sitemap lists the three addresses with alternates; robots blocks cart/account/order in all three. Product pages: title without the brand repeated, a description built only from real catalogue values when none is written (placeholders are never used), Product + Offer + BreadcrumbList JSON-LD with images, Open Graph/Twitter cards with the product photo. Home: OnlineStore + WebSite (search box) JSON-LD with no invented contact data. Staging stays `noindex`.

## ADR-064 — Being found by ChatGPT and other AI assistants
Owner: «اريد اي واحد يبحت في شات جيبيتي على عطور خليجية او بالاخص عطور ابراق اطلع انا الاول». No one can guarantee first place; we make the shop easy for AI search to read and cite. robots.txt welcomes the AI search crawlers (OAI-SearchBot, ChatGPT-User, GPTBot, PerplexityBot, Claude bots, Google-Extended, Bingbot, Applebot) on the public catalogue (staging stays closed). `/llms.txt` summarises the shop, every house with count and price range, and every perfume with link and price, from live data. Brand pages get a factual intro (count, price range, collections) when none is written and a visible Q&A (price, where to buy, decants, delivery/payment, most requested) with FAQPage + CollectionPage + BreadcrumbList JSON-LD. Every answer comes from the catalogue or delivery settings; a question is dropped when its fact is missing (no «most requested» without real sales).

## ADR-065 — Phone chat button moves to the header
The floating chat bubble covered «أضف إلى السلة» on product cards. On phones the assistant now opens from a chat icon in the header (next to account and cart); the floating button only appears as the close button of an open chat. English chat starters added.

## ADR-066 — Animated chat in the phone bottom bar, new cart icon
Owner: «خليه ايقونة في الاسفل متحركة مع تغيير ايكون السلة». On phones the assistant is a raised round button in the middle of the bottom bar (gold rings that pulse, typing dots, a slow bob); it sits in the bar so it never covers product buttons. The header chat icon from ADR-065 is gone. Desktop keeps the floating button with the same pulse. New cart icon (rounded bag with a smile fold). Animations stop for visitors who prefer reduced motion.

## ADR-067 — Chat button is a perfume bottle; one cart icon everywhere
The owner picked option 1 of four: the chat button is a small black perfume bottle that tilts and sprays three gold drops every few seconds (phone: middle of the bottom bar; desktop: the floating «اسألنا» button). The new cart icon (rounded bag with a smile fold) replaces every cart/bag icon: store header, add-to-cart buttons, product page, POS web-cart button and the admin icon set.

## ADR-068 — «اكتشف» leaves the phone bottom bar
Owner: «شيل ايقونة اكتشف». The bottom bar is now: الرئيسية · جميع العطور · (bottle chat) · عطر اليوم · الحساب. The «اكتشف ذوقك» page stays reachable from the header menu.

## ADR-069 — Language switch: the address decides, the page reloads
Problem (reproduced on the demo): after switching language, the in-app router kept pages and the header from the previous language (e.g. Arabic header with an English title after a click; going back to a French page showed it in Arabic). Fix: the switch saves the choice and loads the page fresh at the new language's address; store pages at the root are always Arabic (a visitor who chose French/English is redirected to /fr or /en); search and checkout navigations keep the language prefix. Checked on desktop and phone through AR→FR→EN→AR, menu clicks, home, product and the back button.

## ADR-070 — Decants section idea: the bottle pours into the vials (preview)
Owner asked for a nice idea for «التقسيمات». Preview at `/?dec=pour`: a real cut-out bottle with a gold pour line into five vials sized by the configured decant sizes (5–30 ml), the title «جرب العطر قبل ما تشري القنينة», three numbered steps (pick the perfume, pick the size, try it at home) and one button to the decants page. No prices shown because decant prices are not set yet. The live section is unchanged until the owner approves.

## ADR-071 — Decants section: the new idea goes live
Owner approved ADR-070 on the decision card. The bottle-and-vials section is now the home decants section for everyone. The previous section stays reachable at `/?dec=old` so it can be restored in one line.

## ADR-072 — Decant ordering flow with icons
Owner asked for a clear way to order a decant, with icons. `/discovery` now uses `DecantShop`: a three-step icon bar (bottle «اختار العطر», vial «اختار الحجم», bag «زيدو للسلة») that follows the visitor, a search box and house chips (client-side, no reload), a photo grid of every perfume (priced first, others say «الثمن قريبا»), and a size sheet (bottom sheet on phones) with vials drawn to scale, the price under each size and one add-to-bag button. After adding: a check mark, «زيد عطر آخر» / «شوف السلة», and a bag bar. Family filters were not added: only 4 of 115 perfumes have family data. No prices are invented; unpriced or out-of-stock sizes cannot be added. The old DecantCard and «قريبا» list were removed. The add flow was tested locally with temporary prices on one perfume, then reverted.

## ADR-073 — Trial decant prices on the staging demo
Owner asked for trial decant prices, e.g. 60 MAD for 10 ml. `scripts/demo-decant-prices.ts` (demo workflow only, refused in production) prices every unpriced decant at the same rate, 6 MAD per ml: 5 ml 30, 10 ml 60, 15 ml 90, 20 ml 120, 30 ml 180. Each price goes through `catalog.changePrice` with the reason «سعر تجريبي للتقسيمات (DEMO) — ليس سعرًا نهائيًا», so it is audited, labelled, and the demo keeps its «نسخة تجريبية» ribbon. Decant stock is not counted on the demo (they are poured on order). Real prices are set by the owner in the back-office; this script skips any decant that already has a price.

## ADR-074 — Product types: perfumes, oils, musks, gift sets
The owner sells four kinds of products. `products.product_type` (migration 0014: perfume | oil | musk | coffret, default perfume) is set per product in the admin («النوع») and accepted by `POST admin/products`. The shop shows an icon bar (all, perfumes, oils, musks, gift sets) with a count on each; a type with no sellable product is hidden until the owner marks one. `scripts/product-types.ts` sorts the existing catalogue only from what it says itself (the house's "This set includes…" / "three fragrances" descriptions, names with Set, Box, Gift, Bundle, Trio, "9 in 1", "Oils", and the "coffrets" collection); it only changes products still on the default type. Result: 77 perfumes, 37 gift sets, 1 oil, 0 musks. Six were sorted from the name alone and are listed for the owner to confirm. Gift sets are sold whole: they get no decants and leave the decants page; decants of sets made earlier are archived when never ordered.

## ADR-075 — Brands section idea: the houses shelf (preview)
Owner did not like the moving logo strip (cut at the edge). Preview at `/?brands=shelf`: every house visible at once, nothing moving — six cards (6 across on desktop, 3 across on phones), each with a real perfume photo of that house (a perfume, not a gift set, bottle shot and best seller first: `brandShelfImages`), the logo on a white plate, the name, the number of perfumes, and the whole card opens the house page. Houses with no real photo yet (Reef, Qissa) show their logo large instead; no stock photos. The live strip stays until the owner approves.

## ADR-076 — Brands section idea: the black panel (preview)
Owner found the shelf not luxurious enough and asked for something luxurious and simple. Preview at `/?brands=noir`: one calm black panel, the six house logos drawn in gold (CSS mask over the houses' own transparent logo files), same visual size, 3 per row on desktop and 2 on phones, separated by hairline gold lines; a slow gold sheen on hover. No cards, photos, counts or movement; each logo opens its house. The live strip stays until the owner approves.

## ADR-077 — Brands black panel made slim
Owner said the black panel took too much space. It is now a slim band: no visible heading (kept for screen readers), all six gold logos in one row on desktop (74 px tall) and three per row on phones (two rows of 58 px), smaller logos, same black, gold and hairline lines. Still a preview at `/?brands=noir`.

## ADR-078 — Slim black brands band goes live
Owner approved ADR-077 on the decision card. The slim black band with gold logos is now the home brands section for everyone. The old moving strip stays reachable at `/?brands=old` so it can be restored in one line.

## ADR-079 — Brands band glides
Owner asked for movement in the approved slim band. The six gold logos now glide slowly in one row on desktop and phone (seamless loop, 42 s desktop / 30 s phone), with the edges fading into the black so no logo looks cut off. It pauses on hover or keyboard focus, and stays still (scrollable) for visitors who ask for reduced motion. Duplicated logos are hidden from screen readers and the keyboard.

## ADR-080 — Brands band: still logos, passing golden light (replaces ADR-079)
The owner meant light, not travelling logos. The band is back to the still slim layout they approved (six in one row on desktop, three per row on phones). A soft golden light now passes over the logos one after another (gold sheen across the logo plus a faint glow behind it, 0.6 s apart, 7.2 s cycle). It pauses on the logo under the mouse and is off for visitors who ask for reduced motion.

## ADR-081 — Brands band: the passing light made clearly visible
Owner asked for the light to show more. Logos rest a little dimmer (62 %), and when the light reaches one it turns bright white-gold with a stronger glow; a soft round light also travels across each cell, so the passage is easy to see. Same still logos, same size; off for reduced motion.

## ADR-082 — Decants section uses an Ibraq bottle
Owner asked for an Ibraq perfume in the home decants section. The bottle is now IBRAQ Balas Rose, cut out of the house's own white-studio photo (`balas-rose-01.webp`, rembg ISNet, checked on dark and light) into `public/decants/ibraq-balas-rose.webp`, kept out of `public/hero` so the hero scenes do not change. The pour line and the vials' liquid follow the bottle's ruby colour (`tint` on the bottle, `--dp-tint` in CSS).

## ADR-083 — Imaginative decants concepts (preview)
Owner asked for imaginative ideas for the home decants section. Three previews, all black and gold with the IBRAQ Balas Rose bottle and the configured sizes, and the same plain message (small sizes taken from the original bottle) plus one button to the decants page:
- `/?dec=orbit` — the vials circle the bottle like planets on golden rings in a starry sky (CSS `offset-path` ellipses, each ring its own speed).
- `/?dec=drop` — a golden drop falls from the bottle and lights rings of light one after another, one ring per size.
- `/?dec=genie` — a golden mist rises from the bottle like a genie's lamp and the vials appear in it («شبيك لبيك»).
Classes use the `dz-` prefix (an older `.dd` class exists). Reduced motion stops every animation. The live section (Balas Rose pouring) stays until the owner chooses.

## ADR-084 — Three more decants worlds (preview)
The owner turned down orbit / drop / genie and asked for other ideas. The new ones are separate worlds, not the same black scene again. Each still uses the Balas Rose bottle and the configured sizes:
- `/?dec=garden` — a palace garden at dusk (green). There are three horseshoe arches and a fountain under the bottle. The vials grow up on stems like flowers on both sides, and petals fall.
- `/?dec=atelier` — an old perfumer's shop in the medina (warm wood). A brass lamp flickers. Two wooden shelves hold the vials, and they light up one after another. The bottle stands on the counter.
- `/?dec=desert` — a desert night with an indigo sky, a moon and dunes. The vials hang on threads like lanterns, swaying and flickering above the bottle on the sand.
Variants are listed in `DREAMS` in DecantDreams.tsx, and page.tsx accepts any of them. The live section stays unchanged until the owner chooses.

## ADR-085 — «شحال تكفيك؟» decants calculator (preview)
The owner turned down the decorative scenes and asked for ideas about decants and trying perfumes. `/?dec=last` is a client component, `DecantLast.tsx`, that works in two steps:
1. Tap a size. The sizes come from the decants settings and are drawn as vials to scale.
2. Tap how many sprays a day (1–5).
It then shows ≈ sprays and ≈ days, with icons: one drop per 10 sprays. A plain line says what the size suits (trying it out, a trip or month, or everyday). Numbers are estimates and are labelled as such: one spray ≈ 0.1 ml, a common atomiser figure, and real sprayers vary. Nothing is said about a specific product. The live section is unchanged until the owner chooses.

## ADR-086 — «شحال تكفيك؟» redesigns (preview)
The owner liked the idea in ADR-085 but not how it looked ("like a form"). The idea and the maths stay the same. There are now fewer boxes and less text, a realistic SVG decant atomiser (gold sprayer, glass, liquid) instead of the small tubes, and one big days number as the hero. Three looks are in `DecantLast2.tsx`:
- `/?dec=last-ivory` — a light ivory panel. Every size stands in a row, to scale, and the chosen one lifts and takes colour. There is a huge days number and a − / + sprays-a-day stepper.
- `/?dec=last-dial` — black. Size chips sit beside a gold ring that fills in proportion to the days (out of the longest case), with the vial and the number inside it.
- `/?dec=last-cal` — emerald. The days fill a calendar of squares, month by month.
The ?dec values are listed in page.tsx, because a client module's constants can't be read by the server page. The live section is unchanged.

## ADR-087 — Ivory «شحال تكفيك؟» is the home decants section
The owner chose the ivory look (ADR-086) on the decision card. It is now the default home «التقسيمات» section. The Balas Rose pouring section is still at `/?dec=pour`, the old one at `/?dec=old`, and the other previews still work. As the owner asked, the section name «التقسيمات» is bigger (22–30px, bold, with a gold dash) so it reads as the section's title.

## ADR-088 — Ivory decants: sprays at each vial, «التقسيمات» as the big title
The owner asked for two changes:
- Each size now shows its own spray count under its vial (≈ ml ÷ 0.1), and the chosen size is highlighted in burgundy. The "≈ N رشة" line under the days number is gone from this look.
- «التقسيمات» is now the biggest title in the section (40–68px on desktop, 42px on phone), and «شحال تكفيك؟» sits smaller below it.

## ADR-089 — Ivory decants: no dash before «التقسيمات»
The owner asked to remove the small gold dash before the section name. The word now lines up with «شحال تكفيك؟» below it, on desktop and phone. The line under the vials stays.

## ADR-090 — Wholesale / B2B (R18.05)
The owner asked to add wholesale. It is built on the existing partners model, with no second account system:
- **Accounts.** A shop applies from the public page `/wholesale`, a partner application preset to «جملة». The owner approves it in «الشركاء», gives it a login, then switches wholesale on in `/admin/wholesale › المحلات` (`partners.wholesale_enabled`, optional `wholesale_tier`).
- **Prices.** A per-SKU price from `wholesale_prices` (for the shop's tier, best `min_qty` ≤ line qty) wins. Otherwise the price is retail minus the discount of the highest tier in config `wholesale.tiers` whose `min_qty` ≤ the quote's total pieces. A wholesale price is never below the recorded cost (saving one below cost is refused). Retail prices and the public price engine are untouched.
- **Minimum order.** `min_order_qty` (pieces) and an optional `min_order_minor`. A quote under the minimum is refused with the reason.
- **Flow.** The shop builds a quote in the partner portal (live server pricing) and sends it as `b2b_quotes` with status `sent`. The owner accepts it with the agreed payment terms, or rejects it. An accepted quote is converted to a `b2b` order at the quoted prices, with stock reserved and payment pending (bank transfer / COD / credit / cash). Every step is audited.
- **Privacy.** Every read goes through `requireWholesale`: the shop's own login only, active, with wholesale on, or staff with `partners.manage`. Customers, the public and other partners get `forbidden`. Cost is never returned. Covered by `tests/e17-wholesale.test.ts`.
- **Defaults.** The tiers and minimum are the owner's values: empty by default (no wholesale price until set). `modules.wholesale` is now on. Staging only: `scripts/demo-wholesale.ts` publishes trial tiers (6+ −20%, 12+ −25%, 24+ −30%, minimum 6 pieces) marked `trial: true`/DEMO, opens priced full bottles to b2b, and creates a «محل تجريبي (DEMO)» shop for the admin preview. It is refused in production and keeps owner values once real ones are published.
- **Not built yet:** per-shop credit limits and receivables, and shop-specific stock reservations (R18.05 mentions both). They are left until the owner sets a credit policy.

## ADR-091 — Perfume of the day: compact on phones
The owner asked to make the perfume-of-the-day card shorter so all of it fits on a phone screen; the buy button was hidden behind the bottom bar. On phones (≤600px) the stacked paper sheets and rings are hidden, and the photo (112px) sits beside the date, brand and name (the info block uses `display: contents` in a named grid). Notes are hidden. Prices go on one row, the countdown is one slim line, and the button is full width. The card went from 846px to 387px tall on an iPhone 13, and 431px on an iPhone SE. Desktop is unchanged.

## ADR-092 — Brands page: three previews
The owner did not like the brands page (a grid of white cards with small logos in beige boxes). There are three previews, and the current page stays the default until they choose:
- `/brands?v=noir` — one black panel with a row per house: a big gold logo (CSS mask, same as the home band), the name, the count and an arrow.
- `/brands?v=gallery` — big cards with a real perfume photo from that house (`brandShelfImages`) behind its white logo. Houses with no photo get a dark gradient. Two columns on phones.
- `/brands?v=ivory` — a light ivory panel with large centred dark logos, the name and count under each, and thin gold rules between them.
The name is no longer repeated in a box under the logo.

## ADR-093 · Brands page "worlds" previews (street / stage / cabinet)
The owner turned down the list and card looks (ADR-092) and asked for something more creative. Three concept previews, each on its own URL; the current grid stays the default until the owner picks one:
- `?v=street`: a lit perfume street. Each house is a shop front with an awning in its tone, a gold sign with its real logo, a lit window holding real bottle cut-outs, and a door tag with the real perfume count. A house with no published perfume gets a lowered shutter that says "soon". On phones the street scrolls sideways.
- `?v=stage`: one house fills the screen, with its logo, name, count, a floating hero bottle and two blurred side bottles. You swipe or use the arrows and dots to move to the next house.
- `?v=cabinet`: a wooden perfume cabinet. Each house is a door with a brass plate; it swings open in 3D onto a lit shelf of its bottles and a link to the house.
Data: `brandCutouts` (cms/service) returns transparent cut-outs of published products from public/hero and the new public/cutouts. The 9 IBRAQ cut-outs were made by `scripts/brand-cutouts.py` (ISNet, checked by eye; Sapphire Leather was dropped because the podium stayed in the cut-out). The house tones are design colours only, not brand data. Component: `src/components/BrandWorlds.tsx`; CSS block "ADR-093" (`bw-`, `bws-`, `bwg-`, `bwc-`).

## ADR-094 · Brands page "ideas" previews (fill / map / meet), light ivory
The owner turned down the decorative worlds (ADR-093) too. Following what worked for decants (an idea useful to the customer, in the light ivory look), each of these three previews does something for the customer. All houses stay one tap away through an index strip at the bottom of each preview.
- `?v=fill`: giant house logos fill with liquid in the house tone as you scroll (or hover/tap). Once a logo is full, its real bottle cut-outs rise and the count and link appear.
- `?v=map`: the customer picks a scent group (oud & woods, warm amber, floral, fresh, sweet, musk). Houses move closer and grow according to the share of their perfumes whose *declared official notes* put ≥20% of their weight in that group. A panel then lists those perfumes. A house with no notes entered says so and stays on the outer ring. IBRAQ's official notes exist only as ingredient photos, so they are not entered, and it shows "no notes" until they are typed in.
- `?v=meet`: three taps (scent, for me or as a gift, size). Houses are ranked by how many real products match all three answers. The result names the house, gives the reasons in real counts, shows the matching bottles, and lists the next two houses.
Data: `brandProducts` (cms/service) returns per product the scent groups from declared notes (`SCENT_GROUPS`), the type, the sizes and the cut-out. Component: `src/components/BrandIdeas.tsx`; CSS block "ADR-094" (`bi-`, `bif-`, `bim-`, `bie-`).

## ADR-095 · Brands page "film" preview (?v=film)
After nine rejected concepts, the owner asked for more creativity and the coordinator recommended a cinematic direction: one idea, finished to a high standard. Each house is one full-screen scene built from its *own official photographs*:
- an ambient backdrop (a tiny copy of the shot, blurred) and the sharp photo, which fades into the backdrop toward the text side;
- a slow push-in and pan (7.5 s) with 1.6 s crossfades between up to 3 shots, and a progress bar per shot as in "stories";
- a light sweep, drifting dust, animated film grain and a vignette;
- copy that reveals in sequence: chapter number, the gold logo, the name, real counts (perfumes · gift sets, excluding test fixtures) and "enter the house".
Scenes are sticky-stacked, so the next house slides over the previous one as you scroll. An opener title card comes first, and an end-credits list links every house. Every house is always one tap away: a side rail on desktop and chips above the tab bar on phones. Houses without photographs or real products (REEF, GISSAH) get a quiet title card that says their perfumes are coming soon, and they are placed after the houses with photographs.
Photos: `scripts/brand-film.py` builds `public/film/<brand>-<n>.webp` (+ `-bg`) from IBRAQ/ASSAF imports and from the official sites of LAVERNE (laverne.co homepage campaign photos) and DKHOON (dkhoonemirates.com homepage photos), saved in `imports/film/`. ASSAF shots are trimmed of their white canvas margin. Note: dukhni.com is a different brand (UK incense) and was not used. With prefers-reduced-motion, the zoom, sweep, dust and grain are off.
Component: `src/components/BrandFilm.tsx`; CSS block "ADR-095" (`bf-`).

## ADR-096 · Brands page "stand" preview (?v=stand)
The owner rejected the cinematic film because a visitor would find it hard to understand. The new rule is that a visitor must understand the page at a glance. "Stand" is a light ivory page:
- Every house shows together from the first moment, 3 per row on phones (all 6 fit above the tab bar on an iPhone 13) and one row on desktop. There is no intro, no long scroll and nothing changes on its own.
- Each house is one real transparent bottle cut-out of a published product, chosen per house (IBRAQ Cuban Tobacco, ASSAF Nomade, LAVERNE Bouquet Bakhur, DKHOON Reflection), standing on a soft shadow. Its clear logo, name and real product count sit under it.
- One tap makes that bottle rise. The others dim slightly, and a panel opens under the shelf with up to 4 of the house's real perfumes (links to their pages) and a plain "see all its perfumes" button. On phones the panel scrolls into view.
- REEF and GISSAH have no bottle photos or real products yet. They show an honest dashed bottle outline with "soon", and their panel says photos and perfumes are coming.
Component: `src/components/BrandStand.tsx` (the home page's `BrandShelf` is a different component and is untouched); CSS block "ADR-096" (`bt-`).

## ADR-097 — Brands page "mosaic" preview (?v=mosaic)
- Context: the owner rejected the bottle stand and asked for «فكرة اخرى بدون عطور».
- Decision: the six houses as touching colour panels of different sizes (IBRAQ largest), each a rich house colour with a CSS texture (silk sheen, gold leaf, linen), its official logo very large, and one tap straight to /brand/<slug>. No products, no photos, no motion except a slow texture drift on hover. All six fit the first phone screen (2-column, 4 rows of 104px). Reef and Gissah carry «قريبًا».
- A marble texture was tried and dropped (read as camouflage). Default page unchanged until approved.

## ADR-098 — Home hero lettering previews (?hero=carve|callig|thread)
- Context: owner asked for more creative writing and logo in the home hero («ابدع لي في هذا المكان اكثر من ناحية الكتابة وحتى الشعار»).
- Decision: three previews over the same palace pictures, buttons unchanged, the real ARZEN logo always (as a CSS mask, never redrawn):
  carve — logo engraved in the stone (dark lip above, light lip below, gold inside, a slow sun band passing), headline «ريحتك / كتبقى من بعدك» engraved the same way;
  callig — «عطرك بصمتك» as one gold Aref Ruqaa piece written right to left once, logo small above;
  thread — a gold thread comes in from the silk side, loops and runs along the logo while the logo is revealed behind it; headline «قبل ما تهضر، / ريحتك هضرات».
- Arabic only for the new wording; FR/EN keep their titles. A Kufic carved headline was tried and dropped (hard to read). Current hero unchanged until chosen.

## ADR-099 — Home hero "monument" preview (?hero=monument)
- Context: all three lettering treatments (ADR-098) rejected: «ولا وحدة عجبتني شغل لي اقصى شيئ في الابداع». The composition itself had to change.
- Decision: the ARZEN word of the official logo (traced to public/brand/arzen-word.svg by scripts/arzen-word-svg.mjs) stands on the palace marble as thick gold letters rendered live with three.js (lazy-loaded when the hero is on screen): physical gold with environment reflections, a sun spot light with a lattice cookie from the same side as the wall shadows, contact shadows on the real floor, a reflection that fades away from the floor line, and a sheer silk ribbon that weaves in front of some letters and behind others. The light and a slight turn follow the pointer; on touch screens they drift by themselves; reduced motion renders one still frame.
- Background: one fixed crop of the owner's palace picture (arch + empty wall + floor, public/brand/hero-monument.jpg) so the letters have room; the camera is fitted so the letters' base lands on the photo's floor at 80% (desktop) / 97% (phone) of the width.
- Words: one short sentence with strong size contrast, «عطرك» small in gold over a very large «بصمتك», the two existing buttons under it. Current hero unchanged until approved.

## ADR-100 — Home hero ideas without the palace (?hero=print|smoke|amber)
- Context: the monument hero (ADR-099) was refused («لا»), then «اعطني افكار غير». All rejected rounds shared the palace, so these leave it: new scene, layout and lettering. One 2D canvas each, no library, no images except the logo.
- print: «عطرك بصمتك» literally — a large fingerprint of fine gold ridges (one shared distortion so ridges never cross, ridge endings, a spreading lower half) on ivory, the logo on an ivory core at its heart; the ridges ripple under the pointer or finger.
- smoke: dark room, an ember in a small burner, a thin wisp, and smoke particles that rise, gather into the word ARZEN (sampled from the logo), hold and drift away on a 13 s loop; headline «الريحة ما كتشافش، كتتحس».
- amber: the screen as the inside of the bottle — amber liquid, light that follows the pointer (drifts on phones), caustic ribbons, rising bubbles, the logo bent by the liquid; headline «قطرة وحدة كتكفي».
- Same two buttons. The header is not laid over these heroes. Current hero unchanged until chosen.

## ADR-101 — Six more hero ideas built live + a preview switcher
- Context: after the six picture mockups, the owner asked to see them all («طلهم كلهم اشوفهم»).
- Decision: ?hero=door|dunes|magazine|word|stars|seal built as real heroes (src/components/HeroSix.tsx, CSS root class `hsx` because `.hx` is already used elsewhere): door — the logo's A (exact crop from the official logo) in gold with light breathing through it; dunes — sand seen from above, drifting wind ripples, ARZEN pressed into the sand; magazine — ARZEN masthead, a real Ibraq campaign picture (no person), cover lines; word — the whole word «بصمتك», huge and readable, filled with the Laverne flowers-and-bottles picture panning slowly; stars — a twinkling sky where ARZEN is drawn star to star; seal — an ivory envelope with a red ARZEN wax seal that opens and leads to the shop.
- A dark preview-only bar (HeroSwitcher) appears on the home page whenever ?hero= is present and links the current hero and all nine ideas. The real home page (no parameter) is unchanged.

## ADR-102 — Moving home heroes (film / spray / worlds), chosen from the store editor
- Context: after many rejected hero rounds, the owner liked three moving heroes built on the house's official Ibraq campaign photos and asked to install all of them and switch between them from the back office later («نزلهم كلهم واغير بينهم من لوحة التحكم مستقبلا»), with a different lettering («بس خط الكتابة غيره»).
- Decision: `src/components/HeroMotion.tsx` (CSS prefix `hmo-`, because `.hm` and `.hv` are already used): film (12 s loop: cap, glass, light, then the bottle; «ذهب. زجاج. ضوء.… ثم أنت»), spray (mist of fine fast droplets plus a short soft haze on a quarter-resolution canvas blurred by CSS; a tap sprays again and brings the next perfume), worlds (bottles follow one another and the scene colour changes). One rAF clock writes transforms straight to the DOM; paused off-screen and in hidden tabs; prefers-reduced-motion shows a still frame; LTR pages mirror the layout; FR/EN copy included.
- Photos: official campaign images (`public/hero-motion/*.webp`, 1254 px, from the owner's Ibraq archive). Product names shown are the real Latin names.
- Lettering: Alexandria 200/300 (Google Fonts, OFL 1.1, free for commercial use) as `--font-lux`; Latin headlines use Cormorant.
- Choice: `storefront_home.hero.look` ∈ film | spray | worlds | classic (default film), edited in المتجر الإلكتروني › الواجهة with picture cards, draft → preview → publish like the rest of the layout. `?hero=film|spray|worlds|classic` previews one without publishing.

## ADR-103 — Owner's redesign plan: refreshed palace hero, calmer header, nine-section home order
- Context: the owner sent a plan (table of changes + recommended home order).
- Hero: new look `palace` (store editor card «القصر الجديدة») next to film/spray/worlds and the old `classic`: only the three-bottle palace pictures (stepped pedestals, s2/s3/s5), no second big logo, Alexandria 200 headline, a thin gold-outlined button with a gold sweep and shine on hover, two soft light shafts drifting and a slow breathing of the picture (reduced-motion: still). The curtains are part of the owner's photos, so they cannot move by themselves; the light moves instead. The film stays the default.
- Header (all pages): one row — logo, a 5-item menu with wider spacing (العطور ▾ [كل العطور، وصل حديثا، عطر اليوم], العلامات ▾, التقسيمات, الهدايا ▾ [الهدايا، الباقات], اكتشف ذوقك ▾), search as an icon opening a wide search under the header (Esc/outside closes), a small language menu, account and cart icons. Phones: the menu scrolls under the logo row. Removed links stay in the dropdowns, the footer and the phone bottom bar.
- Home order (HOME_SECTIONS default): hero, اكتشف عالمك العطري (moods), الأكثر طلبا, quiz teaser (new, → /match), عطر اليوم (already shows picture, price, notes), تسوق حسب الدار, هدايا أرزن (new: gift finder, sets, wrap + message + hidden prices chosen in the cart — only what the store offers), تجارب الزبناء (only published verified reviews; hidden when none), قصة أرزن (new; facts only: the houses, delivery in Morocco, full bottles and decants), then loyalty, decants, new arrivals. A layout the owner already saved keeps its own order; the new sections join at the end and can be moved in the editor.

## ADR-104 — Spray first, see-through header, smoother spray, five spray sets
- Owner: «رجع مال الرشة وخلي الشريط فالاعلى شفاف», then more spray versions with other perfumes from the catalogue, a smoother and more real spray, high resolution.
- Default hero look is now `spray` (layouts that already saved a look keep it). New `hero.spray` setting: `amber` (default), `jewels`, `night` (Ibraq campaign photos), `dukhni`, `osma` (pale palace photos from the owner's uploaded brand image packs; the owner must hold the houses' permission before publishing them). `?spray=<set>` previews a set. Picker cards in the store editor under the look cards.
- Pictures: the largest originals are 1254 px; served as 1254 px WebP (never enlarged) with an 860 px copy for phones through `srcset`.
- Spray: two canvases — sharp droplets at screen resolution (capped DPR) that leave the nozzle in a ~0.3 s burst, slow down under air drag, spread in a bell-shaped cone, drift, glint and die at uneven times (fast ones drawn as short streaks), and a quarter-resolution haze that grows along the jet and thins unevenly. Nothing is drawn once the mist has gone. The next perfume appears through a soft wipe that follows the plume (CSS mask), no whole-bottle blur, and the background colour moves with it. Reduced motion: still frame.
- Header: over a moving hero the announcement bar, ribbon and header are transparent (light text on dark sets, dark on light sets) and turn solid after 40 px of scroll; pictures are framed below the header height.

## ADR-105 — Spray: photos blended into the scene, aligned bottles, richer mist
- Owner: «صور العطور تبين فيها حواف… هناك اخطاء في التناسق» and «طور في الرشة اكثر».
- Each spray shot carries its bottle box (centre x, cap top, base as fractions of the photo, measured by eye on a 10% grid) and its scene light colour. All bottles in a set are drawn at the same height, on the same base line and centre, so a change has no double outline. Photo size never exceeds the original at 1x on the owner's screen.
- The photo dissolves into the scene on every side (three-layer CSS mask: sides, top/bottom, wipe); the scene colour per shot is the photo's own border colour (darkened for dark sets, lifted for pale ones).
- Mist: more droplets in a denser bell-shaped core, tinted by the scene light; a few large soft droplets close to the eye; haze that parts round the bottle and lingers ~5 s; a sheen sweeping across the glass as the mist passes; a tap sprays from the finger towards the bottle with a small ring. Manta LTHR dropped from «ليل البحر» (smaller in frame, could not be aligned without enlarging).
- Pale sets (Dukhni, Osma) on screens ≥700 px: each photo has a wide version (`-wl` bottle left for Arabic, `-wr` bottle right for French/English): the photo in the middle, its own wall and table carried on to both sides — bottle removed by matting (rembg isnet, local) and inpainting, mirrored, and progressively out of focus — so the scene reaches the screen edges with no rectangle. Phones keep the square photo (its sides are the screen edges).

## ADR-106 — Ingredients circling the bottle (spray / ingredients / both)
- Owner: the perfume's ingredients fly and circle the bottle, as another choice beside the spray, switchable in the panel.
- New `hero.fx`: `spray` (default), `notes`, `both` (spray, then the ingredients). Picker «شنو كيدور بالقرعة» in the store editor; `?fx=` previews.
- Pieces are cut (SAM + isnet matting, run locally) from each perfume's own official notes photo in the houses' image packs — the house's own picture of its notes, so nothing is invented. Only clean, whole pieces were kept (labels, cut-off or half-hidden pieces dropped). Perfumes with fewer than two clean pieces sit out in these modes: Purple Heart, Black Diamond Incense, Zomorod, Couture, Queen, Baby Pink (no notes photo), Paudree, Rosa, Musk Flower.
- Depth: each bottle also has a cut-out (`-bottle.webp`) laid over the pieces passing behind it; pieces in front are larger, the nearest slightly soft, the far ones dimmer and slightly soft, all turning slowly; dimmed on dark scenes to sit in their light.
- Pale sets held back from the panel (a saved one falls back to amber) until rebuilt as one clean scene; the mirrored extension showed (mirrored arch pattern, second table sliver).
- Rework (owner: «المكونات مو مضبوطة حركتها مع العطر»): one tilted ring centred on the bottle, all pieces on the same path at one speed, evenly spaced; front of the ring passes low, under the label, back is hidden by the glass. Small pieces; depth sets size, brightness and softness; a rim in the scene's light and a soft shadow. Before the change the ring speeds up and closes on the bottle; with ingredients alone the bottle goes out to the scene colour and the next comes in (no double exposure, one label at a time).

## ADR-107 — The dark spray scenes carried on across the hero
- Owner: «حتى خلفية العطر تكون موحدة مع المسافة كلها». The photo stays as it is; under it a quarter-resolution canvas (`.hmo-amb`, wide screens, dark sets only) continues the same room to the far edge: wall and floor colours read from the photo's own edge on the text side, one floor line at the bottle's base with a sheen of the scene's light, the light reaching across, its reflection on the floor, and slow smoke in that light, thinner behind the words. Nothing is mirrored or stretched. Colours change with the perfume, in step with the spray. Pale sets are rebuilt separately (own thread).
- Second pass (coordinator review: the detail stopped at ~40 % of the width). Each dark photo now has a far-side plate: its own 42 % strip on the side away from the bottle (`-pr`/`-pl`, 240 px, softened), enlarged uniformly to fill the rest of the hero with its floor on the bottle's base line, faded in under the photo's dissolving edge, dimmed slightly. No mirroring, no stretching. The flat colour band behind the words is replaced by a plain darkening of the scene. The canvas now carries only the light and slow smoke across the width. Far ingredients are brighter, and the rim glow (seen as a halo) is gone.
- Third pass: far-side plates have their bright patches pulled to the scene's own colour (a faint glimmer stays) and fall off away from the bottle; the plate starts under the opaque part of the photo so the light runs on without a gap. With ingredients alone, the next bottle dissolves in over the last (same base and height), so the scene is never without a bottle; the name changes once, mid-dissolve.
- Fourth pass: in the far-side plates, bright patches take the scene's own colour (its most saturated darker tone) and are held low, then softened, so Spanish stays deep blue with only a faint glimmer and no set turns grey or brown.

## ADR-108 — Pale spray heroes rebuilt: one scene, only the bottle changes
- Owner: the perfume pictures showed edges, and «حتى خلفية العطر تكون موحدة مع المسافة كلها». The mirrored wide photos of ADR-105 (Dukhni, Osma) are replaced by `HeroPale` (`src/components/HeroPale.tsx`, `src/lib/pale-sets.ts`). `HeroMotion` keeps the dark sets; its `light` branch and `public/hero-motion/{dukhni,osma}-*` are no longer reached.
- One empty scene per house — plaster wall with shallow arches, stone table, round travertine stand, sunlight — path-traced at full hero width (`scripts/hero-pale/scene.py`, Blender Cycles through `pip install bpy`). It runs behind the header and the words and never changes, so there is no photo border and no jump between perfumes. Served as `{set}-ar` (bottle left), `{set}-fr` (bottle right) and `{set}-phone`.
- Each perfume is one transparent layer: the bottle cut from the house's own 1254 px photo (BiRefNet matting), reduced to 800 px and never enlarged, over the shadow a stand-in of the same outline casts in the same scene. All bottles share height, foot and centre.
- Change: a soft front crosses the bottle inside the mist; the old bottle leaves only where the new one is already whole. Mist: torn wisps of vapour on two canvases, behind and in front of the bottle, with fine droplets that show light and dark against the pale wall.
- Words are dark brown (#2b190b) and heavier. Only the spray exists here; the ingredients modes show the spray.
- Still held back from the store editor. Previews: `?spray=dukhni`, `?spray=osma`. The bottles come from the houses' own pictures: the owner needs their permission before publishing.

## ADR-109 — Home sections: winter scene, shop by note, shop by category
- Owner: «اريد نفسها في موقعي افكار حلوة», with three pictures of another perfume shop. The ideas are kept, the pictures are not: everything here is ARZEN's own. The snow scene (Atlas pines, brass lanterns) and the felt characters in Moroccan dress are modelled and path-traced in `scripts/home-sections` (Blender Cycles through `pip install bpy`). Ingredients are cut from the owner's own perfume picture packs; the musk is modelled.
- Order: winter scene after the hero, notes after the best sellers, category after the perfume of the day. «اكتشف عالمك العطري» stays: it asks for a feeling, notes ask for an ingredient. A layout saved earlier receives the new sections beside their neighbour, not at the end (`JOIN_AFTER`). Each can be moved or hidden in the store editor like the others.
- Everything shown comes from the catalogue. `/shop?note=` lists perfumes that declare the note, `/shop?gender=` those with a stated gender. A note or category without perfumes is not shown, and a section with too few choices hides itself. A struck-out price appears only when the SKU has a real higher earlier price.
- Gender was empty in the catalogue. `scripts/product-gender.ts` fills it only from an explicit label in the house's own description; nothing is guessed, a value already set is never changed. Run it once per database: until then the category section is hidden.
- Winter is a season, not the brand: store editor › شتا أرزن has a winter and an all-year look (`season`), and three selects for the bottles (`winter`, up to three slugs). Previews: `?season=all`, `?season=winter`.
- Wide screens show one scene with the bottles as separate layers standing in the snow; below 760 px each perfume has its own framed scene. Positions are printed by `winter.py` and kept in `HomeSections.tsx`: rendering again with another camera means copying them again.
- Second pass, owner: «خليهم لابسين لبس مغربي». The fur hood, scarf and snowflakes read as a Christmas costume and are gone. Man: striped wool djellaba with the hood (qob) on the shoulders, silk sfifa and aakad to the waist, red fez, yellow belgha. Woman: emerald velvet takchita, the embroidered dfina open over a light tahtiya, wide sleeves, gold mdamma, jewelled circlet, cherbil. Hands have fingers now, faces are finer. Same clothes in the winter and the all-year pictures.

## ADR-110 — The scent personality test is played on a fingerprint, on the home page itself
- Owner: «ابدع في هذا القسم», on the plain quiz invitation of ADR-103. In Arabic «بصمة» is both a fingerprint and a signature, so the section is one large living print. Four questions are answered in place; each answer inks one ring in its own colour (hovering lets a little in first), and an ingredient lands on the paper. At the end the section floods with the visitor's world, the ridges part and the matching bottle stands inside.
- Five worlds: نسيم، وردة، جمرة، عسل، حرير, plus the second one as an undertone. No percentages.
- The perfumes come from *declared* notes only (`src/lib/scent-quiz.ts`), in stock, never one declared for the other gender; the notes that made the match are named. A bottle with a cut-out (`public/hero`) leads when it scores at least 75 % of the best match. With fewer than three documented perfumes in stock the plain invitation to `/match` returns.
- The print is grown, not copied from anyone (`scripts/home-quiz/print.py`). `QuizPrint.tsx` draws it with one WebGL2 shader, only while on screen; without WebGL the still print shows; reduced motion: no drift, immediate changes.
- `/match` is unchanged. It still scores on catalogue families, which most products do not have yet, so its answers are weaker than this section's.

## ADR-111 — The winter scene shares the first screen with the hero
- Owner: «عطور كتفي الشتا خلي ميكس مع الصفحة الاولى لانه صارت زحمة». The winter section no longer takes its own place under the hero: `HeroMix` puts both in the same first screen, at the hero's own height, and the page is one section shorter.
- They take turns (12 s hero, 10.5 s winter) and two words on the lower edge choose one. The rotation runs only while on screen, stops for good once the visitor chooses or touches the snow scene, and never starts with reduced motion. The part that is not showing is `inert`, and the hero's own animation pauses.
- `HeroMotion` is untouched; `HeroMix` wraps whichever hero the owner chose. On low heroes (classic, palace) the brand and notes lines give way; on wide ones the title is only read aloud.
- Store editor: hiding شتا أرزن leaves the hero alone; hiding the hero gives the winter scene its own section back (ADR-109). The position of the winter row has no effect while the hero is shown. Preview: `?scene=winter` opens on the snow.

## ADR-112 — The Laverne shelf is the owner's own list, priced from laverne.com
- Owner: 18 links from laverne.com, «حطهم مكان الموجودين والثمن حول ثمنه من الريال الى الدهم في 2 حافض على نفس معلومات العطر». The 19 earlier Laverne products (mostly sets) leave the store; `replace: true` archives them, it never deletes.
- Price: what a customer pays on laverne.com today in SAR × 2 = MAD (159 → 318, 125 → 250). Most pages also show a struck-through regular price; it is kept as `sarRegular` but not shown, because a struck-out price here must be one ARZEN really charged.
- `priceMinor` in a manifest is a price the owner decided: it goes in the price history with its reason and applies in every environment. `demoPriceMinor` stays staging-only.
- Text is Laverne's own Arabic. Left out: Laverne's free-sample and return promises, a shipping date and «داخل السعودية», which are not true of ARZEN. Icon has no Arabic on its page, so its text is translated from the English one. The French is a shorter translation. Notes and gender only as the pages state them (Memory Swan states no gender).
- The three sets (Little Garden, Miss Laverne's Garden, Crazy Musk) are gift sets, so they get no decants. Lador Santorini and Bouquet Bakhur keep their old addresses, so the hero cut-outs and the winter scene still find them.

## ADR-113 — Production on one Oracle Cloud server
Owner: the store goes on Oracle, on its domain. `deploy/oracle/setup.sh` installs everything on one Ubuntu 24.04 server: PostgreSQL 16, Node 22, Caddy (HTTPS certificate by itself), the store, the worker and a daily encrypted backup. `sudo arzen-update` backs up, builds the newest `main` next to the running version and switches only when the build and the migrations succeeded.
- Secrets are generated on the server in `/etc/arzen/env`. Losing `BACKUP_ENCRYPTION_KEY` makes the backups unreadable, so the owner keeps a copy elsewhere.
- `scripts/production-catalog.ts` fills the empty store once with the same perfumes, photos and official texts as the preview, without the `demo-*` scripts: no trial stock (`--no-stock`), no trial prices. Only perfumes with an owner price and an Arabic text are published; the rest are drafts.
- `scripts/price-sheet.ts` exports one row per bottle and applies the owner's real prices, opening quantities and unit costs in one go. A quantity needs its cost, otherwise the profit reports would be wrong.

## ADR-114 — Replacing the owner's previous store on the same server
The server already ran the owner's previous store (Docker, with its own catalogue, stock and till). `ARZEN_STAGE=1` installs this store beside it without touching ports 80/443, so the old one keeps selling until the switch; `sudo arzen-setup golive` then puts this store on the domain. `scripts/import-old-store.ts` moves brands, perfumes, texts, notes, photos, prices, stock and delivery prices in one transaction, once.
- Orders, customers and staff accounts are not moved; they stay in the old store's backup, which is kept.
- Stock enters the online branch, which also gets a till: the old store sold online and at the counter from one stock. The owner can move bottles to a store branch later.
- A bottle whose cost the old store did not know enters at cost 0 and is counted in the report, so profit on it is overstated until the owner records the cost.
- Old addresses (`/ar/products/…`, `/fr/brands/…`) were redirected by a Caddy file, temporarily (302). Since ADR-120 the store does it itself, permanently (301).
- `scripts/import-old-pages.ts` publishes the owner's own delivery, returns, privacy, terms, about, contact, authenticity and FAQ texts word for word, and never over a page already published here. Page text blocks now hold up to 20,000 characters and an English version; the footer's delivery link points to `/page/delivery`.

## ADR-115 — First check of the live store
- Counters that must survive a refused request (rate limits, failed sign-ins, codes) use their own small database pool. They shared the main one while the request already held a connection, so about ten sign-ins at the same moment froze the whole store until a restart.
- The till also lists registers of the online branch. After ADR-114 the only register is there, and the till could not be opened.
- Free delivery is promised on the site only when every active city has it, with the same amount.
- «المخزون › ثمن الشراء الناقص» gives stock that arrived at cost 0 its real purchase cost, once, with an audit line. Past sales are not rewritten. The finance page says how many bottles still lack one.
- Without an AI key, «اسألنا» reads for whom, the budget and the houses named in the sentence instead of searching the sentence as a name.
- Phone-code sign-in says it is not available yet when no SMS/WhatsApp provider is connected, instead of asking for a code that never arrives.

## ADR-116 — Storefront clean-up: nothing random, nothing promised that cannot be bought
Owner: «راجع الموقع وعدل على الاشياء العشوائية والاشياء التي لا حاجة لها وصصح اي خطا». Checked on the live store, computer and phone.
- «جاذبية / هيبة / انتعاش» opened empty pages: the perfumes moved in ADR-114 carry no mood tag. A mood is now read from the declared notes (`MOOD_FAMILIES`); an owner's tag still wins. Oud and musk left the «الذوق» filter because the note filter has them; old links work.
- Decants: no size has a price, yet the menu, the home page and 161 tiles offered them. The menu, footer, home section, story text, cart, sitemap and llms.txt mention them only once one decant is priced (`decantsOnSale`); they return by themselves. `/discovery` lists only priced perfumes.
- Migration 0015 types the moved gift sets and oils from their names, so «عطور» no longer counts boxes.
- «الأكثر مبيعا» is used only when at least four of the eight shown were sold; until then «مختارات أرزن».
- Removed: the 01/02/03/✦ marks beside headings and cards, the empty cell of the houses band, the second «عطر اليوم» with an empty flash card, formats with no stock in the set builder.
- One heading style, Arabic names on the home shelf, Arabic plurals, English note names on English pages, tappable e-mail and social handles on text pages, smaller cookie notice and gift cards on phones.

## ADR-117 — The moving hero sells the bottle it shows
Owner picked «واجهة كتبيع» out of four home-page ideas: price, cart button and bottle choice on the first screen, the spray stays. Until now the first «أضف إلى السلة» on a phone came after about four screens.
- `HeroBuy` sits in the spray hero of the dark sets (كهرمان التبغ, جواهر, ليل البحر). The pale sets, film, worlds and the classic heroes are unchanged.
- `heroOffers` matches each bottle to the catalogue by house and exact English name, because product addresses differ between stores. Price, size and stock are live. A sold-out bottle says so and has no button; one that is not in the catalogue shows its name only; if none is, the hero looks as before.
- The clock waits while a pointer or the keyboard is on the bar, and stays on a bottle the visitor chose, so the perfume cannot change just before the tap. A tap on the picture sets it moving again.
- Phones: the hero ends above the bottom bar, and the cookie question opens at the top on this page, because it covered the price and the button.
- `public/hero-motion/*-t.webp`: small bottle pictures (4–6 KB) cut from the same photos.
- «ضف لمسة مغربية»: `HeroArch` draws the same pointed double arch as the category pictures round the bottle, and faint star-and-cross zellij on the wall. Lines only. An earlier full Moroccan dress of the white site (arches, zellij bands, Majorelle blue) was taken back by the owner, so this one stays quiet.

## ADR-118 — «شنو فيه اليوم؟»: the perfume of the day shown by what is inside
Owner picked this out of four ideas (باب اليوم، لون اليوم، شنو فيه اليوم، شمعة اليوم), then asked for something that says «عطر مخفض لمدة يوم وفرصة لا تعوض», and set 20%. It replaces the calendar sheet (ADR-041, 042, 091), on the home page and /flash.
- Up to six declared notes stand round the bottle as photos, in the order they are smelled, with every tier present (`picturedNotes`). A note without a photo is written under the name, never shown as something else. With fewer than three photos the bottle stands alone under the title «عطر اليوم».
- `public/note-photos/` (46 files, 0.5 MB) is cut from the store's own ingredient pictures.
- Product photos have a white background, so the bottle is blended into the page and a new perfume needs no preparation. Two photos with a scene use their existing cut-out (`CUTOUT` in `DayPerfume.tsx`).
- Offer look (ribbon, seal, old price struck through, saving, countdown) only when the owner's % is set. «فرصة اليوم فقط» and «الثمن كيرجع عادي مع نص الليل» are true; the page does not claim it will never come back.
- The engine already refused to sell below a known cost, but the page still announced the full %. `dayOffer` now uses the same floor (`unitFloor`), shows the % the cart really gives, and shows no offer when nothing is left. A cost that was never entered counts as 0 and gives no protection.
- Automatic picks take perfumes with at least three declared notes first. The owner can still choose any perfume for a coming day.

## ADR-119 — Today's price everywhere, not only in «عطر اليوم»
With the 20% on, the cart charged the day price while the perfume's own page and its cards still showed the regular one.
- `cardsFor` puts `dayPriceMinor` on the web SKUs of today's perfume (`dayPrices`, same % and same cost floor as the engine). `nowPrice` and `wasPrice` in `src/lib/price.ts` are what a page shows; `priceMinor` stays the regular price.
- Used by the product page (with a line saying the price returns to normal at midnight), shop and search cards, home shelves, hero, set builder, quiz, comparison, decants, the shopping assistant, and the structured data for search engines. Price filters, «sale» and price sorting use it too.
- `baseCards` is the version without the day price: choosing the day's perfume needs it, and `cardsFor` needs that choice.

## ADR-120 — French at the root, Arabic under /ar, and the search foundations
Owner: French is the store's main language, Arabic the second. English existed already and stays under `/en`.
- Addresses: `/shop` French, `/ar/shop` Arabic, `/en/shop` English. The address alone decides the language; neither the browser, the country nor a cookie redirects anyone. hreflang `fr-MA`, `ar-MA`, `en`, `x-default` = French, and every page is its own canonical.
- `src/proxy.ts` sends every old address to its final one in a single step: `/fr/…`, the previous store's `/products`, `/collections` and `/brands` addresses, simple filters that now have a page, renamed products, and the admin's own redirects table (which was stored but never applied). The map is `src/lib/old-urls.ts`.
- Caddy no longer redirects old addresses. Its file claimed `/ar/…`, so `setup.sh` renames it (`….replaced-by-the-store`) in `/etc/caddy/extra/`. Going back to a release before this one needs that file renamed back.
- Eight category pages (`src/lib/categories.ts`), each shown and listed only while it has perfumes. Their texts promise nothing the catalogue does not hold. There is no page for «Dubai», «inspiré de» or «longue tenue»: the store has no data that proves them.
- Filtered, sorted and searched lists are `noindex, follow`. Cart, order and account are `noindex`, and not blocked in robots.txt, because a blocked page cannot show its noindex.
- Structured data: Organization, WebSite, Product with Offer and delivery, BreadcrumbList, ItemList, FAQ, BlogPosting. No LocalBusiness (no published address), no ratings without real reviews, no return policy (it lives in Merchant Center, so that it is written once).
- `/feeds/google-fr.xml` and `/feeds/google-ar.xml` are for Google Merchant Center.
- Articles exist in French and Arabic only; `/en/blog/…` shows the French one and names it as canonical. `scripts/blog-drafts.ts` adds six articles as drafts. Article bodies were capped at 400 characters, now 20,000.
- Speed: `HeroEarly` puts the hero and header in place while the page is read, the first bottle no longer waits for the others, and photos and logos come in the size shown.

## ADR-121 — The first screen shows every Ibraq bottle in stock
Owner: «الوجهة الرئيسية اريد ان احط فيها عطور ابراق المتوفرة». The tobacco trio of the hero had sold out or left the shop, so the live hero had no price and no button at all.
- New spray set `ibraq`: the 31 single Ibraq bottles that have a hero photo from the house. Only those in stock take part (16 on 26 December 2026). A bottle that sells out leaves by itself and comes back with its stock; nothing to edit. Oils and gift sets are not in it: the picture is one full bottle.
- It is the default. The old default key `amber` is now `tobacco`, so a layout saved with the old default opens on the new set; the trio can still be chosen in the store editor. With fewer than two Ibraq bottles in stock, the trio stands in.
- The choice is one sliding row of small pictures, with the number in stock and two arrows on wide screens. The row follows the bottle on show. A picked bottle comes straight out of the one on show.
- Weight: a set of more than five bottles loads only the picture on show and the next one, or the one picked.
- Phones: the slogan is on one line, under the bottle.
- Pictures come from `scripts/hero-scenes.py` (photo, phone copy, thumb, far-side plates). The staging demo gets the names, prices and availability of the public shop from `scripts/demo-ibraq-hero.ts`.

## ADR-122 — No photo background in the quiz result
- Owner: «اصلح معاك هذا المشكل شيل الخلفية», on a bottle standing in a white oval inside the print. Cause: cut-outs are found by product address, and the catalogue moved in ADR-114 has other addresses, so none of the 25 perfumes of the live quiz had one and each fell back to its photo.
- `public/home-quiz/bottles/<address>.webp`: all 25, cut from the shop's own photos with `scripts/home-quiz/cutouts.py`. Emerald Soul Diamond and Ocean Whisper come from `public/cutouts`, because their shop photos show a stand or fruit.
- The photo fallback is gone: a perfume without a cut-out is not offered by the quiz. A new perfume with notes therefore joins once its bottle has been cut and added to that folder. With fewer than three, the plain invitation returns.

## ADR-123 — The gift section: a stamp card, and its own page in the back office
Owner: «طور لي هذا القسم وافتح لو قسم خاص اتحكم فيه من لوحة التحكم». It replaces the three circles of ADR-044.
- `GiftClub` shows the stamp card itself (one star per order, then the gift), three steps, and one tile per other reward. A signed-in customer sees their own stamps. The arrows that pointed the wrong way in French are gone.
- «سجّل برقمك» became «طلب عطرك»: stamps and points follow the phone number of the order, no account is needed, and sign-in by code does not work until SMS or WhatsApp is connected. For the same reason the button opens the shop by default instead of the account page.
- `/admin/gift`: words in three languages, two looks, what shows, where the button leads, section on or off, and the rewards. The preview is the store's component fed with the values being typed. One «نشر» lists what changes and publishes everything together (`admin/gift/publish`).
- Sentences with an amount are never typed: `giftCopy` builds them from the loyalty and referral settings, with their minimum amounts when set. Hiding a reward in the section does not switch it off; emptying its fields does.
- The page warns when no gift of that size is in stock, and when customers cannot sign in.
- Words and look live in `gift_section`, with history. Showing or hiding edits `storefront_home` and keeps an unfinished draft of it.
- Lowering the number of stamps now gives the gift to cards that already hold enough; before, such a card could never fill. A gift taken back by a return comes back once the card is full again.

## ADR-124 — The perfume of the day is always a published one
After most of the catalogue was unpublished in one day, the stored picks for the next two days were drafts and «عطر البارح» linked to a missing page. An automatic pick for a coming day is now checked like today's and replaced. A choice of the owner stays stored; while its perfume is a draft the hint for tomorrow is hidden, and on the day itself an automatic pick replaces it. Yesterday's perfume is named only while it is published.

## ADR-125 — Products without stock are shown as sold out, not hidden
Owner: «خلاص صحح وحطهم خالصين في الموقع», about the 128 products moved to draft on 26 December 2026 because they are not available.
- Stock 0 on a published product is the only signal. Card, product page, feeds and structured data already follow it; the wording is now «غير متوفر حاليا» / «Épuisé» / «Sold out».
- What can be bought comes first in the shop, house and category pages whatever the sort, among equally good search results, and among the similar perfumes of a product page. The home shelf shows only what can be bought.
- The product page has no buy button when sold out. The «notify me» button shows only when customers can sign in, because it cannot work before SMS or WhatsApp is connected.
- A sold-out bottle with no small size on sale is not on the decants page, where it read «price soon».
- `scripts/sold-out.ts` finds the products in the audit log, takes their free units out through a stock count and publishes them, in one transaction; without `--apply` it only reports. Units held by orders stay. `--undo` puts the units back in the same lots at the same cost (`reverseCount`) and hides the products again.
- Units with a known purchase cost are posted to shrinkage, like any count; `--undo` reverses it.

## ADR-126 — Found in Google, Bing and AI assistants
Owner: the store should come up when someone asks about the perfumes it sells, also in ChatGPT. Nobody can promise a position; this removes what stood in the way.
- Checked on the live store: robots.txt and the server let in OAI-SearchBot (ChatGPT search), ChatGPT-User, Bingbot, Googlebot, PerplexityBot and Claude's crawlers, and every page is complete without JavaScript.
- IndexNow (`src/server/seo/indexnow.ts`): the worker looks every 15 minutes and sends the product pages whose price, availability or text changed, or that were removed. Live store only. The key is served at `/<key>.txt`.
- «الموقع › بيانات المتجر» takes the Google and Bing verification codes, so no DNS change is needed.
- Sold-out perfumes keep their page: OutOfStock in the structured data and feeds, «(sold out)» in llms.txt, and the house's answers say how many are in stock today.
- Notes saved in English («rosemary», «cherry»…) are shown in the page's language.
- Google Merchant Center does not list Morocco for free listings (checked 2026-12), so the feeds wait; they also fit Meta's catalogue.

## ADR-127 — Product photos on pure white
Owner: «خلي صور العطور كلها بخلفية بيضاء فالواجهات». Most photos were already on white; the cards tinted them beige by multiplying them over a cream frame. Four main photos showed a scene, bottles had different sizes, and sold-out cards showed two photos on top of each other on computers.
- `whiteStudio` (`src/server/media/studio.ts`) makes a square WebP: the empty background pure white, the product centred, 86% of the height or 90% of the width. It never touches the product's own pixels, and gives up on a scene, because cutting one out needs a person to check it.
- The uploaded file is kept. The product points at the copy, `public/products/studio/<original media id>-<hash>.webp`. A photo added in the back office goes through the same step; the message says when its background is not white.
- `scripts/white-photos.ts` does it for the published products (hidden ones are left alone); without `--apply` it only reports, `--undo` puts the earlier photos back except where the owner changed them since. A scene in first place gives way to the product's own white photo, or to the picture in `imports/studio/<address>.webp`, cut from the product's own photo and checked by eye. Scenes stay in the gallery of the product page.
- Cards show one photo; the second one on hover is gone, so nothing extra is downloaded. Sold-out photos are no longer faded; «غير متوفر حاليا» stands where the buy button would be, so nothing covers the bottle.
- Not changed: the moving hero and the scent quiz, which use cut-outs.

## ADR-128 — A lighter first screen, and complete texts in each language
Owner, launch day: strong in search, faults fixed. Measured on a simulated slow phone, same machine: home page 72 before, 81–84 after.
- The moving hero opens on its first bottle, already standing, and the first mist (2.5 s after the pictures are ready, or on a tap) brings the second. Before, it loaded the last and the first bottle and changed at once, which made the main picture late. Scenes with ingredients or on a pale wall open as before.
- Side pictures load with their bottle, not all at the start; the «not found» page's logo is no longer fetched by every page; the quiz pictures are small copies.
- Houses' finer notes («Tabac cubain», «Oud blanc») are said in the page's language and count as their plain note for similarity. The Arabic saved with a note is kept.
- `catalogueText`: a product with no description in the page's language gets sentences made from its kind, house, size and declared notes. It stands in for «coming soon» reminders, and English pages no longer show the French text.
- House pages say how many perfumes are for men, women and both (only when every perfume has its kind) and which notes come up most; when all are sold out they say so.

## ADR-129 — «اسألنا» answers from the shop's own rules, without an AI key
Owner: «راجع اسالنا لانها كلها مشاكل مو شغالة منطقية». Without a key it searched the whole sentence as a product name, so delivery, returns, decants, gifts and Darija in Latin letters ended in «ما لقيتش عطر مطابق».
- `src/lib/ask` is a pure function: sentence, talk so far and today's facts in; answer, perfumes, links and next questions out. `src/server/ai/ask-data.ts` reads the facts for every question: prices with today's offer, stock, decants, delivery zones, payment, the owner's returns page and contact settings.
- Only what can be bought is recommended. A named perfume that is sold out is said to be sold out, with close ones in stock. A condition that nothing meets is named, never dropped silently.
- What the shop has not documented (hours of wear, alcohol, an address, the notes of another house's perfume) is answered with «we don't have that» and the real contact. A perfume without a stated gender is shown as such.
- Similar to a known perfume: only from the references the owner enters in the scent-twin pages.
- With a key, only a choice of perfume or an unclear question goes to the model, which also gets the answer above; facts and complaints stay with the rules.
- On phones the chat fills the screen above the keyboard. The talk is kept in the tab while a perfume is opened.

## ADR-130 — The store editor: every word, picture, menu entry and section from the panel
Owner: «في اشياء كثيرة ما اقدر اتحكم فيها من لوحة التحكم». Section titles, buttons, the header menu, the footer and several pictures were written in the code.
- `src/lib/site-copy.ts` lists every editable text with its default in ar, fr and en. Only what the owner changes is stored (in `storefront_home`); an empty field shows the default, so an untouched store renders as before.
- The editor shows the real store in an iframe (`?draft=1&edit=1`, signed-in cms.edit staff only). A press on a part opens its fields. Store pages may therefore be framed by the same origin; every other page stays `DENY`.
- Changes save themselves to the draft. Publishing and restoring take two presses. A draft can be discarded, the last 8 versions restored, and the first look put back as a draft.
- Own menu links: at most five, site paths or https only, never the back office or the API. Pictures only from our own library.
- Stories can be hidden or removed and redirects removed (cms.publish, audited). Theme colours and pictures are picked by eye instead of typed as codes and ids.

## ADR-131 — The back office gets a side menu (replaces the top bar of ADR-048)
Owner: «الشكل مو عاجبني». Five daily pages stand first (home, orders, perfumes, stock, store); the others are in groups that open on press. On phones the same pages are a bottom bar with «المزيد».
- Two colour sets, chosen in «حسابي» and kept in a cookie for that device: black menu, or white menu with green.
- The home page opens with what needs doing today: sales, orders to confirm, orders to ship, perfumes running out.
- Table columns given by database name are shown in Arabic.

## ADR-132 — The live panel (replaces the side menu and the two colour sets of ADR-131)
Owner: «اريد شيئ غير المتداول شيئ خاص بي فيه حركات تساعدني بكل شيء». They approved the prototype («حلو كمل»), so it is built on the real services.
- The perfume in hand fills the page: its campaign photo (`public/hero-motion`, matched by house and name in `src/lib/scenes.ts`) gives the page colour `--t` and the button colour `--a`. A perfume with a photo on white stands on a wall of its own accent colour. White text stays readable on both (tested).
- «اليوم» (`/admin`) is a pile of real jobs, one at a time: orders to confirm (longest wait first), perfumes that sell and run out, orders to send, then the other tasks of the briefing. Swipe right = done, left = later. The figures moved to `/admin/numbers`.
- «الطلبات» is a road of four stops. A backward drag is refused with the reason, because the order service has no way back. Sending an order asks for each perfume to be checked and for the tracking number, then runs confirm, pick, pack and ship; a refused step can be continued.
- «العطور» is a wall; a tile grows into the perfume with its price, stock, visibility and «عطر الغد». Stock only goes up here (with the purchase price, for the profit); it goes down by the stock count, as before.
- «رجّعها»: a quick change waits five seconds in the browser before it is sent, because a confirmation or a price cannot be undone on the server. A new change, another page, another app or closing the tab sends the waiting one at once.
- «قول شنو بغيتي» finds perfumes, customers, cities, order numbers and pages; a name followed by a number is a new price.
- `src/server/backoffice/live.ts` only reads. Every change uses the existing routes, permissions and audit. `admin/inventory/receive` now checks `inventory.receive` or `inventory.adjust` itself; before, only the button was hidden.
- The full lists stay at `/admin/orders?view=list` and `/admin/catalog?view=list`; every other page is a white sheet over the same photo. With reduced motion nothing moves and every movement has a button.

## ADR-133 — Pictures in the new-perfume form, and a menu in the owner's words
- **New perfume:** one question at a time (photo, name, price, description, publish) while the perfume takes shape beside it; the page takes its colour from the photo, and that colour is saved as the product's accent. Nothing is written until the last step: the draft is created, up to 8 pictures are attached one by one so the first stays the main one, then it is published if asked. If a picture fails, the draft stays hidden and the page says which one to add again. The SKU code is written from the house, name and size, with a number added if it is taken. Server rules are unchanged.
- **«المزيد»:** the five daily pages are pictures with what is waiting behind them; every other page has one line that says what is inside. `NAV` holds the name, the line and other words (old names, French) that the command box also finds. Page titles use the same names as the menu.

## ADR-134 — The till: photos, a counter and real money (replaces the look of ADR-053)
- The perfumes are photo tiles in their own colours; a tapped photo jumps on the counter, where quantity, price, promotions and shortages stand under it.
- Cash is typed or tapped as dirham notes and coins; the change is shown as the notes and coins to give back. Centimes stay in the written amount.
- Everything the till did stays: customer and points, codes, discount with approval, waiting customers, split payment, returns, drawer, day report, offline basket and the keys F2, F8, F9. Prices, stock and totals still come from the server only.
- The other design tried (a menu made of bottles on a shelf) was turned down by the owner.

## ADR-135 — The gift tombola
Owner: every order over 1000 MAD, and every customer's first order, gets three closed boxes to choose from; the gifts are a surprise and the same three for both. They approved the prototype («نزلها»).
- **When:** the boxes open on the order page, after the order is confirmed, because the phone number is what tells a first order (none before that was not cancelled or refused). The amount is after discounts, without delivery, and must be above the limit. Web orders only, one pick per order.
- **What the browser knows:** the boxes are filled and shuffled on the server when the order is placed (`tombola_draws`) and are never sent. Opening a box adds a free `gift` line, reserves its stock, and cannot be done twice. A gift that ran out is replaced by another of the three; with none left, nothing is promised.
- **Never opened:** a box is opened by the store when preparing starts, so the gift is in the picking list; «خرّج الطلب» shows it and asks for it to be checked before packing.
- **«الطومبولا»** (`/admin/tombola`): on or off, first orders, the amount, and the three gifts from the real stock. It is off until three gifts are chosen. Settings are versioned like the others (`tombola`).
- **The opening, 2026-12-30** (owner: «شكلها مو حلو اضف لها حركات وشيل خلفية العطر»): the boxes drop in, the chosen one comes to the middle, shakes and opens, and the whole bottle rises out in light and gold paper. The bottle is a cut-out by product address (`public/gifts`, then `public/home-quiz/bottles`, then `public/hero`; made with `scripts/home-quiz/cutouts.py`). A gift without one keeps its photo, in a round gold frame. With reduced motion the last picture shows at once.
- **2026-12-30** (owner: «الطنبلة لي سوينا ما بتطلع في السلة», «مو موجود مكان الطمبلة في لوحة التحكم»): it was still off. The page is now under «المتجر» and linked from the store page. Decants poured with the order (no stock of their own) can be chosen as gifts, and the page says so when all three gifts have run out. `scripts/tombola-gifts.ts` switches it on with three named decants.
- **Law 31-08:** a gift with a sale must be a small object, a sample or the same product (art. 56), and an advertising lottery needs written rules filed with the administration and a list of the prizes with their value (art. 60–64). The store shows the conditions with the gifts and their value; the filing is the owner's to do.

## ADR-136 — The back office and the till go back to the look of 26 December (replaces the looks of ADR-131, ADR-132 and ADR-134)
Owner: «رجع التصميم لي كان قبل يومين», confirmed on a screenshot («اي هذا»).
- Back as they were: the menu across the top in groups (ADR-048), the home page with the large icons, today's priorities and the figures, the orders and catalogue lists, and the till of ADR-053. Their styles are in `globals.css` again.
- Removed: the live panel (road, wall, cards, command box), its read-only server module and `/admin/numbers` (the figures are on the home page), and the photo till with its notes and coins.
- Kept, in this look (`admin.css`): the new-perfume form with pictures (ADR-133), the store editor (ADR-130), the tombola page (ADR-135), colour and picture fields, and every server rule added since (a tracking number is used once, receiving stock checks the permission of the branch, a perfume name is unique in its house).
- The packing list has a button on each line, for a store without a scanner. A tombola gift is a line like the others and must be put in the box before packing.

## ADR-137 — Nothing on the store that cannot answer yet
Owner sent an 18-point checklist for the live store. What it found:
- Customers sign in with a code sent by SMS or WhatsApp, and neither is connected. Until one is, the account page says that no account is needed and gives order tracking and WhatsApp; the favourites button, the Flash reminder and «sign in to save your taste» are hidden, as the back-in-stock alert already was. All come back by themselves when a sender is connected (`signInReady`).
- The partner form listed its business types in French on the English page.
- Three spelling mistakes in the catalogue are corrected by migrations `0018_name_typos`, `0019_description_typos` and `0020_picture_text_typos` (exact text, links unchanged).

## ADR-138 — The orders board and the perfume wall, in the look of the back office
Owner: «حافظ على نفس لوحة التحكم غير بس هدول», with the two pages of ADR-132 on screenshots, then «لازم يكون متناسق مع تصميم لوحة التحكم». The panel of ADR-136 stays as it is; only these two pages come back, in its colours, type, cards and buttons (`src/app/boards.css`).
- `/admin/orders` opens on four columns (new, confirmed, on the way, delivered in the last 14 days). An order moves by its button or by dragging its photo. «خرّج الطلب» asks for each perfume to be checked and for the tracking number, then runs confirm, pick, pack and ship; a gift that joins while packing must be checked too. A search, a filter or one order still opens the list (`?view=list`).
- `/admin/catalog` opens on the photo wall: best sellers, running out or price, and one house. A perfume opens over the page with its price, stock, visibility and «عطر الغد». The rows and every other tool are at `?view=list` and the tabs, as before.
- Quick changes wait five seconds with «رجّعها» (`Desk`, around every page so a change is not lost by going to another one). Leaving the site or the tab sends the waiting one at once.
- `src/server/backoffice/boards.ts` only reads. Every change uses the existing routes, permissions and audit. The live photo page, the pile of jobs and the command box of ADR-132 stay removed.

## ADR-139 — Colours the owner can change
Owner: «عايز اغير الوان اللوحة بس اعطني اختيارات», then «خليهم ي4 واغير بينهم».
- Emerald (first), navy, burgundy and black, each with gold; the cream look of ADR-136 stays as a fifth. «الألوان» in the top bar changes the page at once. The choice is kept in a cookie (`arzen_tone`) for that device, and the till follows it. The layout is the same in all of them.
- The styles stay written in cream. `scripts/admin-tones.ts` reads them and writes `src/app/tones.generated.css`: each colour that a back-office or till page uses becomes a variable with one value for each set. The store never loads it. A test fails when a colour was changed and the script was not run again. What is more than a colour (bar, full buttons, dark set) is in `src/app/tone.css`.
- Red and green keep their meaning in every set. Printing is always dark on white.
- On phones the top bar no longer blurs what is behind it: the blur made the bar cut off the menus that open under it.

## ADR-140 — The wall does everything the list does
Owner, with a picture of the catalogue list: add what this one offers to the wall.
- The wall has the tabs of the catalogue, the search (name, house, code) and the counted filters and houses of the list, with the same rules. On each photo: size, price (press to change), stock and an eye to show or hide.
- An open perfume has the eight tools of the list. They are the same server panes, routes and permissions; the address holds the perfume and the tool (`?p=…&pane=…`), so links from other pages open the wall.
- The list stays at `?view=list`.
- The buttons under each photo of a perfume («خليها الرئيسية», «حيد الصورة») were cut off by the frame; they show now.

## ADR-141 — The perfume's own ingredients behind the bottle in the home hero
Owner chose the fifth of six moving grounds, then: «مكونات العطر تكون خاصة بكل عطر», «لا تركبها على لوحة التحكم», «ركبها بس فالواجهة الرئيسية», «وضبط القوس اللي فوق العطر».
- The spray hero of the home page stands on emerald, and up to six ingredients of the bottle on show rise slowly behind it. They are read from the notes recorded on that product (`HeroOffer.notes`), so changing the notes changes the hero. A note without a photo is left out; nothing the perfume does not declare is ever shown. No other page and no part of the back office changes.
- The bottles are cut out of the campaign photos in the same square (`public/hero-cut`, `scripts/hero-cut.py`), and their place in it is measured (`src/lib/hero-cut.ts`). The movement is CSS transforms; only the perfume on show, the last and the next are in the page. With reduced motion everything stands still.
- The arch is 1.2 bottles high, centred on the bottle, and its point starts under the header. The bottle is about a tenth smaller to leave that room (`HeroMotion`, `HeroEarly` and `HeroBuy.css` hold the same number).
- Owner, on a picture of the approved ground: «خلفية هيك بدون الرسوم الاسلامية». The zellij on the wall (ADR-117) is gone, in the campaign scenes too. The arch stays.
- «الخلفية نفس الصورة بالضبط»: the wall's colours, the warm light, and the place, size and speed of the pieces are those of the preview the owner sent back, at the moment of that picture.
- «وضبط الرشة تكون تبين كانها رشة واقعية»: the mist is one press of an atomiser: a narrow, fast cone of fine droplets, then a torn cloud that thins and clears. No glow and no glitter.
- «خلي الرشة تكون من هذا المكان», on a video of a click: the spray starts by itself just under the menu, beside the headline, and flies to the bottle (mirrored in French and English). A click still sprays from the pointer.
- «الخلفية ورا القرعة» in the store editor goes back to the campaign scenes (`hero.ground: photo`).

## ADR-142 — Full control of the orders that are not confirmed
Owner: «الطلبات لازم يكون عدم التاكيد ولازم اقدر امسح الطلبات الغير ماكدة مع التحكم الكامل بكل الطلبات».
- «ما تأكدش» sets an order aside at the bottom of the first column, and brings a confirmed one back there as long as packing has not started. Its stock stays held. It no longer counts as new or late.
- «ما جاوبش» counts the calls and keeps the time of the last one.
- «امسح» works on an order that never went out: unconfirmed or cancelled, and with no payment recorded. An open one is cancelled first, so its stock, points, credit and coupon come back. The row is only hidden (`deleted_at`): order numbers, history and audit are never erased, and it is listed under «الممسوحة».
- A parcel that went out is part of stock and accounts, so it is corrected with refusal or return, never deleted.
- The name, phone and address can be corrected until the parcel leaves. Prices and the delivery fee do not change with them.
- The list confirms, sets aside or deletes many orders at once, one usual call for each. Its search now finds names; before, a name matched every order that had a phone.
- Owner: «ضف لينك الاتصال واتساب مباشرة». Every order, on the board, in the list and when open, has «اتصل» and «واتساب» for staff who may see the phone. WhatsApp opens on that customer; for an order that waits for a yes the message is already written (perfumes, total, address) and is sent only when staff press send.

## ADR-143 — Help with confirming orders
Owner chose four ideas: the confirmation link, a WhatsApp button after checkout, a message for a call nobody answered, and «عيط دابا».
- The WhatsApp message of an order that waits holds a link where the customer confirms or cancels (`/order/<tracking>?c=<code>`). The code is given only to staff who may see the phone, and sent to that number, so a yes from it means the number is real. The tracking link that the visitor gets after checkout can never confirm. Opening the link changes nothing (WhatsApp opens links for its preview); an answer needs a press, and a cancel needs two.
- The order page offers «أكّد طلبك على واتساب الآن» with the order number written. The shop receives the message and a person confirms.
- After «ما جاوبش» the written message says that we called. The next call is set by itself, in Morocco time: two hours later, then 19:00, then the next day at 11:00, never before 9:00 or after 21:00.
- «عيط دابا» (`/admin/orders?view=calls`) lists who to call now, then the later ones with their time. An open board tells when the time of a call comes. Nothing is sent by itself: no provider is connected.

## ADR-144 — No cookie question when the store opens
Owner: «اول ما تفتح الموقع بتطلع رسالة شيلها».
- The question about measuring visits is gone in the three languages. Nobody is counted as having accepted: without the `arzen_consent` cookie nothing is recorded, as before (`analytics.parseConsent`).
- Visitors who accepted earlier are still measured until their cookie ends (180 days). So the visit funnel and the speed figures in the reports dry up. Orders, sales and stock do not depend on them.

## ADR-145 — The owner's 18-point security check
The owner asked (31 December 2026) for 18 points to be checked in order and repaired. What changed and why:
- **Who may do what.** A role is given only by an owner, or by someone who holds all of its permissions in every branch; only an owner
  touches an owner's account. The settings, the flash preview (it shows cost) and the draw check now ask for their permission like every
  other management request. A wholesale price answer no longer carries the store's purchase cost.
- **Which store this is** (`core/env.ts`). An address without `APP_ENV`, or with a mistyped one, counts as the live store. Before, it
  counted as a trial and showed the sign-in code on the page.
- **Tries.** Counted by address and by account, never by a cookie the visitor can delete: the assistant (with a daily ceiling on paid
  answers), sign-in codes, order tracking, the manager's PIN at the till, two-step codes (each works once), forms.
- **Requests** (`http/guard.ts`). Another site, or a page with no address, is refused; bodies are cut at 64 KB for visitors and 9 MB for
  the back office. Uploads skip the proxy: Next cut them at 10 MB there, so a longer video arrived broken.
- **Content-Security-Policy** (`lib/csp.ts`). Scripts need the nonce of the request. Style attributes stay allowed. The store may be framed
  by itself only, because the store editor shows it; the back office, the till and the partner area by nobody.
- **Database** (`deploy/oracle/app-role.sql`). The site signs in with `arzen_app`, which reads and writes rows and cannot change tables or
  switch off the triggers that protect the audit trail and the journal. The owner of the tables is used only while updating, from a file
  only root can read. After a restore, run `arzen-update` once: it gives the account its rights again. CI runs the tests as this account.
- **Kept on purpose.** Our own session layer over argon2 and otpauth (replacing it would sign everyone out and change every page); two-step
  sign-in stays optional (ADR-049).

## ADR-146 — The price of each perfume, at the till only
Owner: «نقطة البيع خلي فيها التحكم فسعر كل عطر», then «لا غير في نقطة البيع».
- A basket line shows its price as a button. The new price of one piece holds for that sale only: `skus.price_minor` is never written, so the website and the next sale keep the catalogue price.
- The owner and whoever holds `pos.discount.override` set any price. A cashier may lower one within their discount limit and not under the minimum margin; more than that, or a higher price, needs a manager's email and PIN. The cut counts together with the manual discount.
- A changed price is final: automatic offers, coupons and Flash skip that line. A manual discount and points still apply to it when asked for.
- `pos/quote` and `pos/sell` take `unitPriceMinor` on a line; the website's cart and checkout do not, and the engine ignores it outside the till. Each change is in the audit log (`pos.price_change`) with the price before and after. The receipt, returns, commission and accounts use the price paid.
- The manager's sign-off box stays open until the sale ends; it used to close after the first digit of the PIN.

## ADR-147 — The till receipt as a PDF
Owner, with a picture of the receipt on the till: «اريد الفاتورة تطلع pdf نفس شكل».
- «فاتورة PDF» on the page after a sale gives one page of exactly the receipt's size: same card, logo, fonts, colours and torn edge. On a phone it opens the share sheet (save, WhatsApp, print); on a computer it downloads `ARZEN-<number>.pdf`.
- The browser paints it from the receipt on the page (`lib/receipt-pdf.ts`), so there is one design to maintain. No new dependency, no server work, and the receipt goes nowhere. The page is a picture: its text cannot be selected.
- «طباعة الفاتورة» is unchanged and stays the way to print on the 80 mm roll.

## ADR-148 — One switch for all decants
Owner: «خلي التقسيمات معطلة حاليا ما تظهر لا في المحل ولا الموقع». «الكتالوج» ← «التقسيمات» has one button that takes every decant out of the website and the till and back (`catalog.setDecantsShown`; `scripts/decants-shown.ts on|off` from the server). It uses the SKUs' web and till flags, which the cart, the prices, the till and every store page already follow; prices, sizes and stock rules are kept. The decants taken out are remembered in config `decants.hidden`, so one the owner had hidden by hand stays hidden afterwards. Decants in open carts are removed, because a cart with a product that is no longer sold cannot be opened. The stamp-card and tombola gifts are not sales and are not changed by the switch.

## ADR-149 — Adding one perfume from a house's page to the live store
Owner sent three more Laverne links, «ضفهم», same rules as ADR-112: Little Garden for Him with five 5 ml bottles (85 SAR × 2 = 170 MAD) and with five 10 ml bottles (59 SAR × 2 = 118 MAD; a reduced price, and sold out at Laverne on 2 January 2027). The third is the Daily Box for Him, six 10 ml bottles (75 SAR × 2 = 150 MAD, also reduced and sold out there). The sizes are in the names. `import-brand-folder.ts <dir> --only <SKU code> --no-stock` adds that product alone. The full import must not be run again on the live store: Laverne's manifest is a whole catalogue (`replace`), so it would hide perfumes the owner added in the back office and put back photos changed since. Without a stock count the new product shows as sold out (ADR-125) until the owner enters one.

## ADR-150 — The wholesale invoice at the till
Owner: «زيد في نقطة البيع مكان اطلع منه فاتورة للبيع بالجملة يكون في صورة واسم العطر مع امكانية التعديل على سعر العطر».
- «فاتورة الجملة» in the till's top bar: pick perfumes (or start from the basket), set the quantity and the price of each, and get an A4 PDF with each perfume's photo, name, size, quantity, unit price and total, over as many pages as needed. Buyer's name and phone are optional and are not stored.
- The invoice is a document. It moves no stock or money, and never writes a catalogue price. «دوزها للبيع» puts its lines and prices in the basket, where the normal sale (ADR-146 rules) records them; the sale keeps its own receipt number. So that a wholesale basket fits, the till accepts 100 lines of 1,000 pieces (it was 40 of 50); the website's limits are unchanged.
- Shown only to those who may set any price (`pos.discount.override`: owner and managers), so a cashier cannot hand out an ARZEN invoice at a price they could not sell at.
- The draft (perfumes, quantities, prices, number) stays on the device until «فاتورة جديدة»; issued invoices are not kept on the server. Numbers are `GR-<date>-<5 characters>`, unique but not a legal sequence.
- Painted in the browser by the same code as the receipt (`lib/receipt-pdf.ts`), one picture a page. No migration, dependency or setting.
- The owner then asked for a nicer look («خلي الفاتورة بتصميم حلو»): ARZEN's emerald and gold, the customer in a card of their own, photos in gold-edged frames. The colours are fixed and do not follow the till's colour set.

## ADR-151 — The count of each perfume, up and down where the perfume is
Owner: «في قسم اضافة العطور اريد التحكم في عدد كل عطر ازيد وانقص الكمية». Until now «+» was inside the perfume and asked for the purchase cost, and going down meant a whole stock count.
- «−», the number and «+» are on each photo of the wall, in the opened perfume, in «المخزون» (each size at each branch) and, as «شحال عندك منو؟», in the form for a new perfume. On the wall presses add up for five seconds with «رجّعها», then go out as one movement.
- `inventory.changeStock` (`POST admin/inventory/change`) takes a difference, not a total, so a sale made in the meantime is kept. It never goes under what customers have reserved. Every change is a movement with its author (`quick_count`) and is in the audit log.
- Up needs `inventory.receive` or `inventory.adjust`; down needs `inventory.adjust` or `inventory.count.approve`, as a stock count does.
- The purchase cost is no longer asked for: the last known one is used, and without one the units are at 0 and wait under «ثمن الشراء الناقص». Goods at a new cost still go through «دخّل سلعة».
- Going down corrects an entry: units entered by hand leave first, the newest first, with no line in the accounts, because entering them made none. Units from a supplier's invoice or the lab are posted as a loss. Broken or lost bottles that must show as a loss go through «الجرد».
- The order of the wall does not change while counts are edited, so a perfume does not move away from under the finger.

## ADR-152 — The till on a phone, and what is in stock first
Owner: «راجع نقطة البيع في الهاتف فيها مشكل», then «وخلي العطور المتوفرة هي التي تظهر بالاول في نقطة البيع».
- On a phone (780 px and less) the perfumes and the basket are two full screens. A bar fixed at the bottom shows the pieces and the total and opens the basket; «زيد عطور أخرى» goes back to the same place in the list. Before, the basket was under a list that scrolled inside the page.
- After each tap the till puts the cursor in the search box for the next scan. On a phone that opens the keyboard over the perfumes, so there it is closed instead. Tablets and computers keep the scanner behaviour.
- The top buttons have their names under them, and a basket line has its full name on a row of its own.
- `pos.search` (till and wholesale invoice) lists a scanned code first, then what this branch can sell, then the sold out, each in the order of before. The shelf is read again after a sale.
- Then «وفي فاتورة الجملة خلي بس العطور المتوفرة هي التي تظهر»: the wholesale invoice offers only what this branch has in stock, and a scanned code that is sold out says so instead of being added. Perfumes already on a draft stay, with the warning about the count.
