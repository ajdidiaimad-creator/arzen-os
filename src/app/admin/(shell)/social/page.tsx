import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import * as contests from '@/server/social/contests';
import { Act, Btn } from '@/components/admin/Act';
import { Table, Section, Tabs, mad, dt } from '@/components/admin/ui';
import { AiChat } from '@/components/admin/AiChat';

export default async function Social({ searchParams }: { searchParams: Promise<{ tab?: string; c?: string }> }) {
  const { actor, sql } = await requireStaff('marketing.view');
  const sp = await searchParams;
  const tab = sp.tab ?? 'calendar';
  const accounts = await sql`SELECT a.*, ic.status AS conn FROM social_accounts a LEFT JOIN integration_connections ic ON ic.provider = a.platform ORDER BY a.id`;
  const manage = can(actor, 'marketing.manage'), approve = can(actor, 'marketing.approve');
  return (
    <>
      <h1>إنستغرام وتيك توك</h1>
      <div className="row" style={{ marginBottom: 10 }}>{accounts.map((a) => <span key={a.id} className="status">{a.platform} @{a.handle}: {a.conn === 'connected' ? 'مربوط (نشر تلقائي بعد الموافقة)' : 'يحتاج ربطًا — نشر يدوي'}</span>)}</div>
      <Tabs base="/admin/social" current={tab} tabs={[['calendar', 'التقويم والمنشورات'], ['ideas', 'أفكار AI'], ['contests', 'المسابقات'], ['ads', 'الإعلانات'], ['inbox', 'الوارد'], ['links', 'روابط UTM']]} />
      {tab === 'calendar' && <Posts sql={sql} accounts={accounts} manage={manage} approve={approve} />}
      {tab === 'ideas' && can(actor, 'ai.use') && <AiChat surface="marketing" suggestions={['اقترح 3 أفكار ريلز لهذا الأسبوع بمنتجات متوفرة', 'اكتب hook بالدارجة لعرض Flash ديال غدا', 'شنو العطر اللي خاصنا نديرو عليه محتوى (مخزون كبير ومبيعات قليلة)؟']} />}
      {tab === 'contests' && <Contests sql={sql} manage={manage} approve={approve} sel={sp.c} />}
      {tab === 'ads' && <Ads sql={sql} manage={manage} approve={approve} />}
      {tab === 'inbox' && <Inbox actor={actor} sql={sql} manage={manage} />}
      {tab === 'links' && <Section title="روابط تتبع UTM / QR (لكل منشور ومؤثر وحملة)">
        {manage && <Act route="admin/links" label="إنشاء رابط" fields={[{ name: 'targetPath', label: 'الصفحة', required: true, def: '/flash' }, { name: 'source', label: 'المصدر', required: true, def: 'instagram' }, { name: 'medium', label: 'الوسيط', required: true, def: 'social' }, { name: 'campaign', label: 'الحملة', required: true }, { name: 'partnerId', label: 'شريك/مؤثر (رقم)', type: 'number' }]} />}
        <Table rows={(await sql`SELECT * FROM utm_links ORDER BY id DESC LIMIT 200`) as any[]} cols={[['الرابط', (l) => <code dir="ltr">/go/{l.code}</code>], 'target_path', 'utm_source', 'utm_medium', 'utm_campaign', 'clicks', ['أنشئ', (l) => dt(l.created_at)]]} />
      </Section>}
    </>
  );
}
async function Posts({ sql, accounts, manage, approve }: any) {
  const rows = await sql`SELECT p.*, a.platform, a.handle FROM posts p JOIN social_accounts a ON a.id = p.social_account_id ORDER BY COALESCE(p.scheduled_at, p.created_at) DESC LIMIT 100`;
  return (
    <Section title="المنشورات (مسودة ← مراجعة ← موافقة ← نشر بمعرّف المنصة أو نشر يدوي موثق)">
      {manage && <Act route="admin/posts" label="إنشاء مسودة" fields={[{ name: 'socialAccountId', label: 'الحساب', type: 'select', options: accounts.map((a: any) => [Number(a.id), `${a.platform} @${a.handle}`]), required: true },
        { name: 'format', label: 'الشكل', type: 'select', options: [['post', 'منشور'], ['reel', 'ريل'], ['story', 'ستوري'], ['video', 'فيديو'], ['carousel', 'كاروسيل'], ['live_reminder', 'تذكير بث']], required: true },
        { name: 'caption', label: 'النص', type: 'textarea', required: true }, { name: 'hashtags', label: 'الهاشتاغات', type: 'list' }, { name: 'mediaIds', label: 'أرقام الوسائط', type: 'idlist' }, { name: 'scheduledAt', label: 'الموعد (توقيت المغرب)', type: 'datetime' }, { name: 'targetPath', label: 'صفحة الرابط (UTM)', def: '/flash' }]} />}
      {manage && <Act route="admin/social/account" label="إضافة حساب" kind="ghost" fields={[{ name: 'platform', label: 'المنصة', type: 'select', options: ['instagram', 'tiktok', 'facebook', 'youtube', 'snapchat'], required: true }, { name: 'handle', label: 'المعرف', required: true }, { name: 'url', label: 'الرابط' }]} />}
      <Table rows={rows as any[]} cols={[['الحساب', (p) => `${p.platform} @${p.handle}`], 'format', ['النص', (p) => <span style={{ fontSize: 13 }}>{String(p.caption).slice(0, 100)}</span>], ['الموعد', (p) => dt(p.scheduled_at)], 'status', ['المعرّف/الرابط', (p) => p.permalink ? <a href={p.permalink} target="_blank" rel="noopener noreferrer">{p.platform_post_id ?? 'رابط'}</a> : p.error ?? '—'],
        ['', (p) => <div className="stack" style={{ gap: 4 }}>
          {p.status === 'draft' && manage && <Btn route="admin/posts/submit" fixed={{ id: Number(p.id) }} label="للمراجعة" kind="outline" />}
          {p.status === 'review' && approve && <Btn route="admin/posts/approve" fixed={{ id: Number(p.id) }} label="موافقة" />}
          {['approved', 'scheduled', 'failed'].includes(p.status) && approve && <Btn route="admin/posts/publish" fixed={{ id: Number(p.id) }} label="نشر الآن" confirm="نشر على الحساب الحقيقي" />}
          {['approved', 'scheduled', 'failed', 'manual_required'].includes(p.status) && manage && <Act route="admin/posts/manual" fixed={{ id: Number(p.id) }} label="نُشر يدويًا" kind="ghost" inline fields={[{ name: 'url', label: 'رابط المنشور', required: true, placeholder: 'https://instagram.com/p/…' }]} />}
        </div>]]} />
    </Section>
  );
}
async function Contests({ sql, manage, approve, sel }: any) {
  const rows = await sql`SELECT c.*, (SELECT COUNT(*) FROM contest_entries e WHERE e.contest_id = c.id AND e.eligible) AS entries, d.seed, d.eligible_list_hash, d.winner_entry_ids, d.approved_by FROM contests c LEFT JOIN contest_draws d ON d.contest_id = c.id ORDER BY c.id DESC LIMIT 50`;
  const skus = await sql`SELECT id, code FROM skus WHERE status = 'active' ORDER BY code LIMIT 1000`;
  const winners = sel ? await sql`SELECT e.platform, e.handle FROM contest_entries e JOIN contest_draws d ON d.contest_id = e.contest_id WHERE e.contest_id = ${Number(sel)} AND e.id = ANY(d.winner_entry_ids)` : [];
  return (
    <Section title="المسابقات (سحب عشوائي قابل للتدقيق، موافقة المالك قبل الإعلان، الجائزة من المخزون)">
      {manage && <Act route="admin/contests" label="إنشاء مسابقة" fields={[{ name: 'title', label: 'العنوان', required: true }, { name: 'prizeSkuId', label: 'الجائزة', type: 'select', options: skus.map((s: any) => [Number(s.id), s.code]) }, { name: 'winnersCount', label: 'عدد الفائزين', type: 'number', def: 1, required: true },
        { name: 'startsAt', label: 'البداية', type: 'datetime', required: true }, { name: 'endsAt', label: 'النهاية', type: 'datetime', required: true }, { name: 'platforms', label: 'المنصات', type: 'list', def: 'instagram' }, { name: 'budgetMinor', label: 'الميزانية', type: 'money' },
        { name: 'rulesAr', label: 'الشروط وطريقة الاختيار (تُنشر للمشاركين)', type: 'textarea', required: true }, { name: 'eligibility', label: 'الأهلية', type: 'json', def: { min_age: 18, country: 'MA' } }]} />}
      <Table rows={rows as any[]} cols={[['المسابقة', (c) => <a href={`?tab=contests&c=${c.id}`}>{c.title}</a>], 'status', ['المشاركات', (c) => Number(c.entries)], ['من', (c) => dt(c.starts_at)], ['إلى', (c) => dt(c.ends_at)], ['السحب', (c) => c.seed ? <code dir="ltr" style={{ fontSize: 10 }}>seed {String(c.seed).slice(0, 8)}… list {String(c.eligible_list_hash).slice(0, 8)}…</code> : '—'],
        ['', (c) => <div className="stack" style={{ gap: 4 }}>
          {c.status === 'draft' && approve && <Btn route="admin/contests/status" fixed={{ id: Number(c.id), status: 'scheduled' }} label="اعتماد (يحجز الجائزة)" />}
          {c.status === 'scheduled' && manage && <Btn route="admin/contests/status" fixed={{ id: Number(c.id), status: 'open' }} label="فتح المشاركة" kind="outline" />}
          {['open', 'scheduled'].includes(c.status) && manage && <Act route="admin/contests/import" fixed={{ id: Number(c.id) }} label="استيراد مشاركات" kind="ghost" fields={[{ name: 'csv', label: 'platform,handle لكل سطر', type: 'textarea', required: true }]} />}
          {c.status === 'open' && manage && <Btn route="admin/contests/status" fixed={{ id: Number(c.id), status: 'closed' }} label="إغلاق المشاركة" kind="outline" />}
          {c.status === 'closed' && manage && <Btn route="admin/contests/draw" fixed={{ id: Number(c.id) }} label="سحب الفائز" confirm="السحب نهائي ومسجل" />}
          {c.seed && <Btn route="admin/contests/verify" fixed={{ id: Number(c.id) }} label="تحقق من السحب" kind="ghost" />}
          {c.status === 'drawn' && approve && <Btn route="admin/contests/approve" fixed={{ id: Number(c.id) }} label="اعتماد النتيجة" />}
          {c.status === 'announced' && approve && <Btn route="admin/contests/fulfil" fixed={{ id: Number(c.id) }} label="تسليم الجوائز" confirm="إخراج الجائزة من المخزون وتسجيل تكلفتها" />}
        </div>]]} />
      {winners.length > 0 && <div className="alert alert-ok">الفائزون: {winners.map((w: any) => `${w.platform} @${w.handle}`).join('، ')}</div>}
    </Section>
  );
}
async function Ads({ sql, manage, approve }: any) {
  const rows = await sql`SELECT c.*, (SELECT COALESCE(SUM(spend_minor),0) FROM ad_metrics m WHERE m.utm_campaign = c.utm_campaign) AS spend FROM campaigns c WHERE c.kind = 'ads' ORDER BY c.id DESC LIMIT 50`;
  const metrics = await sql`SELECT platform, day, SUM(spend_minor) AS spend, SUM(clicks) AS clicks FROM ad_metrics GROUP BY platform, day ORDER BY day DESC LIMIT 60`;
  return (
    <Section title="الإعلانات (لا إنفاق دون موافقتك على المبلغ بالضبط)">
      {manage && <Act route="admin/ads" label="إنشاء حملة إعلانية (مسودة)" fields={[{ name: 'name', label: 'الاسم', required: true }, { name: 'budgetMinor', label: 'الميزانية الإجمالية', type: 'money', required: true }, { name: 'dailyCapMinor', label: 'الحد اليومي', type: 'money' }, { name: 'startsAt', label: 'البداية', type: 'datetime', required: true }, { name: 'endsAt', label: 'النهاية', type: 'datetime', required: true }, { name: 'notes', label: 'ملاحظات', type: 'textarea' }]} />}
      <Table rows={rows as any[]} cols={['name', 'status', ['الميزانية', (c) => mad(c.budget_minor)], ['الحد اليومي', (c) => mad(c.daily_cap_minor)], ['المصروف المستورد', (c) => mad(c.spend)], 'utm_campaign',
        ['', (c) => c.status === 'draft' && approve ? <Act route="admin/ads/approve" fixed={{ id: Number(c.id) }} label="اعتماد الميزانية" inline confirm="الموافقة على الإنفاق" fields={[{ name: 'confirmBudgetMinor', label: 'أعد كتابة الميزانية بالدرهم', type: 'money', required: true, placeholder: 'الميزانية' }]} /> : null]]} />
      {manage && <Act route="admin/ads/spend-import" label="استيراد تقرير الإنفاق CSV" kind="outline" fields={[{ name: 'platform', label: 'المنصة', type: 'select', options: ['meta', 'tiktok', 'google'], required: true }, { name: 'csv', label: 'CSV: date,campaign,spend_mad,impressions,clicks,conversions', type: 'textarea', required: true }]} />}
      <Table rows={metrics as any[]} cols={['platform', ['اليوم', (m) => String(m.day).slice(0, 10)], ['الإنفاق', (m) => mad(m.spend)], 'clicks']} empty="لا توجد بيانات إنفاق — اربط حساب الإعلانات أو استورد التقرير" />
    </Section>
  );
}
async function Inbox({ actor, sql, manage }: any) {
  const rows = await contests.inbox(sql, actor);
  return (
    <Section title="التعليقات والرسائل الواردة">
      <p className="muted" style={{ fontSize: 13 }}>يصل الوارد تلقائيًا عند ربط Meta (webhook)، أو أضفه يدويًا. لا يُرسل أي رد تلقائي.</p>
      {manage && <Act route="admin/inbox" label="إضافة يدوية" kind="ghost" fields={[{ name: 'platform', label: 'المنصة', required: true, def: 'instagram' }, { name: 'externalId', label: 'معرف الرسالة/الرابط', required: true }, { name: 'kind', label: 'النوع', type: 'select', options: ['comment', 'dm', 'mention'], required: true }, { name: 'authorHandle', label: 'المرسل' }, { name: 'body', label: 'النص', type: 'textarea', required: true }]} />}
      <Table rows={rows as any[]} cols={['platform', 'kind', ['من', (i) => i.author_handle ? '@' + i.author_handle : '—'], ['النص', (i) => i.body], ['التصنيف', (i) => i.classification ?? '—'], 'status',
        ['', (i) => i.status === 'open' && manage ? <div className="row"><Btn route="admin/inbox/handle" fixed={{ id: Number(i.id), classification: 'question', escalate: true }} label="تحويل لخدمة العملاء" kind="outline" /><Btn route="admin/inbox/handle" fixed={{ id: Number(i.id), status: 'replied' }} label="تم الرد" kind="ghost" /><Btn route="admin/inbox/handle" fixed={{ id: Number(i.id), classification: 'spam', status: 'ignored' }} label="سبام" kind="ghost" /></div> : null]]} />
    </Section>
  );
}
