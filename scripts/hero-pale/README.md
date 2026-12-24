How the pale hero pictures (ADR-108) are made. Work folder: any empty folder with these scripts, `src/` holding the two unpacked brand image packs, and `r/`, `prof/`, `out/`.
1. `cut.py birefnet-general <img>` cuts one bottle from its photo (`pip install rembg[cpu]`), one per run: the model needs about 10 GB.
2. `prof.py` reads each bottle's outline, for the stand-in that casts its shadow.
3. `scene.py` renders with Blender (`pip install bpy==5.2.6`, Python 3.13): `<set>-base.png` empty and `<img>-sh.png` with the stand-in (500 px per bottle height), `<set>-phone.png`, and the wide scene in 8 strips `<set>-w0..7.png` joined by `stitch.py`.
4. `comp.py <img>…` puts the bottle over its shadow; `pack.py <png>…` writes the WebP files.
