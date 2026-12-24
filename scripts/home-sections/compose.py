import sys,os
from PIL import Image,ImageFilter
import numpy as np
os.chdir('/root/src'); D='/root/work/arzen-os/public/home-notes'; os.makedirs(D,exist_ok=True)
def L(n):
    o=Image.open(f'/root/r/cut_{n}.png'); a=np.asarray(o.getchannel('A')).astype(np.float32)/255; a=np.clip((a-.45)/.45,0,1)
    m=Image.fromarray((a*255).astype('uint8')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.8)); 
    lab=np.asarray(m)>40
    from scipy.ndimage import label; q,k=label(lab); s=np.bincount(q.ravel()); s[0]=0; keep=s>max(s)*.02
    m=Image.fromarray((np.asarray(m)*keep[q]).astype('uint8')); o.putalpha(m); return o.crop(m.getbbox())
def put(c,n,cx,cy,w,rot=0,flip=False,sh=True):
    o=L(n) if isinstance(n,str) else n
    if flip:o=o.transpose(Image.FLIP_LEFT_RIGHT)
    if rot:o=o.rotate(rot,expand=True,resample=Image.BICUBIC)
    o=o.resize((w,o.height*w//o.width),Image.LANCZOS); x,y=cx-o.width//2,cy-o.height//2
    if sh and c.getbbox(): # soft contact shade only over what is already there
        s=Image.new('L',c.size,0); s.paste(o.getchannel('A'),(x+6,y+10)); s=s.filter(ImageFilter.GaussianBlur(14)); under=np.asarray(c.getchannel('A')).astype(float)/255
        k=1-.42*np.asarray(s)/255*under; r=np.asarray(c).astype(np.float32).copy(); r[...,:3]*=k[...,None]; c.paste(Image.fromarray(r.astype('uint8')))
    t=Image.new('RGBA',c.size); t.paste(o,(x,y)); c.alpha_composite(t)
C={}
def new(n): C[n]=Image.new('RGBA',(720,640)); return C[n]
c=new('flower'); put(c,'rose',400,290,520,38); put(c,'bloom',250,425,400)
c=new('vanilla'); put(c,'vanilla',360,330,690)
c=new('amber'); put(c,'amber2',465,280,400); put(c,'amber3',275,365,430)
c=new('citrus'); put(c,'lemon',285,280,440); put(c,'berg',480,410,320)
c=new('oud'); put(c,'oud',360,330,680)
# shadow left between the chips and a grey crumb behind the tip: erased along the chips' own edges
from PIL import ImageDraw
e=Image.new('L',(2880,2560)); d=ImageDraw.Draw(e)
for p in ([(406,690),(398,745),(386,775),(366,820),(362,868),(338,908),(420,893),(480,882),(560,876),(560,690)],[(60,80),(196,80),(165,118),(120,166),(72,218),(50,226)]): d.polygon([(x+920,y+600) for x,y in p],fill=255)
e=e.resize((720,640),Image.LANCZOS); q=np.asarray(c).copy(); q[...,3]=(q[...,3]*(1-np.asarray(e)/255.)).astype('uint8'); C['oud']=Image.fromarray(q)
if os.path.exists('/tmp/musk.png'): C['musk']=Image.open('/tmp/musk.png').convert('RGBA'); b=C['musk'].getbbox(); m=C['musk'].crop(b); m.thumbnail((620,560),Image.LANCZOS); C['musk']=Image.new('RGBA',(720,640)); C['musk'].paste(m,((720-m.width)//2,(640-m.height)//2)); q=np.asarray(C['musk']).astype(np.float32).copy(); q[...,:3]=255*np.clip((q[...,:3]/255-.05)*1.24*np.array([1.03,1.0,.95]),0,1)**.9; C['musk']=Image.fromarray(q.astype('uint8')) # white musk, warm
o=Image.new('RGB',(1440+720,1280),'#f6f1e9')
for i,(n,c) in enumerate(C.items()): c.save(f'{D}/{n}.webp',quality=88,method=5); o.paste(c,(i%3*720,i//3*640),c)
o.resize((1080,640),Image.LANCZOS).save('/tmp/d.jpg',quality=90)
