import Link from './LLink';

/**
 * Imaginative concepts for the home «التقسيمات» section (ADR-083), preview only with ?dec=orbit|drop|genie.
 * All three keep one message a visitor gets at once: small sizes (from the decants settings) taken from the real bottle.
 *  orbit — the vials circle the Ibraq bottle like planets on golden rings, in a starry black sky
 *  drop  — one golden drop falls from the bottle and spreads into rings of light, one ring per size
 *  genie — a golden mist rises from the bottle, like a genie's lamp, and becomes the small vials
 */
type Bottle = { url: string; name: string; tint: string };

export function DecantDreams({ v, bottle, sizes, lang }: { v: 'orbit' | 'drop' | 'genie'; bottle: Bottle; sizes: number[]; lang: 'ar' | 'fr' | 'en' }) {
  const L = (a: string, f: string, e: string) => (lang === 'ar' ? a : lang === 'fr' ? f : e);
  const lo = sizes[0] ?? 5, hi = sizes[sizes.length - 1] ?? 30;
  const copy = {
    orbit: [L('كل عطر عندو نجوم صغار', 'Chaque parfum a ses petites étoiles', 'Every perfume has its little stars'), L('القنينة الكبيرة فالوسط، ودايرين بيها قنينات صغار من نفس العطر. اختار الحجم اللي يناسبك وجربو.', 'Le grand flacon au centre, et autour, de petits flacons du même parfum. Choisissez votre taille et essayez.', 'The big bottle in the middle, and around it small vials of the same perfume. Pick your size and try it.')],
    drop: [L('قطرة وحدة كتبدا الحكاية', 'Une seule goutte commence l’histoire', 'One drop starts the story'), L('من القنينة الأصلية كتطيح قطرة، وكتولي دوائر ديال الضو: كل دائرة حجم. اختار دائرتك.', 'Une goutte tombe du flacon d’origine et devient des cercles de lumière : chaque cercle est une taille.', 'A drop falls from the original bottle and becomes rings of light: each ring is a size.')],
    genie: [L('شبيك لبيك… العطر بين يديك', 'Vos vœux exaucés… le parfum entre vos mains', 'Your wish… the perfume in your hands'), L('كيطلع دخان ذهبي من القنينة بحال الجني، وكيولي قنينات صغار. تمنى الحجم اللي بغيتي.', 'Une brume dorée s’élève du flacon comme un génie et devient de petits flacons. Faites votre vœu de taille.', 'A golden mist rises from the bottle like a genie and becomes small vials. Wish for your size.')],
  }[v];
  const text = (
    <div className="dz-text">
      <span className="dz-kick">{L('التقسيمات', 'Décants', 'Decants')}</span>
      <h2>{copy[0]}</h2>
      <p>{copy[1]}</p>
      <p className="dz-range"><b className="latin">{lo}–{hi} ml</b>{L(' · مقسومين من القنينة الأصلية', ' · prélevés du flacon d’origine', ' · taken from the original bottle')}</p>
      <Link href="/discovery" className="dz-cta">{L('اختار عطر وجربو', 'Choisir et essayer', 'Pick one and try it')}</Link>
    </div>
  );
  const vial = (ml: number, k: number) => (
    <span className="dz-vial" key={ml} style={{ ['--k' as any]: k, ['--h' as any]: `${34 + (ml / hi) * 46}px`, ['--tint' as any]: bottle.tint }}>
      <i className="dz-cap" /><i className="dz-glass"><i className="dz-juice" /></i><b className="latin">{ml}<small>ml</small></b>
    </span>
  );
  return (
    <section className="container a-sec" aria-label={L('التقسيمات', 'Décants', 'Decants')}>
    <div className={`dz dz-${v}`}>
      <div className="dz-stars" aria-hidden />
      <div className="dz-art" aria-hidden>
        {v === 'orbit' && <>
          {sizes.map((ml, k) => <span key={ml} className="dz-ring" style={{ ['--k' as any]: k, ['--n' as any]: sizes.length }}><span className="dz-sat">{vial(ml, k)}</span></span>)}
          <img className="dz-bottle" src={bottle.url} alt="" />
        </>}
        {v === 'drop' && <>
          <img className="dz-bottle" src={bottle.url} alt="" />
          <span className="dz-bead" />
          <span className="dz-pool">{sizes.map((ml, k) => <span key={ml} className="dz-ripple" style={{ ['--k' as any]: k, ['--n' as any]: sizes.length }}><b className="latin">{ml} ml</b></span>)}</span>
        </>}
        {v === 'genie' && <>
          <span className="dz-smoke"><i /><i /><i /><i /></span>
          <span className="dz-cloud">{sizes.map((ml, k) => vial(ml, k))}</span>
          <img className="dz-bottle" src={bottle.url} alt="" />
        </>}
      </div>
      {text}
    </div>
    </section>
  );
}
