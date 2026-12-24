'use client';
import Link from '@/components/LLink';
import { useEffect, useRef, useState } from 'react';
import type { Lang } from '@/lib/i18n';

/**
 * ADR-099 — the logo becomes part of the palace. The real ARZEN letters (traced from the official logo,
 * public/brand/arzen-word.svg) stand on the marble floor as thick gold letters: sun through the lattice on them,
 * contact shadows and a reflection on the polished floor, a silk ribbon passing in front of some letters and behind
 * others. The light follows the pointer (on touch screens it drifts by itself). three.js is loaded only when the hero
 * is on screen; until then the scene is the photo and the words, so the page is usable at once.
 */
const BG = '/brand/hero-monument.jpg';
const BG_W = 1212, BG_H = 770;
/** where the letters stand in the photo (fraction of its height): on the floor, just in front of the wall */
const STAND = 0.875;

type Txt = { kick: string; small: string; big: string; cta: string; link: string };

function layout(W: number, H: number) {
  const phone = W < 761;
  const posX = phone ? 0.72 : 0.5;
  const s = Math.max(W / BG_W, H / BG_H);
  const top = H - BG_H * s; // background is anchored to the bottom
  return { phone, posX, base: (top + BG_H * s * STAND) / H, width: phone ? 0.97 : 0.8 };
}

export function HeroMonument({ lang, text }: { lang: Lang; text: Txt }) {
  const wrap = useRef<HTMLElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [posX, setPosX] = useState(0.5);

  useEffect(() => {
    const el = wrap.current, c = cv.current; if (!el || !c) return;
    let stop = () => {};
    let started = false;
    const start = async () => {
      if (started) return; started = true;
      const THREE = await import('three');
      const { SVGLoader } = await import('three/examples/jsm/loaders/SVGLoader.js');
      const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
      const { mergeGeometries } = await import('three/examples/jsm/utils/BufferGeometryUtils.js');
      const svgText = await (await fetch('/brand/arzen-word.svg')).text();
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const touch = window.matchMedia('(hover: none)').matches;

      const renderer = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;

      // ---- letters: the official word, extruded with a soft bevel
      const data = new SVGLoader().parse(svgText);
      const geos: InstanceType<typeof THREE.ExtrudeGeometry>[] = [];
      for (const p of data.paths) for (const sh of SVGLoader.createShapes(p)) {
        geos.push(new THREE.ExtrudeGeometry(sh, { depth: 260, bevelEnabled: true, bevelThickness: 9, bevelSize: 7, bevelSegments: 2, curveSegments: 10 }));
      }
      const g = mergeGeometries(geos); geos.forEach((x) => x.dispose());
      g.computeBoundingBox();
      const bb = g.boundingBox!;
      g.translate(-(bb.min.x + bb.max.x) / 2, -bb.max.y, -(bb.min.z + bb.max.z) / 2); // svg y grows down: max.y is the baseline
      const L = 10, k = L / (bb.max.x - bb.min.x);
      const gold = new THREE.MeshPhysicalMaterial({ color: 0xcf9d48, metalness: 1, roughness: 0.2, clearcoat: 0.5, clearcoatRoughness: 0.15, envMapIntensity: 1.35 });
      const word = new THREE.Mesh(g, gold);
      word.scale.set(k, -k, k); // flip svg y up
      word.castShadow = true; word.receiveShadow = true;
      const H = (bb.max.y - bb.min.y) * k, D = (bb.max.z - bb.min.z) * k;
      const group = new THREE.Group(); group.add(word); scene.add(group);
      let YAW = -0.2; // turned a little so the thickness reads

      // reflection in the polished marble: the same word upside down, faint
      const reflM = new THREE.MeshPhysicalMaterial({ color: 0xc89a52, metalness: 1, roughness: 0.4, transparent: true, opacity: 0.28, depthWrite: false });
      reflM.onBeforeCompile = (sh) => { // fade the reflection away from the floor line
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWy;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWy = (modelMatrix * vec4(transformed, 1.0)).y;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWy;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= smoothstep(-0.9, 0.0, vWy);');
      };
      const refl = new THREE.Mesh(g, reflM);
      refl.scale.set(k, k, k); group.add(refl);

      // contact shadows on the real floor
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 14), new THREE.ShadowMaterial({ color: 0x5a3c1c, opacity: 0.32 }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = 0.001; floor.receiveShadow = true; group.add(floor);

      // ---- the sun through the lattice: a spot light with a lattice cookie, same direction as the wall shadows (from upper left)
      const cookie = document.createElement('canvas'); cookie.width = cookie.height = 512;
      const cx = cookie.getContext('2d')!;
      cx.fillStyle = '#5a4a3a'; cx.fillRect(0, 0, 512, 512);
      cx.filter = 'blur(10px)'; cx.fillStyle = '#fff';
      for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) { cx.beginPath(); cx.ellipse(40 + x * 86 + (y % 2) * 43, 40 + y * 86, 30, 34, 0.5, 0, 6.283); cx.fill(); }
      const tex = new THREE.CanvasTexture(cookie); tex.colorSpace = THREE.SRGBColorSpace;
      const sun = new THREE.SpotLight(0xfff0d2, 900, 0, 0.42, 0.55, 1.6);
      sun.position.set(-9, 13, 10); sun.target.position.set(0, 0.8, 0); sun.map = tex;
      sun.castShadow = true; sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048); sun.shadow.bias = -0.0004; sun.shadow.radius = 4;
      group.add(sun, sun.target);
      const glint = new THREE.PointLight(0xffe2a8, 40, 0, 1.6); glint.position.set(3, 3, 6); group.add(glint);
      scene.add(new THREE.HemisphereLight(0xfff6ea, 0xcbb79c, 0.6));

      // ---- silk: a wide sheer ribbon weaving through the letters
      const SEG = touch ? 140 : 220;
      const silkG = new THREE.PlaneGeometry(1, 1, SEG, 10);
      const edge = document.createElement('canvas'); edge.width = 4; edge.height = 64;
      const ex = edge.getContext('2d')!; const eg = ex.createLinearGradient(0, 0, 0, 64);
      eg.addColorStop(0, '#000'); eg.addColorStop(0.22, '#bbb'); eg.addColorStop(0.5, '#fff'); eg.addColorStop(0.78, '#bbb'); eg.addColorStop(1, '#000');
      ex.fillStyle = eg; ex.fillRect(0, 0, 4, 64);
      const edgeT = new THREE.CanvasTexture(edge);
      const silk = new THREE.Mesh(silkG, new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color(0xfff1df), transparent: true, opacity: 0.92, alphaMap: edgeT, emissive: new THREE.Color(0x2a2620), side: THREE.DoubleSide, depthWrite: false }));
      silk.castShadow = true; silk.renderOrder = 2; group.add(silk);
      const sp = silkG.attributes.position as InstanceType<typeof THREE.BufferAttribute>;
      const base = Float32Array.from(sp.array as Float32Array);
      const shapeSilk = (t: number) => {
        for (let i = 0; i < sp.count; i++) {
          const u = base[i * 3] + 0.5, v = base[i * 3 + 1] + 0.5; // 0..1 along, 0..1 across
          const x = -L * 0.7 + u * L * 1.4;
          const w = (0.38 + 0.16 * Math.sin(u * 5 + t * 0.6)) * Math.min(1, u * 6, (1 - u) * 6);
          // in front of A, behind R, in front of Z/E, behind N
          const z = Math.sin(u * 7.6 - 0.9 + t * 0.12) * (D * 0.5 + 0.55) + 0.35 * Math.sin(v * 3 + u * 9 + t);
          const y = 0.12 + H * (0.22 + 0.4 * (0.5 + 0.5 * Math.sin(u * 3.1 + 0.6 + t * 0.2))) + (v - 0.5) * w + 0.07 * Math.sin(u * 22 + t * 1.7 + v * 2);
          sp.setXYZ(i, x, y, z);
        }
        sp.needsUpdate = true; silkG.computeVertexNormals();
      };
      shapeSilk(0);

      // ---- camera fitted so the letters stand on the photo's floor at a given width
      const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
      const pitch = -0.16;
      const v3 = new THREE.Vector3();
      const fit = () => {
        const W = el.clientWidth, Hh = el.clientHeight; if (!W || !Hh) return;
        renderer.setSize(W, Hh, false);
        camera.aspect = W / Hh;
        const lay = layout(W, Hh); setPosX(lay.posX); YAW = lay.phone ? -0.1 : -0.2;
        const t = Math.tan((camera.fov * Math.PI) / 360);
        const d = (L + 0.3) / (lay.width * 2 * t * camera.aspect);
        let cy = H * 0.6;
        for (let it = 0; it < 4; it++) {
          camera.position.set(0, cy, d); camera.rotation.set(pitch, 0, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
          v3.set(0, 0, D / 2).project(camera);
          const want = 1 - 2 * lay.base;
          cy += (v3.y - want) * d * t;
        }
        camera.position.set(0, cy, d); camera.updateMatrixWorld();
      };
      fit();
      const ro = new ResizeObserver(fit); ro.observe(el);

      // ---- light follows the pointer; drifts by itself on touch screens
      let px = 0.3, py = 0.3, tx = 0.3, ty = 0.3;
      const onMove = (e: PointerEvent) => { const r = el.getBoundingClientRect(); tx = ((e.clientX - r.left) / r.width) * 2 - 1; ty = ((e.clientY - r.top) / r.height) * 2 - 1; };
      if (!touch) el.addEventListener('pointermove', onMove);
      let raf = 0, visible = true, t0 = performance.now();
      const frame = (now: number) => {
        const t = (now - t0) / 1000;
        if (touch || reduce) { tx = Math.sin(t * 0.35) * 0.8; ty = -0.2 + Math.sin(t * 0.21) * 0.3; }
        px += (tx - px) * 0.06; py += (ty - py) * 0.06;
        glint.position.set(px * 7, 2.6 - py * 2, 5.5);
        sun.position.x = -9 + px * 2.5;
        group.rotation.y = YAW + px * 0.06;
        if (!reduce) shapeSilk(t);
        renderer.render(scene, camera);
        if (!reduce && visible) raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
      setReady(true);
      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !reduce) { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); } });
      io.observe(el);
      stop = () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); el.removeEventListener('pointermove', onMove); renderer.dispose(); pmrem.dispose(); g.dispose(); silkG.dispose(); tex.dispose(); };
    };
    const io0 = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io0.disconnect(); start().catch(() => {}); } });
    io0.observe(el);
    return () => { io0.disconnect(); stop(); };
  }, []);

  return (
    <section ref={wrap} className={`hm${ready ? ' is-ready' : ''}`} lang={lang}>
      <div className="hm-bg" style={{ backgroundImage: `url(${BG})`, backgroundPosition: `${posX * 100}% 100%` }} aria-hidden />
      <canvas ref={cv} className="hm-cv" role="img" aria-label="ARZEN Parfums" />
      <div className="container hm-copy">
        <span className="hm-kick">{text.kick}</span>
        <h1><span className="hm-small">{text.small}</span><span className="hm-big">{text.big}</span></h1>
        <div className="hm-ctas">
          <Link href="/shop" className="hp-btn">{text.cta}<span aria-hidden>←</span></Link>
          <Link href="/match" className="hp-link">{text.link}</Link>
        </div>
      </div>
    </section>
  );
}
