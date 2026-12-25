'use client';
/**
 * ADR-110: the living fingerprint of the home quiz. A height map (public/home-quiz/print.webp) drawn by one shader: ridges start as
 * hairlines, ink spreads from the core with each answer in that answer's colour, and at the end the ridges part to let the bottle through.
 * Draws only while on screen. Reduced motion: no drift, every change is immediate. Without WebGL the plain print shows (CSS).
 */
import { useEffect, useRef } from 'react';

export interface PrintState { /** ink colours, core outwards */ inks: string[]; /** colour being considered */ hover: string | null; open: boolean }
/** radius the ink has reached after n answers */
const REACH = [0, 0.36, 0.6, 0.82, 1.3];

const VERT = `#version 300 es
in vec2 a; out vec2 v; void main(){ v = vec2(a.x*.5+.5, .5-a.y*.5); gl_Position = vec4(a,0.,1.); }`;
const FRAG = `#version 300 es
precision highp float; in vec2 v; out vec4 o;
uniform sampler2D T; uniform float t, front, open, dark; uniform vec3 C[4]; uniform vec3 P; uniform vec3 ptr;
float h2(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return ns(p)*.6+ns(p*2.1+7.)*.3+ns(p*4.3+3.)*.1; }
void main(){
  vec2 c = vec2(.507,.45), q = v - c;
  vec2 d = v - ptr.xy; d.y *= 1.25; float press = exp(-dot(d,d)/.012)*ptr.z;
  // the ridges part round the bottle
  float m = length(q/vec2(.34,.47)), hole = .74*open, r0 = .42*open; // r0: the core itself goes, or it would smear round the edge
  float k = m > 1e-4 ? mix((max(0.,m-hole)*(1.75-r0)/(1.75-hole)+r0)/m, 1., step(1.75,m)) : 0.;
  vec2 p = c + q*mix(1., k, step(.0001,open));
  p += (vec2(fb(v*3.+vec2(t*.05,0.)), fb(v*3.+vec2(9.,t*.045)))-.5)*.022;
  p -= normalize(d+1e-5)*press*.012;
  float g = fb(v*5.+2.), r = length((v-c)/vec2(.5,.56)) + (g-.5)*.16;
  float hgt = texture(T, clamp(p,.004,.996)).r;
  float ink = smoothstep(.05,-.05, r-front);
  float edge = smoothstep(.72,1.02, length((v-vec2(.5,.485))/vec2(.5,.515)) + (fb(v*9.)-.5)*.22);
  float th = mix(.86,.45,ink) - press*.22 + edge*.62 + (ns(v*60.)-.5)*.10*ink;
  float w = max(fwidth(hgt)*.9,.02);
  float line = smoothstep(th-w, th+w, hgt) * (1.-smoothstep(.93,1.,edge));
  line *= smoothstep(hole-.02, hole+.10, m + (1.-open));
  vec3 col = mix(C[0],C[1],smoothstep(.30,.42,r)); col = mix(col,C[2],smoothstep(.54,.66,r)); col = mix(col,C[3],smoothstep(.76,.88,r));
  col *= 1. - .22*ns(v*26.)*(1.-dark);
  col = mix(col, mix(col*1.25, vec3(1.,.93,.84), .36), dark);
  vec3 pale = mix(P, vec3(1.,.93,.84)*.5, dark);
  float al = line * mix(.95, mix(.96,.82,dark), ink);
  o = vec4(mix(pale,col,ink)*al, al);
}`;

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

export function QuizPrint({ state }: { state: PrintState }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const want = useRef(state);
  const poke = useRef<() => void>(() => {});
  useEffect(() => { want.current = state; poke.current(); }, [state]);

  useEffect(() => {
    const cv = ref.current!; const box = cv.parentElement!;
    const gl = cv.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' });
    if (!gl) { box.classList.add('no-gl'); return; }
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const make = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { box.classList.add('no-gl'); return; }
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); const at = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(pr, n);
    const U = { t: u('t'), front: u('front'), open: u('open'), dark: u('dark'), C: u('C'), P: u('P'), ptr: u('ptr') };
    gl.uniform3fv(U.P, rgb('#b9a78c'));

    const paper = rgb('#b9a78c');
    const col = new Float32Array(12); for (let i = 0; i < 4; i++) col.set(paper, i * 3);
    let front = 0, open = 0, t = 0, last = 0, raf = 0, ready = false, seen = false;
    const ptr = { x: .5, y: .5, z: 0, on: 0 };
    const size = () => { const d = Math.min(devicePixelRatio || 1, 1.75), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d); if (w && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); } };
    const draw = (now: number) => {
      raf = 0; if (!ready) return;
      const dt = Math.min(.05, last ? (now - last) / 1000 : .016); last = now; if (!still) t += dt;
      const s = want.current, n = s.inks.length, ease = (v: number, to: number, rate: number) => (still ? to : v + (to - v) * (1 - Math.exp(-dt * rate)));
      // hovering a choice lets a little of its colour into the next ring
      front = ease(front, REACH[n] + (s.hover && n < 4 ? .15 : 0), 2.6); open = ease(open, s.open ? 1 : 0, 2.2); ptr.z = ease(ptr.z, ptr.on, 7);
      for (let i = 0; i < 4; i++) { const to = i < n ? rgb(s.inks[i]) : s.hover ? rgb(s.hover) : null; if (to) for (let j = 0; j < 3; j++) col[i * 3 + j] = ease(col[i * 3 + j], to[j], 9); }
      size();
      gl.uniform1f(U.t, t); gl.uniform1f(U.front, front - .06); gl.uniform1f(U.open, open); gl.uniform1f(U.dark, Math.min(1, open * 1.15));
      gl.uniform3fv(U.C, col); gl.uniform3f(U.ptr, ptr.x, ptr.y, ptr.z);
      gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!still) kick();
    };
    const kick = () => { if (!raf && ready && seen && !document.hidden) raf = requestAnimationFrame(draw); };
    poke.current = kick;

    const img = new Image(); img.decoding = 'async';
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      ready = true; kick();
    };
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; last = 0; if (seen && !img.src) img.src = '/home-quiz/print.webp'; kick(); }, { rootMargin: '300px 0px' });
    io.observe(cv);
    const vis = () => { last = 0; kick(); };
    // the box is turned, so the pointer is brought back into the print's own axes
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && e.type === 'pointermove' && !e.isPrimary) return;
      const r = cv.getBoundingClientRect(), a = -(parseFloat(getComputedStyle(box).getPropertyValue('--turn')) || 0) * Math.PI / 180;
      const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
      ptr.x = (x * Math.cos(a) - y * Math.sin(a)) / cv.clientWidth + .5; ptr.y = (x * Math.sin(a) + y * Math.cos(a)) / cv.clientHeight + .5; ptr.on = still ? 0 : 1;
    };
    const out = () => { ptr.on = 0; };
    cv.addEventListener('pointermove', move); cv.addEventListener('pointerdown', move); cv.addEventListener('pointerleave', out); cv.addEventListener('pointercancel', out);
    document.addEventListener('visibilitychange', vis); addEventListener('resize', kick);
    return () => { cancelAnimationFrame(raf); ready = false; io.disconnect(); document.removeEventListener('visibilitychange', vis); removeEventListener('resize', kick); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerdown', move); cv.removeEventListener('pointerleave', out); cv.removeEventListener('pointercancel', out); };
  }, []);
  return <canvas ref={ref} className="sq-cv" aria-hidden="true" />;
}
