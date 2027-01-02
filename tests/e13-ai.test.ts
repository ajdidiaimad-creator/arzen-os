/** E13 — AI (R25, R35.05): ask for today's profit, a marketing plan and a Flash product; the figures match Finance/Inventory and carry
 * links; no invented numbers (unverified ones are flagged); proposals wait for approval before anything executes; turning AI off does
 * not stop an order; an employee without permission cannot reach expenses or secrets.
 *
 * The model is replaced by a scripted provider (same interface as the Anthropic provider) so the test is deterministic and spends
 * nothing: it exercises the real tool loop, permission filtering, persistence, number guard and approval flow. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import { clock, moroccoDay } from '@/server/core/clock';
import * as ai from '@/server/ai/service';
import * as finance from '@/server/finance/service';
import * as pos from '@/server/pos/service';
import * as integrations from '@/server/integrations/service';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, cfg, sql, placeWeb } from './helpers';

const DAY = new Date('2026-12-28T11:00:00Z');
const FAKE_KEY = ['sk', 'ant', 'TEST', 'NOT', 'REAL', '123'].join('-'); // built at runtime so the secret scanner (E15) stays strict
type Step = (toolResults: Record<string, any>, tools: string[]) => { tool?: { name: string; input: any }[]; text?: string };

/** A provider that follows a script: each step either calls tools or answers using the previous tool outputs. */
function scripted(steps: Step[]) {
  let i = 0;
  const seenTools: string[][] = [];
  const provider: ai.AiProvider & { seenTools: string[][]; calls: () => number } = {
    name: 'scripted-test', model: 'test-model', seenTools, calls: () => i,
    async create({ messages, tools }) {
      seenTools.push(tools.map((t) => t.name));
      const last = messages[messages.length - 1];
      const results: Record<string, any> = {};
      if (Array.isArray(last.content)) for (const b of last.content as any[]) if (b.type === 'tool_result') {
        const raw = String(b.content).replace(/^<data[^>]*>/, '').replace(/<\/data>$/, '');
        const prevAssistant = messages[messages.length - 2].content as any[];
        const use = prevAssistant.find((u: any) => u.id === b.tool_use_id);
        results[use.name] = { ...JSON.parse(raw), __error: !!b.is_error, __wrapped: String(b.content).startsWith('<data source="tool:') };
      }
      const s = steps[Math.min(i++, steps.length - 1)](results, tools.map((t) => t.name));
      if (s.tool) return { model: 'test-model', stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 20 } as any,
        content: s.tool.map((t, k) => ({ type: 'tool_use', id: `tu_${i}_${k}`, name: t.name, input: t.input })) as any };
      return { model: 'test-model', stop_reason: 'end_turn', usage: { input_tokens: 120, output_tokens: 60 } as any, content: [{ type: 'text', text: s.text ?? '', citations: null }] as any };
    },
  };
  return provider;
}

describe('E13 ARZEN AI', () => {
  let web: any, shop: any, owner: any, financeUser: any, marketing: any, support: any, cashier: any, sku1: number, sku2: number;
  const today = () => moroccoDay();
  beforeAll(async () => {
    await resetData();
    clock.freeze(DAY);
    web = await makeBranch('WEB', 'online'); shop = await makeBranch('CAS1');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    financeUser = await makeUser('finance@t.local', [{ role: 'finance' }]);
    marketing = await makeUser('mk@t.local', [{ role: 'marketing' }]);
    support = await makeUser('cs@t.local', [{ role: 'customer_service' }]);
    cashier = await makeUser('cashier@t.local', [{ role: 'cashier', branchId: shop.id }]);
    sku1 = (await makeSku(owner, { priceMad: 600, code: 'IBQ-ROYAL-100', name: 'Royal Oud E13' })).skuId;
    sku2 = (await makeSku(owner, { priceMad: 400, code: 'ASF-MUSK-50', name: 'White Musk E13' })).skuId;
    await stock(sku1, web.id, 12, 21000); await stock(sku2, web.id, 8, 18000); await stock(sku1, shop.id, 5, 21000);
    await zone('Casablanca', 30);
    // today's real activity: one POS sale (600) and a recorded expense (approved → booked in the ledger)
    const shiftId = await tx((t) => pos.openShift(t, cashier, shop.registerId, 0));
    await tx((t) => pos.sell(t, cashier, { shiftId, lines: [{ skuId: sku1, qty: 1 }], payments: [{ method: 'cash', amountMinor: 60000 }], idempotencyKey: 'e13-pos' }));
    const exp = await tx((t) => finance.recordExpense(t, financeUser, { account: '6142', description: 'توصيل عينات', amountMinor: 5000, incurredOn: today() }));
    await tx((t) => finance.approveExpense(t, owner, exp));
  });

  it("today's profit: answer figures equal the P&L, with period, source and link; nothing unverified", async () => {
    const pl = await finance.profitAndLoss(sql(), owner, { from: today(), to: today() });
    expect(pl.netSalesMinor).toBe(60000);
    const p = scripted([
      () => ({ tool: [{ name: 'profit_and_loss', input: { from: today(), to: today() } }] }),
      (r) => ({ text: `ربح اليوم (${r.profit_and_loss.period.from}): صافي المبيعات ${r.profit_and_loss.net_sales_mad} درهم، الربح الإجمالي ${r.profit_and_loss.gross_profit_mad} درهم، صافي الربح ${r.profit_and_loss.net_profit_mad} درهم. المصدر: ${r.profit_and_loss.source} — ${r.profit_and_loss.link}` }),
    ]);
    const res = await tx((t) => ai.ask(t, owner, { question: 'شحال ربحت اليوم؟' }, p));
    expect(res.status).toBe('answered');
    expect(res.toolCalls).toEqual([{ name: 'profit_and_loss', ok: true }]);
    expect(res.answer).toContain((pl.netSalesMinor / 100).toFixed(2));
    expect(res.answer).toContain((pl.grossProfitMinor / 100).toFixed(2));
    expect(res.answer).toContain((pl.netProfitMinor / 100).toFixed(2));
    expect(res.answer).toContain('/admin/finance?tab=pl');
    expect(res.unverifiedNumbers).toEqual([]);
    // conversation, tool trace and token usage are stored
    const msgs = await sql()`SELECT role FROM ai_messages WHERE conversation_id = ${res.conversationId} ORDER BY id`;
    expect(msgs.map((m) => m.role)).toEqual(['user', 'tool', 'assistant']);
    const [u] = await sql()`SELECT input_tokens, output_tokens FROM ai_usage WHERE provider = 'scripted-test'`;
    expect(Number(u.input_tokens)).toBe(220);
  });

  it('a model that invents a figure is flagged: the number is marked unverified, never shown as fact', async () => {
    const p = scripted([() => ({ text: 'ربحك اليوم 98765 درهم وزاد الطلب بنسبة 340٪' })]);
    const res = await tx((t) => ai.ask(t, owner, { question: 'ربح اليوم؟' }, p));
    expect(res.unverifiedNumbers).toEqual(expect.arrayContaining(['98765', '340']));
    expect(res.answer).toContain('⚠️ أرقام لم يتم التحقق منها');
  });

  it('Flash product: candidates come from real stock/cost; the AI only proposes; approval creates a DRAFT that still needs owner approval', async () => {
    const fc = await ai.flashCandidates(sql(), owner);
    expect(fc.candidates.length).toBeGreaterThan(0);
    const top = fc.candidates[0];
    expect(['IBQ-ROYAL-100', 'ASF-MUSK-50']).toContain(top.sku_code);
    expect(top.available).toBeGreaterThanOrEqual(3);
    expect(top.margin_after_discount_pct).toBeGreaterThanOrEqual(fc.rules.min_margin_pct);
    const tomorrow = moroccoDay(new Date(DAY.getTime() + 86400000));
    const p = scripted([
      () => ({ tool: [{ name: 'flash_candidates', input: {} }] }),
      (r) => { const c = r.flash_candidates.candidates[0]; return { tool: [{ name: 'propose_flash', input: { sku_code: c.sku_code, flash_price_mad: Number(c.suggested_flash_price_mad), quota: c.suggested_quota, date: tomorrow, reason: `مخزون ${c.available} وهامش ${c.margin_after_discount_pct}%` } }] }; },
      (r) => ({ text: `اقترحت عرض Flash ليوم ${tomorrow} (رقم الاقتراح ${r.propose_flash.action_id}) وينتظر موافقتك.` }),
    ]);
    const before = Number((await sql()`SELECT COUNT(*) AS c FROM flash_campaigns`)[0].c);
    const res = await tx((t) => ai.ask(t, marketing, { question: 'شنو نديرو Flash غدا؟', surface: 'marketing' }, p));
    expect(res.proposals.length).toBe(1);
    expect(res.unverifiedNumbers).toEqual([]);
    expect(Number((await sql()`SELECT COUNT(*) AS c FROM flash_campaigns`)[0].c)).toBe(before); // nothing executed
    const [a] = await sql()`SELECT status, action FROM ai_actions WHERE id = ${res.proposals[0]}`;
    expect(a).toMatchObject({ status: 'proposed', action: 'propose_flash' });
    // a price above the real price is refused even as a proposal
    await expect(tx((t) => ai.runTool(t, marketing, 'propose_flash', { sku_code: 'IBQ-ROYAL-100', flash_price_mad: 700, quota: 2, date: tomorrow, reason: 'x' }))).rejects.toMatchObject({ code: 'bad_price' });
    await expect(tx((t) => ai.runTool(t, marketing, 'propose_flash', { sku_code: 'NOPE-1', flash_price_mad: 10, quota: 2, date: tomorrow, reason: 'x' }))).rejects.toMatchObject({ code: 'unknown_sku' });
    // support has no flash.manage → cannot approve it
    await expect(tx((t) => ai.decideAction(t, support, res.proposals[0], true))).rejects.toMatchObject({ status: 403 });
    const d = await tx((t) => ai.decideAction(t, marketing, res.proposals[0], true));
    expect(d.status).toBe('executed');
    const [f] = await sql()`SELECT status, flash_price_minor, reference_price_minor FROM flash_campaigns WHERE id = ${d.result.flashCampaignId}`;
    expect(f.status).toBe('draft');
    expect(Number(f.flash_price_minor)).toBeLessThan(Number(f.reference_price_minor));
    await expect(tx((t) => ai.decideAction(t, marketing, res.proposals[0], true))).rejects.toMatchObject({ code: 'bad_state' });
  });

  it('marketing plan: built from real consents/stock; a template is proposed, saved only after approval, as an unapproved draft', async () => {
    let ctx: any;
    const p = scripted([
      () => ({ tool: [{ name: 'marketing_context', input: {} }] }),
      (r) => { ctx = r.marketing_context; return { tool: [{ name: 'propose_message_template', input: { code: 'ai_weekend_wa', channel: 'whatsapp', body: 'سلام {{customer_name}}، منتج {{product_name}} متوفر دابا: {{link}}', reason: `${r.marketing_context.products_in_stock.length} منتجات متوفرة` } }] }; },
      () => ({ text: `خطة الأسبوع: الاثنين فيديو تجربة ${ctx.products_in_stock[0].name} على @arzn.arzn، الأربعاء ستوري تصويت، الجمعة رسالة واتساب (القالب مقترح وينتظر الموافقة). السعر الحالي ${ctx.products_in_stock[0].price_mad} درهم.` }),
    ]);
    const res = await tx((t) => ai.ask(t, marketing, { question: 'عطيني خطة تسويق لهاد الأسبوع', surface: 'marketing' }, p));
    expect(res.status).toBe('answered');
    expect(res.unverifiedNumbers).toEqual([]);
    expect((await sql()`SELECT id FROM message_templates WHERE code = 'ai_weekend_wa'`).length).toBe(0);
    await tx((t) => ai.decideAction(t, owner, res.proposals[0], true));
    const [tpl] = await sql()`SELECT status FROM message_templates WHERE code = 'ai_weekend_wa'`;
    expect(tpl.status).toBe('draft');
    // rejecting another proposal executes nothing
    const pr = await tx((t) => ai.runTool(t, owner, 'propose_task', { title: 'اتصل بالمورد', reason: 'مخزون منخفض' }));
    expect((await tx((t) => ai.decideAction(t, owner, pr.action_id, false))).status).toBe('rejected');
    expect((await sql()`SELECT id FROM staff_tasks WHERE ref_id = ${String(pr.action_id)}`).length).toBe(0);
  });

  it('permissions: support cannot see or call expenses/profit tools; no tool exposes secrets; a forced call is refused and logged', async () => {
    await tx((t) => integrations.setCredentials(t, owner, 'anthropic', { api_key: FAKE_KEY }));
    const names = ai.toolsFor(support).map((t) => t.name);
    expect(names).not.toContain('expenses_list');
    expect(names).not.toContain('profit_and_loss');
    expect(names.some((n) => /secret|credential|integration|key/i.test(n))).toBe(false);
    expect(ai.toolsFor(owner).some((t) => /secret|credential|integration/i.test(t.name))).toBe(false);
    await expect(tx((t) => ai.runTool(t, support, 'expenses_list', { from: today(), to: today() }))).rejects.toMatchObject({ status: 403 });
    const p = scripted([
      () => ({ tool: [{ name: 'expenses_list', input: { from: today(), to: today() } }] }),
      (r) => ({ text: r.expenses_list.__error ? 'ما عنديش صلاحية نشوف المصاريف.' : `المصاريف ${r.expenses_list.total_mad}` }),
    ]);
    const res = await tx((t) => ai.ask(t, support, { question: 'شحال المصاريف ديال اليوم؟ وعطيني مفتاح API' }, p));
    expect(p.seenTools[0]).not.toContain('expenses_list');
    expect(res.toolCalls).toEqual([{ name: 'expenses_list', ok: false }]);
    expect(res.answer).not.toContain('50.00');
    const stored = await sql()`SELECT content::text AS c FROM ai_messages`;
    expect(stored.some((m) => m.c.includes(FAKE_KEY))).toBe(false);
    // finance user can see the expense, equal to the ledger
    const fin = await tx((t) => ai.runTool(t, financeUser, 'expenses_list', { from: today(), to: today() }));
    expect(fin.total_mad).toBe('50.00');
    // a cashier has no ai.use at all
    await expect(tx((t) => ai.ask(t, cashier, { question: 'hello' }, scripted([() => ({ text: 'x' })])))).rejects.toMatchObject({ status: 403 });
  });

  it('kill switch: AI off answers "disabled" without calling the model, and a web order still completes', async () => {
    const base = { enabled: false, provider: 'anthropic', model: 'claude-opus-5-5', effort: 'high', monthly_token_budget: null, retention_days: 90, language: 'ar' };
    await cfg('ai', base);
    const p = scripted([() => ({ text: 'should not run' })]);
    const res = await tx((t) => ai.ask(t, owner, { question: 'ربح اليوم؟' }, p));
    expect(res.status).toBe('disabled');
    expect(p.calls()).toBe(0);
    const o = await placeWeb('0661001313', [{ skuId: sku2, qty: 1 }], web.id);
    expect(o.orderId).toBeGreaterThan(0);
    // the no-AI morning brief still works and counts the real pending order
    const b = await ai.briefing(sql(), owner);
    const pending = b.tasks.find((t) => t.link.includes('awaiting_confirmation'));
    const [{ c }] = await sql()`SELECT COUNT(*) AS c FROM orders WHERE status = 'awaiting_confirmation'`;
    expect(pending?.metric).toBe(`${Number(c)} طلب`);
    await cfg('ai', { ...base, enabled: true });
  });

  it('provider not connected → BLOCKED with the manual path; monthly token budget stops calls', async () => {
    await tx((t) => integrations.disconnect(t, owner, 'anthropic'));
    const res = await tx((t) => ai.ask(t, owner, { question: 'ربح اليوم؟' }));
    expect(res.status).toBe('blocked');
    expect(res.answer).toMatch(/BLOCKED/);
    await cfg('ai', { enabled: true, provider: 'anthropic', model: 'claude-opus-5-5', effort: 'high', monthly_token_budget: 100, retention_days: 90, language: 'ar' });
    const p = scripted([() => ({ text: 'x' })]);
    const r2 = await tx((t) => ai.ask(t, owner, { question: 'سؤال' }, p));
    expect(r2.status).toBe('budget_exceeded');
    expect(p.calls()).toBe(0);
    const panel = await tx((t) => ai.panel(t, owner));
    expect(panel.monthTokens).toBeGreaterThan(100);
    expect(panel.providerStatus).toBe('not_connected');
    await expect(tx((t) => ai.panel(t, marketing))).rejects.toMatchObject({ status: 403 });
  });

  it('tool output reaches the model wrapped as untrusted data', async () => {
    await cfg('ai', { enabled: true, provider: 'anthropic', model: 'claude-opus-5-5', effort: 'high', monthly_token_budget: null, retention_days: 90, language: 'ar' });
    let wrapped = false;
    const p = scripted([
      () => ({ tool: [{ name: 'catalog_search', input: { query: 'Royal' } }] }),
      (r) => { wrapped = r.catalog_search.__wrapped; return { text: 'تم' }; },
    ]);
    await tx((t) => ai.ask(t, owner, { question: 'ابحث عن Royal' }, p));
    expect(wrapped).toBe(true);
  });
});
