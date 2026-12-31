import { useNonce } from './LLink';

/**
 * What the hero's own script sets once it has loaded, set while the page is being read instead (ADR-120): the see-through
 * header, the phone layout, the place of the first bottle and of the arch round it. Without it the page is drawn twice: everything jumps by the
 * height of the header and the bottle only shows after all the scripts. Same sums as `frameOf` in HeroMotion.
 */
type Box = readonly [centre: number, top: number, base: number];
/** Plain text, so that the build cannot rewrite it with helpers the page does not have yet. */
const SRC = `function(cls,box,hmin,rtl,arch){
var el=document.currentScript.parentElement,hdr=document.querySelector('.m-header'),html=document.documentElement;
if(!el||!hdr)return;
html.classList.add.apply(html.classList,cls);
var hh=hdr.offsetHeight;html.style.setProperty('--hdr-h',hh+'px');
var r=el.getBoundingClientRect(),ph=r.width<700;
if(ph){el.classList.add('hmo-ph');r=el.getBoundingClientRect()}
if(!box)return;
var W=r.width,H=r.height,base=H*(ph?.6:.93),tgt=Math.min(base-hh-(ph?14:H*.05),ph?W*.82:H*.8,arch?(base-hh-4)/1.2:1e9);
var side=Math.min(W*.3,Math.max(W*.2,tgt/hmin*.5)),cx=ph?W/2:rtl?side:W-side,sz=tgt/(box[2]-box[1]);
el.style.setProperty('--bx',cx.toFixed(1)+'px');el.style.setProperty('--by',base.toFixed(1)+'px');el.style.setProperty('--bt',tgt.toFixed(1)+'px');
el.style.setProperty('--l-w',sz.toFixed(1)+'px');el.style.setProperty('--l-x',(cx-box[0]*sz).toFixed(1)+'px');el.style.setProperty('--l-y',(base-box[2]*sz).toFixed(1)+'px');
}`;
/** `lead`: the box of the bottle on show before the first spray; null when the scene places its own pictures. */
export function HeroEarly({ cls, lead, hmin = 1, rtl, arch = false }: { cls: string[]; lead: Box | null; hmin?: number; rtl: boolean; /** the arch stands round the bottle: leave room for its point */ arch?: boolean }) {
  const nonce = useNonce();
  return <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: `(${SRC})(${JSON.stringify(cls)},${JSON.stringify(lead)},${hmin},${rtl},${arch})` }} />;
}
