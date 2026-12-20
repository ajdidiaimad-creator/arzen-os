'use client';
/** ARZEN AI chat for staff: answers come from the system's own tools; proposals need explicit approval; numbers not found in tool data are flagged. */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useStaffApi } from './Act';

type Msg = { role: 'user' | 'assistant'; text: string; meta?: any };
export function AiChat({ surface = 'owner', suggestions = [] }: { surface?: 'owner' | 'marketing' | 'operations'; suggestions?: string[] }) {
  const call = useStaffApi();
  const router = useRouter();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [conv, setConv] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [decided, setDecided] = useState<Record<number, string>>({});
  async function ask(question: string) {
    if (!question.trim()) return;
    setMsgs((m) => [...m, { role: 'user', text: question }]); setQ(''); setBusy(true);
    try {
      const r = await call('POST', 'admin/ai/ask', { question, conversationId: conv, surface });
      setConv(r.conversationId);
      setMsgs((m) => [...m, { role: 'assistant', text: r.answer, meta: r }]);
    } catch (e: any) { setMsgs((m) => [...m, { role: 'assistant', text: e.message, meta: { status: 'error' } }]); }
    setBusy(false);
  }
  async function decide(id: number, approve: boolean) {
    try { await call('POST', 'admin/ai/decide', { id, approve }); setDecided((d) => ({ ...d, [id]: approve ? 'نُفّذ (مسودة)' : 'رُفض' })); router.refresh(); }
    catch (e: any) { setDecided((d) => ({ ...d, [id]: 'خطأ: ' + e.message })); }
  }
  return (
    <div className="panel stack" style={{ gap: 10 }}>
      <div className="row between"><b>ARZEN AI</b><small className="muted">يجيب من بيانات النظام فقط · كل اقتراح يحتاج موافقتك</small></div>
      <div className="stack" style={{ maxHeight: 420, overflowY: 'auto', gap: 8 }} aria-live="polite">
        {msgs.length === 0 && <div className="chips">{suggestions.map((s) => <button key={s} type="button" className="chip" onClick={() => ask(s)}>{s}</button>)}</div>}
        {msgs.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'alert' : 'panel soft'} style={{ whiteSpace: 'pre-wrap', fontSize: 14 }}>
            {m.text}
            {m.meta?.unverifiedNumbers?.length > 0 && <div className="alert alert-warn" style={{ marginTop: 6 }}>أرقام غير موجودة في بيانات الأدوات، تحقق منها: {m.meta.unverifiedNumbers.join('، ')}</div>}
            {m.meta?.toolCalls?.length > 0 && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>المصادر: {m.meta.toolCalls.map((t: any) => t.name).join('، ')}</div>}
            {m.meta?.proposals?.map((id: number) => (
              <div key={id} className="row" style={{ marginTop: 6 }}>
                <span className="pill pill-gold">اقتراح #{id}</span>
                {decided[id] ? <span className="muted">{decided[id]}</span> : <>
                  <button type="button" className="btn btn-gold btn-sm" onClick={() => decide(id, true)}>موافقة</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => decide(id, false)}>رفض</button>
                </>}
              </div>
            ))}
            {m.role === 'assistant' && conv && m.meta?.status === 'answered' && <div className="row" style={{ marginTop: 4 }}>
              <button type="button" className="btn btn-ghost btn-sm" aria-label="مفيد" onClick={() => call('POST', 'admin/ai/rate', { conversationId: conv, rating: 1 })}>👍</button>
              <button type="button" className="btn btn-ghost btn-sm" aria-label="غير مفيد" onClick={() => call('POST', 'admin/ai/rate', { conversationId: conv, rating: -1 })}>👎</button>
            </div>}
          </div>
        ))}
      </div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <input className="input" style={{ flex: 1 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسأل: شحال ربحنا اليوم؟ شنو نحط فـ Flash غدا؟" aria-label="سؤال لـ ARZEN AI" />
        <button className="btn btn-gold btn-sm" disabled={busy}>{busy ? '…' : 'إرسال'}</button>
      </form>
    </div>
  );
}
