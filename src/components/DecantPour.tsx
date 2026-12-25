import Link from './LLink';
import { Vial } from './DiscoveryArt';

/**
 * «التقسيمات» home section, preview (?dec=pour): one picture a visitor gets at a glance —
 * a real bottle pours into the small vials, sizes from the decants settings, three short steps.
 */
type Item = { slug: string; name: string; url: string; tint?: string };
const TINT = '#C9A46A';

export function DecantPour({ bottle, sizes, lang }: { bottle: Item | null; sizes: number[]; lang: 'ar' | 'fr' | 'en' }) {
  const L = (a: string, f: string, e: string) => (lang === 'ar' ? a : lang === 'fr' ? f : e);
  const max = Math.max(...sizes, 1);
  const steps = [
    [L('اختار العطر', 'Choisissez le parfum', 'Pick the perfume'), L('من أي دار كتعجبك', 'De la maison que vous aimez', 'From any house you like')],
    [L('اختار الحجم', 'Choisissez la taille', 'Pick the size'), sizes.length ? L(`من ${sizes[0]} حتى ${sizes[sizes.length - 1]} مل`, `De ${sizes[0]} à ${sizes[sizes.length - 1]} ml`, `From ${sizes[0]} to ${sizes[sizes.length - 1]} ml`) : ''],
    [L('جربو عندك', 'Essayez-le chez vous', 'Try it at home'), L('مقسوم من القنينة الأصلية', 'Prélevé du flacon d’origine', 'Taken from the original bottle')],
  ];
  return (
    <section className="container a-sec">
      <div className="dp" data-reveal>
        <div className="dp-copy">
          <span className="a-kicker">{L('التقسيمات', 'Les décants', 'Decants')}</span>
          <h2>{L('جرب العطر قبل ما تشري القنينة', 'Essayez le parfum avant le flacon', 'Try the perfume before the bottle')}</h2>
          <p>{L('كناخدو من القنينة الأصلية ونعمرو ليك قنينة صغيرة بالحجم اللي بغيتي.', 'Nous prélevons du flacon d’origine et remplissons un petit flacon à la taille de votre choix.', 'We take it from the original bottle and fill a small vial in the size you choose.')}</p>
          <ol className="dp-steps">{steps.map(([t, s], i) => <li key={i}><b>{i + 1}</b><span><strong>{t}</strong>{s && <small>{s}</small>}</span></li>)}</ol>
          <Link href="/discovery" className="a-btn">{L('اختار عطر وجربو', 'Choisir un parfum à essayer', 'Choose a perfume to try')}<span aria-hidden>{L('←', '→', '→')}</span></Link>
        </div>
        <div className="dp-art" aria-hidden>
          <div className="dp-bottle" style={{ ['--dp-tint' as any]: bottle?.tint ?? TINT }}>{bottle && <img src={bottle.url} alt="" />}<span className="dp-pour" /></div>
          <div className="dp-vials">
            {sizes.map((ml) => (
              <span key={ml} className="dp-vial">
                <Vial tint={bottle?.tint ?? TINT} h={Math.round(70 + (ml / max) * 110)} />
                <b className="latin">{ml}<small>ml</small></b>
              </span>
            ))}
          </div>
          <span className="dp-shelf" />
        </div>
      </div>
    </section>
  );
}
