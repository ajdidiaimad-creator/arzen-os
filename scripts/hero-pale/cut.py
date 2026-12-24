import sys,os,time
import numpy as np
from PIL import Image
from rembg import remove,new_session
from pymatting import estimate_foreground_ml
D='src/d/Dokhoni Website Images/';O='src/o/Osma Website Images/'
M={'dukhni-zomorod':D+'عطر زمرد','dukhni-private':D+'عطر برايفت 2 ديسمبر','dukhni-kahilan':D+'عطر كحيلان  -  100 مل  -  دخوني','dukhni-couture':D+'عطر كوتور','dukhni-queen':D+'عطر كوين',
'osma-amalfi':O+'عطر امالفي  -  75 مل','osma-rosa':O+'عطر روزا  -  75 مل','osma-baby-pink':O+'عطر بيبي بينك  -  75 مل','osma-paudree':O+'عطر بودري اف  -  75 مل','osma-musk-flower':O+'عطر مسك فلاور  -  75 مل'}
s=new_session(sys.argv[1]);os.makedirs('cut',exist_ok=True)
for k,p in [(sys.argv[2],M[sys.argv[2]])]:
    t=time.time();im=Image.open(p+'/02-luxury.png').convert('RGB')
    a=np.asarray(remove(im,session=s,only_mask=True)).astype(np.float64)/255
    f=estimate_foreground_ml(np.asarray(im)/255.,a)
    o=np.dstack([f,a]);Image.fromarray((o*255+.5).clip(0,255).astype('uint8'),'RGBA').save(f'cut/{k}.png')
    ys,xs=np.where(a>.5);print(k,xs.min(),xs.max(),ys.min(),ys.max(),round(time.time()-t,1),flush=True)
