import { requireStaff, navFor } from '@/server/http/admin';
import { pulse } from '@/server/backoffice/pulse';
import { cookies } from 'next/headers';
import { TONE_COOKIE, toneOf } from '@/lib/tones';
import { ToneRoot } from '@/components/admin/Tone';
import { StaffProvider } from '@/components/admin/Act';
import { TopNav } from '@/components/admin/TopNav';
import { Desk } from '@/components/admin/boards/Desk';
import '@/app/admin.css';
import '@/app/boards.css';
import '@/app/tones.generated.css';
import '@/app/tone.css';

export const metadata = { title: 'ARZEN OS', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function AdminShell({ children }: { children: React.ReactNode }) {
  const { actor, csrf, sql } = await requireStaff();
  const live = await pulse(sql, actor).catch(() => null);
  const tone = toneOf((await cookies()).get(TONE_COOKIE)?.value);
  return (
    <StaffProvider csrf={csrf}><ToneRoot tone={tone}>
      <div className="admin admin-rw" dir="rtl">
        <TopNav nav={navFor(actor)} name={actor.name ?? ''} pulse={live} />
        <Desk><main id="main">{children}</main></Desk>
      </div>
    </ToneRoot></StaffProvider>
  );
}
