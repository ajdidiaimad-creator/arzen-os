from PIL import Image,ImageDraw,ImageFilter
import numpy as np
from rembg import remove,new_session
s=new_session('isnet-general-use'); F=[l.strip() for l in open('/tmp/nl')]; K=1254/470
# name: (file index, box in 470-grid, polygon to keep or None)
J={'rose':(3,(312,255,462,450),None),'vanilla':(11,(236,285,456,410),None),'amber1':(29,(82,340,192,442),None),'amber2':(8,(300,345,410,440),None),'amber3':(28,(278,320,390,414),None),
'lemon':(57,(350,250,470,372),None),'berg':(57,(245,308,335,402),None),'oud':(29,(278,332,458,436),None),'orange':(49,(18,240,175,385),None),'oud2':(0,(290,265,466,415),None),'bloom':(8,(4,285,172,440),None),'wjas':(4,(262,215,385,300),None)}
import sys
W=[]
if len(sys.argv)>1: J={k:v for k,v in J.items() if k in sys.argv[1:]}
for n,(i,b,_) in J.items():
    im=Image.open(F[i]).convert('RGB').crop([round(x*K) for x in b]); big=im.resize((im.width*2,im.height*2),Image.LANCZOS)
    o=remove(big,session=s,post_process_mask=False); o.save(f'/root/r/cut_{n}.png'); W.append(o)
c=Image.new('RGB',(1800,1350),(240,240,240)); 
for k,o in enumerate(W):
    t=o.copy(); t.thumbnail((440,440)); c.paste(t,(k%4*450,k//4*450),t)
c.save('/tmp/d.jpg')
