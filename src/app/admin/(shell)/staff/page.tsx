import { requireStaff } from '@/server/http/admin';
import { moroccoDay } from '@/server/core/clock';
import { Act, Btn } from '@/components/admin/Act';
import { ConfigBlock } from '@/components/admin/ConfigBlock';
import { Table, Section, Tabs, mad, dt } from '@/components/admin/ui';

/** Staff & branches: users, roles (branch-scoped), suspend/revoke sessions, branches/registers, targets vs actual, tasks, attendance. R03.* R04.* R20.* */
export default async function Staff({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { actor, sql } = await requireStaff('staff.manage');
  const tab = (await searchParams).tab ?? 'users';
  const roles = (await sql`SELECT code, name_ar FROM roles ORDER BY id`) as any[];
  const branches = (await sql`SELECT id, code, name_ar, kind, city, active, address, phone, hours FROM branches ORDER BY id`) as any[];
  const roleOpts = roles.map((r) => [r.code, r.name_ar] as [string, string]);
  const branchOpts = [['', 'كل الفروع'] as [string, string], ...branches.map((b) => [String(b.id), b.name_ar] as [string, string])];
  return (
    <>
      <h1>الموظفون والفروع</h1>
      <Tabs base="/admin/staff" current={tab} tabs={[['users', 'الموظفون'], ['branches', 'الفروع والصناديق'], ['targets', 'الأهداف'], ['tasks', 'المهام'], ['attendance', 'الحضور'], ['security', 'سياسة الأمان']]} />
      {tab === 'users' && <Users sql={sql} roleOpts={roleOpts} branchOpts={branchOpts} />}
      {tab === 'branches' && <Branches sql={sql} branches={branches} />}
      {tab === 'targets' && <Targets sql={sql} branchOpts={branchOpts} />}
      {tab === 'tasks' && <Tasks sql={sql} />}
      {tab === 'attendance' && <Attendance sql={sql} branchOpts={branchOpts} me={actor.userId} />}
      {tab === 'security' && <ConfigBlock sql={sql} k="security" title="سياسة الأمان" help="الأدوار التي تتطلب التحقق بخطوتين، مدة الجلسة بالساعات، وعدد محاولات الدخول قبل القفل المؤقت." />}
    </>
  );
}

async function Users({ sql, roleOpts, branchOpts }: any) {
  const users = await sql`SELECT u.id, u.email, u.name, u.status, u.partner_id, u.mfa_enabled, u.last_login_at,
      COALESCE(json_agg(json_build_object('role', r.code, 'name', r.name_ar, 'branchId', ur.branch_id, 'branch', b.name_ar)) FILTER (WHERE r.id IS NOT NULL), '[]') AS roles,
      (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > now()) AS sessions
    FROM users u LEFT JOIN user_roles ur ON ur.user_id = u.id LEFT JOIN roles r ON r.id = ur.role_id LEFT JOIN branches b ON b.id = ur.branch_id
    GROUP BY u.id ORDER BY u.id`;
  return (
    <>
      <Section title="الموظفون">
        <Table rows={users} cols={[['#', (u) => u.id], 'name', ['البريد', (u) => <span dir="ltr">{u.email}</span>], ['الأدوار', (u) => (u.roles as any[]).map((r) => <div key={r.role + r.branchId} className="row" style={{ gap: 4 }}><span className="chip">{r.name}{r.branch ? ` · ${r.branch}` : ''}</span><Btn route="admin/staff/role" fixed={{ userId: Number(u.id), role: r.role, branchId: r.branchId, remove: true }} label="×" kind="ghost" confirm="إزالة الدور" /></div>)],
          ['2FA', (u) => (u.mfa_enabled ? '✓' : '—')], ['الحالة', (u) => u.status], ['جلسات نشطة', (u) => Number(u.sessions)], ['آخر دخول', (u) => dt(u.last_login_at)],
          ['', (u) => (
            <details><summary className="btn btn-ghost btn-sm">إدارة</summary>
              <Act route="admin/staff/role" fixed={{ userId: Number(u.id) }} label="إضافة دور" inline fields={[{ name: 'role', label: 'الدور', type: 'select', options: roleOpts, required: true }, { name: 'branchId', label: 'الفرع', type: 'select', options: branchOpts }]} />
              {u.status === 'active'
                ? <Act route="admin/staff/status" fixed={{ userId: Number(u.id), status: 'suspended' }} label="إيقاف الحساب" kind="danger" inline confirm="سيُطرد من كل الجلسات" fields={[{ name: 'reason', label: 'السبب', required: true, placeholder: 'السبب' }]} />
                : <Act route="admin/staff/status" fixed={{ userId: Number(u.id), status: 'active' }} label="إعادة التفعيل" kind="outline" inline fields={[{ name: 'reason', label: 'السبب', required: true, placeholder: 'السبب' }]} />}
              <Act route="admin/staff/revoke" fixed={{ userId: Number(u.id) }} label="إنهاء كل الجلسات" kind="ghost" inline fields={[{ name: 'reason', label: 'السبب', required: true, placeholder: 'السبب' }]} />
            </details>
          )]]} />
      </Section>
      <Section title="موظف جديد">
        <p className="muted">كلمة المرور المؤقتة يسلّمها المالك للموظف يدويًا؛ أدوار المالك/المدير/المالية تُلزم بالتحقق بخطوتين عند أول دخول.</p>
        <Act route="admin/staff" label="إنشاء الحساب" fields={[{ name: 'name', label: 'الاسم', required: true }, { name: 'email', label: 'البريد', type: 'email', required: true }, { name: 'password', label: 'كلمة مرور مؤقتة (12+ حرفًا)', type: 'password', required: true },
          { name: 'role', label: 'الدور', type: 'select', options: roleOpts, required: true }, { name: 'branchId', label: 'الفرع (للصندوق والمخزون)', type: 'select', options: branchOpts }, { name: 'pin', label: 'رمز PIN لنقطة البيع (4–8 أرقام)' }, { name: 'discountLimitBps', label: 'حد الخصم اليدوي (نقاط أساسية)', type: 'number', def: 0 }]} />
      </Section>
    </>
  );
}

async function Branches({ sql, branches }: any) {
  const regs = await sql`SELECT r.*, b.name_ar FROM registers r JOIN branches b ON b.id = r.branch_id ORDER BY r.id`;
  const fields = (b?: any) => [
    { name: 'code', label: 'الرمز', required: true, def: b?.code }, { name: 'nameAr', label: 'الاسم بالعربية', required: true, def: b?.name_ar }, { name: 'nameFr', label: 'الاسم بالفرنسية', def: b?.name_fr },
    { name: 'city', label: 'المدينة', required: true, def: b?.city }, { name: 'type', label: 'النوع', type: 'select' as const, options: [['store', 'متجر'], ['warehouse', 'مستودع'], ['online', 'المتجر الإلكتروني']] as [string, string][], required: true, def: b?.kind },
    { name: 'address', label: 'العنوان', def: b?.address }, { name: 'phone', label: 'الهاتف', def: b?.phone }, { name: 'hours', label: 'ساعات العمل', def: b?.hours?.text }, ...(b ? [{ name: 'active', label: 'نشط', type: 'checkbox' as const, def: b.active }] : []),
  ];
  return (
    <>
      <Section title="الفروع">
        <Table rows={branches} cols={['code', 'name_ar', 'kind', 'city', ['نشط', (b) => (b.active ? 'نعم' : 'لا')], ['', (b) => <details><summary className="btn btn-ghost btn-sm">تعديل</summary><Act route="admin/branches" fixed={{ id: Number(b.id) }} label="حفظ" fields={fields(b)} /></details>]]} empty="لا توجد فروع. أضف المتجر الإلكتروني وأول فرع." />
      </Section>
      <Section title="الصناديق"><Table rows={regs} cols={['id', 'name', ['الفرع', (r) => r.name_ar], ['نشط', (r) => (r.active ? 'نعم' : 'لا')]]} /></Section>
      <Section title="فرع جديد"><p className="muted">يُنشأ له تلقائيًا مواقع المخزون الافتراضية (قابل للبيع، حجر، تالف، عينات…) وصندوق واحد إن كان متجرًا.</p><Act route="admin/branches" label="إضافة الفرع" fields={fields()} /></Section>
    </>
  );
}

async function Targets({ sql, branchOpts }: any) {
  const month = moroccoDay().slice(0, 7);
  const rows = await sql`SELECT t.*, u.name AS user_name, b.name_ar AS branch,
      (SELECT COALESCE(SUM(o.total_minor),0) FROM orders o WHERE o.status NOT IN ('cancelled','refused') AND o.created_at >= t.starts_on AND o.created_at < t.starts_on + interval '1 month'
        AND (t.branch_id IS NULL OR o.branch_id = t.branch_id) AND (t.user_id IS NULL OR o.employee_user_id = t.user_id)) AS actual
    FROM sales_targets t LEFT JOIN users u ON u.id = t.user_id LEFT JOIN branches b ON b.id = t.branch_id ORDER BY t.starts_on DESC, t.id DESC LIMIT 60`;
  const users = (await sql`SELECT id, name FROM users WHERE status = 'active' AND partner_id IS NULL ORDER BY name`) as any[];
  return (
    <>
      <Section title="الأهداف مقابل الفعلي">
        <Table rows={rows} cols={[['الشهر', (t) => String(t.starts_on instanceof Date ? t.starts_on.toISOString() : t.starts_on).slice(0, 7)], ['الموظف', (t) => t.user_name ?? 'الكل'], ['الفرع', (t) => t.branch ?? 'الكل'], ['الهدف', (t) => mad(t.target_minor)], ['الفعلي', (t) => mad(t.actual)], ['الإنجاز', (t) => (Number(t.target_minor) ? Math.round((100 * Number(t.actual)) / Number(t.target_minor)) + '%' : '—')]]} />
      </Section>
      <Section title="تحديد هدف"><Act route="admin/targets" label="حفظ الهدف" fields={[{ name: 'month', label: 'الشهر (YYYY-MM)', required: true, def: month }, { name: 'userId', label: 'الموظف', type: 'select', options: [['', 'الكل'], ...users.map((u) => [String(u.id), u.name] as [string, string])] }, { name: 'branchId', label: 'الفرع', type: 'select', options: branchOpts }, { name: 'targetMinor', label: 'الهدف (درهم)', type: 'money', required: true }]} /></Section>
    </>
  );
}

async function Tasks({ sql }: any) {
  const rows = await sql`SELECT t.*, u.name AS assignee FROM staff_tasks t LEFT JOIN users u ON u.id = t.assignee_id ORDER BY (t.status = 'open') DESC, t.due_at NULLS LAST, t.id DESC LIMIT 100`;
  const users = (await sql`SELECT id, name FROM users WHERE status = 'active' AND partner_id IS NULL ORDER BY name`) as any[];
  return (
    <>
      <Section title="المهام"><Table rows={rows} cols={['title', ['المسؤول', (t) => t.assignee ?? '—'], ['الموعد', (t) => dt(t.due_at)], 'status', 'source', ['', (t) => (t.status === 'open' ? <Btn route="admin/tasks/done" fixed={{ id: Number(t.id) }} label="تم" /> : null)]]} empty="لا مهام." /></Section>
      <Section title="مهمة جديدة"><Act route="admin/tasks" label="إضافة" fields={[{ name: 'title', label: 'المهمة', required: true, wide: true }, { name: 'assignee', label: 'المسؤول', type: 'select', options: users.map((u) => [String(u.id), u.name] as [string, string]) }, { name: 'dueAt', label: 'الموعد', type: 'datetime' }, { name: 'link', label: 'رابط داخلي (اختياري)' }]} /></Section>
    </>
  );
}

async function Attendance({ sql, branchOpts, me }: any) {
  const rows = await sql`SELECT a.*, u.name, b.name_ar AS branch, EXTRACT(epoch FROM COALESCE(a.clock_out, now()) - a.clock_in) / 3600 AS hours FROM attendance a JOIN users u ON u.id = a.user_id JOIN branches b ON b.id = a.branch_id ORDER BY a.id DESC LIMIT 100`;
  const opts = branchOpts.filter((o: any) => o[0]);
  return (
    <>
      <Section title="تسجيل حضوري">
        <div className="row"><Act route="admin/attendance" fixed={{ kind: 'in' }} label="تسجيل الدخول" inline fields={[{ name: 'branchId', label: 'الفرع', type: 'select', options: opts, required: true }]} /><Act route="admin/attendance" fixed={{ kind: 'out' }} label="تسجيل الخروج" kind="outline" inline fields={[{ name: 'branchId', label: 'الفرع', type: 'select', options: opts, required: true }]} /></div>
      </Section>
      <Section title="سجل الحضور"><Table rows={rows} cols={['name', 'branch', ['دخول', (a) => dt(a.clock_in)], ['خروج', (a) => dt(a.clock_out)], ['الساعات', (a) => Number(a.hours).toFixed(1)], ['', (a) => (Number(a.user_id) === me ? 'أنا' : '')]]} /></Section>
    </>
  );
}
