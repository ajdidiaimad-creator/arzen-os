import Link from '@/components/LLink';
import { money, t, type Lang } from '@/lib/i18n';
import { Countdown } from './Countdown';
import { AddToCart } from './AddToCart';
import { Bottle } from './Bottle';
import { IBolt } from './Icons';

export function FlashCard({ data, lang }: { data: any; lang: Lang }) {
  const d = t(lang);
  const f = data?.today;
  return (
    <aside className="flash-card" aria-labelledby="flash-h">
      <div className="flash-head">
        <div className="t" id="flash-h">{d.flashTitle} <span style={{ color: 'var(--accent-dark)' }}><IBolt /></span></div>
        <div>{d.flashSub}</div>
      </div>
      {!f ? (
        <div className="stack" style={{ textAlign: 'center', padding: '20px 0' }}>
          <p className="muted">{d.noFlash}</p>
          {data?.tomorrow?.hint && <p><b>{d.tomorrowHint}:</b> {data.tomorrow.hint}</p>}
          <Link href="/shop" className="btn btn-outline btn-sm">{d.allPerfumes}</Link>
        </div>
      ) : (
        <>
          <div className="flash-body">
            <div className="bottle-ph" style={{ background: 'transparent' }}><Bottle tone="navy" label={f.productName} /></div>
            <div>
              <div className="latin" style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.1 }}>{f.productName}</div>
              {f.sizeMl && <div className="muted">{f.sizeMl}ml</div>}
              <div className="price-old">{money(f.referencePriceMinor, lang)}</div>
              <div className="price-now">{money(f.flashPriceMinor, lang)}</div>
            </div>
          </div>
          {f.status === 'live' ? (
            <>
              <div className="row between"><span style={{ fontSize: 14 }}>{d.endsIn}</span><Countdown endsAt={f.endsAt} serverNow={data.serverNow} labels={{ h: d.hours, m: d.minutes, s: d.seconds }} /></div>
              <div style={{ fontSize: 14 }}>{d.remaining}: <b>{f.remaining}</b> {d.units}</div>
              <AddToCart skuId={f.skuId} flashCampaignId={f.id} label={d.grab} addedLabel={d.added} disabled={f.remaining <= 0} />
            </>
          ) : <div className="alert">{f.status === 'sold_out' ? d.soldOut : d.flashEnded}</div>}
        </>
      )}
    </aside>
  );
}
