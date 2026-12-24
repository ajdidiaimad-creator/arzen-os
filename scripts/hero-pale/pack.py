import sys,glob,os
import numpy as np
from PIL import Image
D='arzen/public/hero-pale/';os.makedirs(D,exist_ok=True);P=800
def grain(im,s=1.1): # fine photographic grain: hides 8-bit steps in the soft wall
    a=np.asarray(im.convert('RGB')).astype(np.float32);r=np.random.default_rng(1).normal(0,s,a.shape[:2]+(1,));return Image.fromarray((a+r+.5).clip(0,255).astype('uint8'))
for f in sys.argv[1:]:
    b=os.path.basename(f)[:-4]
    if b.endswith('-wide'):
        im=grain(Image.open(f));k=b[:-5];w=round(5.9*620)
        im.crop((im.width-w,0,im.width,im.height)).save(f'{D}{k}-ar.webp',quality=94,method=6);im.crop((0,0,w,im.height)).save(f'{D}{k}-fr.webp',quality=94,method=6)
    elif b.endswith('-phone'):grain(Image.open(f)).save(f'{D}{b}.webp',quality=94,method=6)
    else:
        im=Image.open(f);im.save(f'{D}{b}.webp',quality=90,alpha_quality=100,method=6)
        im.resize((round(im.width*.7),round(im.height*.7)),Image.LANCZOS).save(f'{D}{b}-m.webp',quality=88,alpha_quality=100,method=6)
