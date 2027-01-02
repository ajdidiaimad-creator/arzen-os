# The store's own watches

`public/night/watch-*.webp` are 3D pictures of watches that were designed for this store. They are decoration, not products. The hands are left out, because `src/components/watch/HeroWatch.tsx` draws them on Morocco time.

Run these in this folder:

1. `node masks.cjs` (Playwright) writes the logo and the minute track as masks, from `logo.svg`.
2. Put Cormorant Garamond 500 here as `roman.ttf` (only for the Roman numerals of `ivory`).
3. `pip install bpy`, then `python watch.py emerald "$PWD/emerald.png" .8 40`. The names are emerald, blue, black and ivory; `.8` is the size (1 = 2000×3000) and `40` the samples. Save the result as WebP in `public/night`.

`watch.py` also writes `P.json`, the camera. After a change to the camera, copy it to `CAM` in `HeroWatch.tsx` so that the hands stay on the dial. To add a watch, add it to `VAR` in `watch.py` and to `HERO_WATCHES` in `src/lib/site-copy.ts`.
