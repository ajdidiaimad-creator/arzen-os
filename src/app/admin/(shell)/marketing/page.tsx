import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import * as messaging from '@/server/messaging/service';
import { SEGMENTS } from '@/server/customers/service';
import { Act, Btn } from '@/components/admin/Act';
import { Table, Section, Tabs, dt } from '@/components/admin/ui';

export default async function Marketing({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { actor, sql } = await requireStaff('marketing.view');
  const tab = (await searchParams).tab ?? 'campaigns';
  const templates = await sql`SELECT code, channel, purpose, lang, body, status FROM message_templates ORDER BY code`;
  const tOpts = templates.map((t) => [t.code, `${t.code} (${t.channel}/${t.status})`] as [string, string]);
  const segOpts: [string, string][] = [...Object.entries(SEGMENTS).map(([k, v]) => [k, v.label] as [string, string]), ['flash_subscribers', 'مشتركو Flash'], ['all_consented', 'كل من وافق على القناة']];
  const conn = await sql`SELECT provider, status FROM integration_connections WHERE provider IN ('whatsapp_cloud','sms','smtp')`;
  return (
    <>
      <h1>الرسائل والحملات</h1>
      <div className="row" style={{ marginBottom: 10 }}>{conn.map((c) => <span key={c.provider} className="status">{c.provider}: {c.status === 'connected' ? 'مربوط' : 'يحتاج ربطًا — الرسائل تذهب إلى «الإرسال اليدوي»'}</span>)}</div>
      <Tabs base="/admin/marketing" current={tab} tabs={[['campaigns', 'الحملات'], ['templates', 'القوالب'], ['journeys', 'الرحلات الآلية'], ['manual', 'الإرسال اليدوي'], ['log', 'سجل الرسائل']]} />
      {tab === 'campaigns' && <Campaigns actor={actor} sql={sql} tOpts={tOpts} segOpts={segOpts} />}
      {tab === 'templates' && <Section title="القوالب (متغيرات آمنة: {{customer_name}} {{product_name}} {{link}} {{order_number}} {{unsubscribe_link}})">
        {can(actor, 'marketing.manage') && <Act route="admin/templates" label="حفظ القالب (يحتاج اعتمادًا)" fields={[{ name: 'code', label: 'الرمز', required: true, placeholder: 'flash_wa_ar' }, { name: 'channel', label: 'القناة', type: 'select', options: [['whatsapp', 'WhatsApp'], ['sms', 'SMS'], ['email', 'Email']], required: true },
          { name: 'purpose', label: 'النوع', type: 'select', options: [['marketing', 'تسويقي (يحتاج موافقة الزبون)'], ['operational', 'تشغيلي (الطلبات)']], required: true }, { name: 'lang', label: 'اللغة', type: 'select', options: [['ar', 'العربية'], ['fr', 'Français']] }, { name: 'subject', label: 'عنوان البريد' },
          { name: 'body', label: 'النص (التسويقي يجب أن يحتوي STOP أو رابط الإلغاء)', type: 'textarea', required: true }, { name: 'providerTemplateId', label: 'اسم قالب WhatsApp المعتمد لدى Meta' }]} />}
        <Table rows={templates as any[]} cols={['code', 'channel', 'purpose', ['النص', (t) => <span style={{ fontSize: 13 }}>{String(t.body).slice(0, 140)}</span>], 'status', ['', (t) => t.status !== 'approved' && can(actor, 'marketing.approve') ? <Btn route="admin/templates/approve" fixed={{ code: t.code }} label="اعتماد" /> : null]]} />
      </Section>}
      {tab === 'journeys' && <Journeys actor={actor} sql={sql} />}
      {tab === 'manual' && <Manual actor={actor} sql={sql} />}
      {tab === 'log' && <Section title="آخر الرسائل">
        <Table rows={(await sql`SELECT id, channel, purpose, template_code, status, suppression_reason, error, send_after, sent_at FROM messages ORDER BY id DESC LIMIT 200`) as any[]} cols={['id', 'channel', 'purpose', 'template_code', 'status', ['سبب الحجب', (m) => m.suppression_reason ?? m.error ?? ''], ['موعد', (m) => dt(m.send_after)], ['أُرسلت', (m) => dt(m.sent_at)]]} />
      </Section>}
    </>
  );
}
async function Campaigns({ actor, sql, tOpts, segOpts }: any) {
  const rows = await sql`SELECT c.*, (SELECT COUNT(*) FROM messages m WHERE m.campaign_id = c.id) AS msgs FROM campaigns c WHERE c.kind IN ('message','flash') ORDER BY c.id DESC LIMIT 100`;
  return (
    <Section title="الحملات (معاينة الجمهور ← إرسال اختبار ← اعتماد)">
      {can(actor, 'marketing.manage') && <Act route="admin/campaigns" label="إنشاء حملة" fields={[{ name: 'name', label: 'الاسم', required: true }, { name: 'channel', label: 'القناة', type: 'select', options: [['whatsapp', 'WhatsApp'], ['sms', 'SMS'], ['email', 'Email']], required: true }, { name: 'segment', label: 'الشريحة', type: 'select', options: segOpts, required: true }, { name: 'templateCode', label: 'القالب', type: 'select', options: tOpts, required: true }, { name: 'sendAt', label: 'موعد الإرسال', type: 'datetime' }]} />}
      <Table rows={rows as any[]} cols={['name', 'status', ['رسائل', (c) => Number(c.msgs)], ['من', (c) => dt(c.starts_at)], ['', (c) => <div className="stack" style={{ gap: 4 }}>
        <Btn route="admin/campaigns/preview" fixed={{ id: Number(c.id) }} label="معاينة الجمهور" kind="outline" />
        {['draft', 'review'].includes(c.status) && <Act route="admin/campaigns/test" fixed={{ id: Number(c.id) }} label="إرسال اختبار" kind="ghost" inline fields={[{ name: 'testCustomerPhone', label: 'هاتف الاختبار', required: true, placeholder: 'هاتفك' }]} />}
        {c.status === 'review' && can(actor, 'marketing.approve') && <Btn route="admin/campaigns/approve" fixed={{ id: Number(c.id) }} label="اعتماد الإرسال" confirm="إرسال الحملة للجمهور الموافق فقط" />}
      </div>]]} />
    </Section>
  );
}
async function Journeys({ actor, sql }: any) {
  const rows = await sql`SELECT * FROM journeys ORDER BY code`;
  const known = Object.entries(messaging.JOURNEYS);
  return (
    <Section title="الرحلات الآلية (تُلغى تلقائيًا عند الشراء أو إلغاء الاشتراك)">
      <Table rows={known.map(([code, j]: any) => ({ code, ...j, row: rows.find((r: any) => r.code === code) }))} cols={[['الرحلة', (j) => j.name], 'purpose', ['التأخير (دقيقة)', (j) => j.delay], ['القوالب', (j) => j.row ? JSON.stringify(j.row.template_codes) : '—'], ['الحالة', (j) => j.row?.status ?? 'غير مفعّلة']]} />
      {can(actor, 'marketing.approve') && <Act route="admin/journeys" label="حفظ الرحلة" fields={[{ name: 'code', label: 'الرحلة', type: 'select', options: known.map(([k, j]: any) => [k, j.name] as [string, string]), required: true }, { name: 'templates', label: 'القوالب حسب القناة', type: 'json', def: { whatsapp: 'code_here' } }, { name: 'active', label: 'مفعّلة', type: 'checkbox', def: true }]} />}
    </Section>
  );
}
async function Manual({ actor, sql }: any) {
  const rows = can(actor, 'messaging.send') ? await messaging.manualQueue(sql, actor) : [];
  return (
    <Section title="رسائل تنتظر إرسالًا يدويًا (المزود غير مربوط)">
      <Table rows={rows} cols={['id', 'channel', 'purpose', ['النص', (m) => <span style={{ fontSize: 13 }}>{m.body}</span>], ['', (m) => <div className="row">{m.link && <a className="btn btn-outline btn-sm" href={m.link} target="_blank" rel="noopener noreferrer">فتح {m.channel}</a>}<Btn route="admin/messages/manual-sent" fixed={{ id: m.id }} label="تم الإرسال" /></div>]]} empty="لا توجد رسائل معلقة" />
    </Section>
  );
}
