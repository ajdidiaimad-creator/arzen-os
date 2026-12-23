import Link from './LLink';

/**
 * Imaginative concepts for the home «التقسيمات» section (ADR-083/084), preview only with ?dec=orbit|drop|genie|garden|atelier|desert.
 * All three keep one message a visitor gets at once: small sizes (from the decants settings) taken from the real bottle.
 *  orbit — the vials circle the Ibraq bottle like planets on golden rings, in a starry black sky
 *  drop  — one golden drop falls from the bottle and spreads into rings of light, one ring per size
 *  genie — a golden mist rises from the bottle, like a genie's lamp, and becomes the small vials
 *  garden  — a palace garden at dusk: horseshoe arches, a fountain under the bottle, vials grow up like flowers
 *  atelier — an old perfumer's shop: wooden shelves whose vials light up one after another, a brass lamp, the bottle on the counter
 *  desert  — a desert night: moon, dunes, the vials hang like lanterns swaying above the bottle on the sand
 */
export const DREAMS = ['orbit', 'drop', 'genie', 'garden', 'atelier', 'desert'] as const;
export type Dream = (typeof DREAMS)[number];
type Bottle = { url: string; name: string; tint: string };

export function DecantDreams({ v, bottle, sizes, lang }: { v: Dream; bottle: Bottle; sizes: number[]; lang: 'ar' | 'fr' | 'en' }) {
  const L = (a: string, f: string, e: string) => (lang === 'ar' ? a : lang === 'fr' ? f : e);
  const lo = sizes[0] ?? 5, hi = sizes[sizes.length - 1] ?? 30;
  const copy = {
    orbit: [L('كل عطر عندو نجوم صغار', 'Chaque parfum a ses petites étoiles', 'Every perfume has its little stars'), L('القنينة الكبيرة فالوسط، ودايرين بيها قنينات صغار من نفس العطر. اختار الحجم اللي يناسبك وجربو.', 'Le grand flacon au centre, et autour, de petits flacons du même parfum. Choisissez votre taille et essayez.', 'The big bottle in the middle, and around it small vials of the same perfume. Pick your size and try it.')],
    drop: [L('قطرة وحدة كتبدا الحكاية', 'Une seule goutte commence l’histoire', 'One drop starts the story'), L('من القنينة الأصلية كتطيح قطرة، وكتولي دوائر ديال الضو: كل دائرة حجم. اختار دائرتك.', 'Une goutte tombe du flacon d’origine et devient des cercles de lumière : chaque cercle est une taille.', 'A drop falls from the original bottle and becomes rings of light: each ring is a size.')],
    genie: [L('شبيك لبيك… العطر بين يديك', 'Vos vœux exaucés… le parfum entre vos mains', 'Your wish… the perfume in your hands'), L('كيطلع دخان ذهبي من القنينة بحال الجني، وكيولي قنينات صغار. تمنى الحجم اللي بغيتي.', 'Une brume dorée s’élève du flacon comme un génie et devient de petits flacons. Faites votre vœu de taille.', 'A golden mist rises from the bottle like a genie and becomes small vials. Wish for your size.')],
    garden: [L('جنان القصر كيفيق بالريحة', 'Le jardin du palais s’éveille en parfum', 'The palace garden wakes up in scent'), L('تحت الأقواس، حدا الخصة، القنينات الصغار كيطلعو بحال الورد. قطف الحجم اللي عجبك.', 'Sous les arcs, près de la fontaine, les petits flacons poussent comme des fleurs. Cueillez votre taille.', 'Under the arches, by the fountain, the small vials grow like flowers. Pick your size.')],
    atelier: [L('دكان العطار… كل رف كيضوي', 'L’échoppe du parfumeur… chaque étagère s’allume', 'The perfumer’s shop… every shelf lights up'), L('بحال شي دكان قديم فالمدينة: الرفوف عامرين بالقنينات الصغار وكيضويو وحدة بوحدة. اختار من الرف.', 'Comme une vieille échoppe de la médina : les étagères pleines de petits flacons s’allument un à un. Servez‑vous.', 'Like an old shop in the medina: shelves full of small vials light up one by one. Take one from the shelf.')],
    desert: [L('ليلة فالصحرا، والقنينات فوانيس', 'Une nuit au désert, les flacons sont des lanternes', 'A desert night, the vials are lanterns'), L('تحت القمر وفوق الكثبان، القنينات الصغار معلقين بحال الفوانيس كيضويو الطريق. اختار فانوسك.', 'Sous la lune, au‑dessus des dunes, les petits flacons pendent comme des lanternes. Choisissez la vôtre.', 'Under the moon, above the dunes, the small vials hang like lanterns lighting the way. Choose yours.')],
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
        {v === 'garden' && <>
          <span className="dz-arches"><i /><i /><i /></span>
          <span className="dz-petals"><i /><i /><i /><i /><i /><i /></span>
          <span className="dz-beds" style={{ ['--n' as any]: sizes.length }}>{sizes.flatMap((ml, k) => [...(k === Math.ceil(sizes.length / 2) ? [<i key="gap" className="dz-gap" />] : []), <span key={ml} className="dz-flower" style={{ ['--k' as any]: k }}>{vial(ml, k)}<i className="dz-stem"><i /><i /></i></span>])}</span>
          <img className="dz-bottle" src={bottle.url} alt="" />
          <span className="dz-fountain"><i /><i /></span>
        </>}
        {v === 'atelier' && <>
          <span className="dz-lamp"><i /></span>
          <span className="dz-shelves">{[0, 1].map((r) => <span key={r} className="dz-shelf">{sizes.map((ml, k) => vial(ml, k + r * sizes.length))}</span>)}</span>
          <img className="dz-bottle" src={bottle.url} alt="" />
          <span className="dz-counter" />
        </>}
        {v === 'desert' && <>
          <span className="dz-moon" />
          <span className="dz-lanterns">{sizes.map((ml, k) => <span key={ml} className="dz-lantern" style={{ ['--k' as any]: k, ['--n' as any]: sizes.length }}>{vial(ml, k)}</span>)}</span>
          <span className="dz-dunes"><i /><i /></span>
          <img className="dz-bottle" src={bottle.url} alt="" />
        </>}
      </div>
      {text}
    </div>
    </section>
  );
}
