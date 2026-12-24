import json,glob,os
import numpy as np
from PIL import Image
CL={'osma-amalfi':.45,'osma-paudree':.55,'dukhni-queen':.35,'dukhni-couture':.35,'dukhni-private':.3,'dukhni-kahilan':.25,'osma-rosa':.35,'osma-musk-flower':.25}
for f in sorted(glob.glob('cut/*.png')):
    k=os.path.basename(f)[:-4];a=np.asarray(Image.open(f));m=a[...,3]>127
    ys,_=np.where(m);t,b=ys.min(),ys.max()+1;h=b-t
    lo=np.where(m[int(b-.12*h)])[0];cx=(lo.min()+lo.max()+1)/2
    rows=[]
    for i in range(0,61):
        y=min(b-1,max(t,int(b-1-i/60*(h-1))));xs=np.where(m[y])[0];rows.append([i/60,(xs.min()-cx)/h,(xs.max()+1-cx)/h])
    # the base of the photo is an ellipse seen from slightly above; keep the profile full down to the stone
    w=[r for r in rows if r[0]>=.05][0]
    for r in rows:
        if r[0]<.05:r[1]=max(min(r[1],0),w[1]) if r[0]==0 else w[1];r[2]=w[2]
    rows[0][1:]=[w[1]*.97,w[2]*.97]
    body=a[int(b-.6*h):int(b-.05*h),int(cx-.15*h):int(cx+.15*h),:3].reshape(-1,3).mean(0)
    O=k.startswith('osma');P=k=='dukhni-private'
    d=1. if O else .42 if P else .62
    json.dump(dict(rows=rows,color='#%02x%02x%02x'%tuple(int(v) for v in body),clear=CL.get(k,.08),sq=2 if O else 7 if P else 3,depth=d,t=int(t),b=int(b),cx=float(cx),hw=float(w[2])),open(f'prof/{k}.json','w'))
    print(k,h,cx,w,body.astype(int))
