import sys; sys.path.insert(0,'/root/r')
from scenery import *
shot=sys.argv[1]; q=sys.argv[2]; reset(); world('#9fc2ea','#ffe6c8',1.0)
BX=[-2.75,0,2.75]; H=1.9
m=[(BX[0],0,.20,1.5),(0,.1,.14,1.5),(BX[2],0,.20,1.5),(-4.6,1.6,.5,2.2),(4.8,1.8,.55,2.4),(1.4,3.2,.4,2.4)]
g,at=ground(-13,13,-4.5,26,m,res=(820,420) if q=='f' else (500,260),amp=.13)
W=lambda x,y,d=0:(x,y,at(x,y)-d)
if shot=='pos':
    print('BASE',[at(x,-.05) for x in BX]); sys.exit()
T=[(-4.35,1.3,3.0,1.0),(-1.42,1.25,2.75,.92),(1.45,1.9,3.05,1.0),(4.35,1.0,3.15,1.05),(-5.6,2.8,3.6,1.2),(5.7,3.0,3.9,1.25),(-3.2,4.2,2.6,.85),(.35,5.0,2.5,.85),(3.0,4.6,2.8,.9),(-6.8,.6,2.7,.95),(6.9,.8,2.8,.95),(-1.5,7.5,2.8,.95),(5.0,7.5,3.,1.),(-5.2,8,3.,1.)]
for i,(x,y,h,w) in enumerate(T): tree(W(x,y,.06),h,w,i,25 if i<6 else 20)
kasbah(W(-3.95,-.35,.05),.72,.28); kasbah(W(1.52,.35,.05),.66,-.18); kasbah(W(4.6,3.4,.1),.9,-.4); kasbah(W(-2.1,5.6,.1),1.1,.3)
lantern(W(-1.72,-.75,.03),.78,9,.2); lantern(W(.93,-.95,.03),.62,6,.5); lantern(W(3.86,-.7,.03),.86,10,.1); lantern(W(-3.62,-1.35,.03),.46,3.5,.7)
for i,(x,y,r) in enumerate([(-1.15,-1.1,.09),(-1.0,-1.0,.06),(1.45,-1.3,.10),(3.35,-1.35,.08),(-2.0,-1.6,.07),(.45,-1.7,.06)]): # pebbles under snow
    b=ball((x,y,at(x,y)+r*.15),r,snowmat(),scale=(1.4,1.1,.7)); displace(b,.04,.1)
mountains(25,-46,46,9.5,16,5,mountainmat(.42),fr=.10); mountains(37,-60,60,17,18,8,mountainmat(.66),fr=.07)
px=mat('proxy','#5a4a44',rough=.3)
for x in BX:
    p=box((x,-.0,at(x,-.05)-.05),(H*.2,H*.16,H),px,bev=.05); p.visible_camera=False; p.visible_glossy=False
area((-7,-8,7.5),(0,0,.5),4,2300,'#ffe2bd'); area((8,-3,6),(0,0,1),5,700,'#c9dcff'); area((3,14,9),(0,2,1),6,1600,'#ffd9ae')
sc=1 if q=='f' else .3; spp=32 if q=='f' else 16
zc=at(0,-.05)
if shot=='wide': camera((0,-9,1.55),(0,0,1.32),lens=36*9/9.8,fstop=.75,focus=9.0); w,h=2560,1102
else:
    x=BX[int(shot)]; camera((x*1.0,-9,1.5),(x,0,1.18),lens=36*9/3.35 if False else 36*9/(3.35*1.14),fstop=.9,focus=9.0); w,h=900,1026
render(f'/tmp/w_{shot}_{q}.png',int(w*sc),int(h*sc),spp,exposure=.95,look='AgX - Punchy')
from bpy_extras.object_utils import world_to_camera_view as wc
s=bpy.context.scene
for x in (BX if shot=='wide' else [BX[int(shot)]]):
    b=wc(s,s.camera,Vector((x,-.1,at(x,-.05)))); t=wc(s,s.camera,Vector((x,-.1,at(x,-.05)+H))); print('POS',shot,round(b.x,4),round(1-b.y,4),round(1-t.y,4))
