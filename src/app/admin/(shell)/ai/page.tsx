import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import * as ai from '@/server/ai/service';
import { AiChat } from '@/components/admin/AiChat';
import { Btn } from '@/components/admin/Act';
import { Table, Section, Tabs, dt, Blocked } from '@/components/admin/ui';

/** ARZEN AI: one assistant over the shared database, three surfaces (owner/marketing/operations). It reads through permission-checked
 * tools, cites the records behind every number, and only *proposes* actions — a human approves each one. R06.* R33.* */
export default async function AiPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { actor, sql } = await requireStaff('ai.use');
  const tab = (await searchParams).tab ?? 'owner';
  const enabled = await ai.isEnabled(sql);
  const panel = can(actor, 'ai.manage') ? await ai.panel(sql, actor) : null;
  const convs = (await ai.conversations(sql, actor)) as any[];
  const SUGGEST: Record<string, string[]> = {
    owner: ['ما أرباح هذا الأسبوع بعد التكاليف والمرتجعات؟', 'ما المنتجات التي يجب إعادة طلبها الآن؟', 'من أفضل فرع ولماذا؟', 'لماذا انخفضت المبيعات أمس؟'],
    marketing: ['اقترح عرض Flash لهذا الأسبوع لا يكسر الهامش', 'اكتب 3 أفكار منشورات إنستغرام لعطور إبراق', 'أي شريحة عملاء يجب استهدافها هذا الأسبوع؟', 'كيف أداء الحملات الأخيرة؟'],
    operations: ['ما الطلبات المتأخرة في التجهيز؟', 'ما الشحنات بلا تحديث؟', 'كم COD غير محصّل حسب الشركة؟', 'ما المنتجات التي ستنفد خلال 7 أيام؟'],
  };
  return (
    <>
      <h1>المساعد ARZEN AI</h1>
      {!enabled && <Blocked what="المساعد الذكي (Claude)" needs="مفتاح Anthropic API في الإعدادات ← التكاملات، وتفعيل ai.enabled" manual="لوحة المالك والتقارير والتنبيهات تعمل كاملة دون ذكاء اصطناعي؛ الموجز اليومي يُبنى من القواعد." />}
      <Tabs base="/admin/ai" current={tab} tabs={[['owner', 'مساعد المالك'], ['marketing', 'مساعد التسويق'], ['operations', 'مساعد العمليات'], ...(panel ? [['manage', 'الإدارة والجودة'] as [string, string]] : [])]} />
      {tab !== 'manage' && (
        <Section title={tab === 'owner' ? 'اسأل عن عملك' : tab === 'marketing' ? 'التسويق والمحتوى' : 'العمليات اليومية'}>
          <p className="muted">كل رقم مرفق بمصدره. ما لا يوجد عليه دليل يُعلَّم «غير موثّق». أي إجراء (عرض، حملة، تعديل) يبقى اقتراحًا حتى توافق عليه.</p>
          <AiChat surface={tab as any} suggestions={SUGGEST[tab] ?? []} />
        </Section>
      )}
      {tab === 'manage' && panel && (
        <>
          <div className="kpis">
            <div className="kpi"><div className="l">الحالة</div><div className="v" style={{ fontSize: 18 }}>{panel.enabled ? 'مفعّل' : 'BLOCKED'}</div><div className="muted">{panel.provider} · {panel.model} · {panel.providerStatus}</div></div>
            <div className="kpi"><div className="l">توكنات هذا الشهر</div><div className="v">{Number(panel.monthTokens).toLocaleString('en-US')}</div><div className="muted">الميزانية: {panel.monthlyTokenBudget ?? 'غير محددة'}</div></div>
            <div className="kpi"><div className="l">تقييم الإجابات</div><div className="v">👍 {panel.quality.up} · 👎 {panel.quality.down}</div></div>
            <div className="kpi"><div className="l">حفظ المحادثات</div><div className="v">{panel.retentionDays} يوم</div></div>
          </div>
          <Section title="اقتراحات بانتظار موافقتك">
            <Table rows={panel.pending as any[]} cols={[['#', (a) => a.id], 'action', ['المبرر', (a) => a.rationale ?? ''], ['التفاصيل', (a) => <pre className="code">{JSON.stringify(a.payload, null, 2)}</pre>], ['', (a) => dt(a.created_at)],
              ['', (a) => <div className="row"><Btn route="admin/ai/decide" fixed={{ id: Number(a.id), approve: true }} label="موافقة وتنفيذ" confirm="سيُنفَّذ الإجراء بصلاحياتك" /><Btn route="admin/ai/decide" fixed={{ id: Number(a.id), approve: false }} label="رفض" kind="ghost" /></div>]]} empty="لا اقتراحات معلّقة." />
          </Section>
          <p className="muted">إعدادات النموذج والميزانية والاحتفاظ: <Link href="/admin/settings?tab=ops#cfg-ai">الإعدادات ← التشغيل ← ARZEN AI</Link>. المفتاح: <Link href="/admin/settings#integrations">التكاملات</Link>.</p>
        </>
      )}
      <Section title="محادثاتي الأخيرة">
        <Table rows={convs} cols={Object.keys(convs[0] ?? { id: 1 }).slice(0, 5).map((k) => [k, (r: any) => (r[k] instanceof Date ? dt(r[k]) : String(r[k] ?? ''))] as [string, (r: any) => any])} empty="لا محادثات." />
      </Section>
    </>
  );
}
