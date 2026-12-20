import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import * as integrations from '@/server/integrations/service';
import { Act, Btn } from '@/components/admin/Act';
import { ConfigBlock } from '@/components/admin/ConfigBlock';
import { Table, Section, Tabs, dt } from '@/components/admin/ui';

const GROUPS: [string, string, [string, string, string][]][] = [
  ['sales', 'البيع والدفع', [['checkout', 'الدفع والتأكيد', 'الدفع عند الاستلام، الدفع الإلكتروني (يبقى معطلًا حتى ربط البوابة)، الاستلام من المتجر، سياسة تأكيد الطلب.'], ['tax', 'الضريبة', 'تبقى معطلة حتى تحدد النسبة مع محاسبك.'], ['pos', 'نقطة البيع', 'سياسة العمل دون اتصال ونص تذييل الإيصال.'], ['pricing', 'التسعير', 'الحد الأدنى للهامش: يمنع أي عرض أو سعر يكسره.'], ['commission', 'عمولة الموظفين', 'تبقى معطلة حتى تحدد النسبة.']]],
  ['growth', 'النمو والرسائل', [['flash', 'Flash اليومي', 'مدة عدم التكرار والقنوات.'], ['messaging', 'الرسائل', 'ساعات الهدوء والحد اليومي لكل عميل ونسخة سياسة الخصوصية.'], ['modules', 'الوحدات', 'تشغيل أو إيقاف وحدات كاملة (Flash، Discovery، الولاء، الإحالة، الشركاء، القصص…).']]],
  ['ops', 'التشغيل', [['shipping', 'الشحن', 'وزن العلبة الافتراضي.'], ['automation', 'الأتمتة', 'تشغيل المهام الآلية (تذكير السلات، نضج العمولات، النشر المجدول…).'], ['ai', 'ARZEN AI', 'النموذج ومستوى التفكير وميزانية التوكنات الشهرية ومدة حفظ المحادثات. مفتاح API يُدخل في تبويب التكاملات.']]],
];

/** Settings & integrations: every provider shows its real status; inactive ones are BLOCKED with what they need and the manual alternative. R02.* R30.* */
export default async function Settings({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { actor, sql } = await requireStaff('settings.manage');
  const tab = (await searchParams).tab ?? 'integrations';
  return (
    <>
      <h1>الإعدادات والتكاملات</h1>
      <Tabs base="/admin/settings" current={tab} tabs={[['integrations', 'التكاملات'], ...GROUPS.map(([k, l]) => [k, l] as [string, string]), ['backups', 'النسخ الاحتياطي']]} />
      {tab === 'integrations' && (can(actor, 'integrations.manage') ? <Integrations actor={actor} sql={sql} /> : <div className="alert alert-error">تحتاج صلاحية إدارة التكاملات.</div>)}
      {GROUPS.map(([k, , keys]) => tab === k && <div key={k}>{keys.map(([key, title, help]) => <ConfigBlock key={key} sql={sql} k={key} title={title} help={help} />)}</div>)}
      {tab === 'backups' && <Backups />}
    </>
  );
}

async function Integrations({ actor, sql }: any) {
  const rows = await integrations.list(sql, actor);
  return (
    <>
      <p className="muted" id="integrations">الأسرار تُحفظ مشفّرة ولا تُعرض بعد الحفظ. الحالة لا تصبح «متصل» إلا بعد اختبار ناجح. أي مزود غير متصل يبقى <b>BLOCKED</b> ويعمل بديله اليدوي.</p>
      {rows.map((r: any) => {
        const secretFields = (r.needs as string[]).filter((n) => /^[a-z_]+$/.test(n));
        const extra = (r.needs as string[]).filter((n) => !/^[a-z_]+$/.test(n));
        return (
          <div key={r.provider} className="panel" style={{ marginBottom: 12 }}>
            <div className="row between">
              <h3 style={{ margin: 0 }}>{r.label} <small className="muted" dir="ltr">{r.provider}</small></h3>
              <span className={`status ${r.status === 'connected' ? 'ok' : r.status === 'error' ? 'bad' : 'warn'}`}>{r.status === 'connected' ? 'متصل' : r.status === 'error' ? 'خطأ' : 'BLOCKED'}</span>
            </div>
            <p className="muted" style={{ margin: '6px 0' }}>يتطلب: <span dir="ltr">{(r.needs as string[]).join(', ')}</span>{extra.length ? ' (البنود غير البرمجية تُنجز من حساب المزود)' : ''}</p>
            <p style={{ margin: '6px 0' }}><b>البديل اليدوي الآن:</b> {r.manual}</p>
            {r.lastError && <div className="alert alert-error">آخر خطأ: {r.lastError}</div>}
            <p className="muted" style={{ fontSize: 12 }}>آخر نجاح: {dt(r.lastOkAt)} · آخر تدوير للأسرار: {dt(r.rotatedAt)} · {r.hasSecret ? 'أسرار محفوظة' : 'لا أسرار محفوظة'}</p>
            <details>
              <summary className="btn btn-outline btn-sm">{r.hasSecret ? 'تحديث الأسرار' : 'ربط'}</summary>
              <Act route="admin/integrations/set" fixed={{ provider: r.provider }} label="حفظ (مشفّر)" fields={secretFields.map((n) => ({ name: `secret.${n}`, label: n, type: /key|token|secret|password/.test(n) ? 'password' as const : 'text' as const, required: true }))} />
            </details>
            {r.hasSecret && <div className="row" style={{ marginTop: 8 }}><Btn route="admin/integrations/test" fixed={{ provider: r.provider }} label="اختبار الاتصال" kind="outline" /><Btn route="admin/integrations/disconnect" fixed={{ provider: r.provider }} label="فصل وحذف الأسرار" kind="danger" confirm="سيُحذف السر ويعود للبديل اليدوي" /></div>}
          </div>
        );
      })}
    </>
  );
}

async function Backups() {
  const dir = process.env.BACKUP_DIR ?? './storage/backups';
  const files = await readdir(dir).catch(() => [] as string[]);
  const rows = await Promise.all(files.filter((f) => (f.endsWith('.dump') || f.endsWith('.dump.enc'))).map(async (f) => ({ f, s: await stat(path.join(dir, f)) })));
  rows.sort((a, b) => b.s.mtimeMs - a.s.mtimeMs);
  return (
    <Section title="النسخ الاحتياطي">
      <p className="muted">يُنشأ نسخ يومي تلقائيًا بواسطة العامل (<code dir="ltr">npm run worker</code>) أو يدويًا (<code dir="ltr">npm run backup</code>). الاستعادة تُجرّب أولًا على قاعدة staging وتُقارن الأعداد والمجاميع، ولا تُستعاد على الإنتاج إلا بموافقة صريحة.</p>
      <Table rows={rows.slice(0, 30)} cols={[['الملف', (r) => <span dir="ltr">{r.f}</span>], ['الحجم', (r) => Math.round(r.s.size / 1024) + 'KB'], ['التاريخ', (r) => dt(r.s.mtime)]]} empty="لا توجد نسخ في مجلد النسخ بعد." />
    </Section>
  );
}
