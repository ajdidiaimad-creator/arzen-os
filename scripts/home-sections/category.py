import sys; sys.path.insert(0,'/root/r')
from scenery import *; from dolls import figure,GREEN,RED
who,sea,q=sys.argv[1:4]; reset(); W=sea=='winter'
if W:
    world('#9fc2ea','#ffe6c8',1.0); g,at=ground(-9,9,-3.2,24,[(0,0,.05,1.6),(-2.6,2.4,.5,2),(2.8,2.6,.5,2)],res=(520,300),amp=.09)
    for i,(x,y,h,w) in enumerate({'w':[(-1.75,2.6,3.0,1.),(1.9,4.2,2.8,.95),(3.0,2.2,3.2,1.1),(-3.4,5,3,1)],'m':[(1.75,2.5,3.1,1.),(-1.9,4.0,2.9,.95),(-3.2,2.4,3.2,1.1),(3.4,5,3,1)],'u':[(-1.9,2.6,3.1,1.),(1.95,2.7,3.0,1.),(-.3,6,2.8,.9),(3.4,5,3,1)]}[who]): tree((x,y,at(x,y)-.05),h,w,i+20,22)
    mountains(24,-40,40,9.5,16,{'w':5,'m':9,'u':12}[who],mountainmat(.45),fr=.10)
    kx,ky={'w':(1.35,3.0),'m':(-1.4,3.0),'u':(.2,4.2)}[who]; kasbah((kx,ky,at(kx,ky)-.06),.85,-.2 if kx>0 else .25)
else:
    world('#fff6e8','#fbeedd',.8); at=lambda x,y:0
    fl=mat('floor','#e7d3b4',rough=.55,noise=.08,nscale=3,bump=.15,bscale=20); wl=mat('wall','#ead9bf',rough=.9,noise=.07,nscale=2,bump=.35,bscale=12)
    mesh('f',[(-9,-6,0),(9,-6,0),(9,2.2,0),(-9,2.2,0)],[(0,1,2,3)],fl); mesh('w',[(-9,2.2,0),(9,2.2,0),(9,2.2,9),(-9,2.2,9)],[(0,1,2,3)],wl)
    r=1.12
    for k,(rr,th) in enumerate([(1.0,.05),(1.13,.03),(1.2,.015)]):
        pts=[(-r*rr*.82,2.17,0),(-r*rr*.82,2.17,1.75-r*rr*.44),(-r*rr*.9,2.17,1.75-r*rr*.44)]+[(r*rr*math.cos(a),2.17,1.75+r*rr*math.sin(a)*1.08) for a in np.linspace(math.pi+.42,-.42,60)]+[(r*rr*.9,2.17,1.75-r*rr*.44),(r*rr*.82,2.17,1.75-r*rr*.44),(r*rr*.82,2.17,0)]
        tube(pts,th,mat('stucco','#f4e8d3',rough=.85,bump=.3),raw=True,c=12)
    tl=[mat('z%d'%i,c,rough=.18,coat=.6) for i,c in enumerate(['#1f5a48','#f1e7d3','#8a1d33','#c99a45'])]
    for i in range(-14,15):
        if abs(i*.3)<r*.95: continue
        for j in range(2):
            o=box((i*.3+(.15 if j else 0),2.17,.02+j*.15),(.2,.04,.2),tl[(i*3+j)%4],bev=.008); o.rotation_euler=(0,math.pi/4,0); o.location.z=.14+j*.15; o.location.x-=.1
if who in 'mw':
    e,h=figure(who,wave=who=='m',pal=GREEN if who=='m' else RED); e.location=(0,0,at(0,0)-.015); e.rotation_euler=(0,0,.10 if who=='m' else -.08); h.rotation_euler=(.03,0,.06 if who=='m' else -.10)
    s=-1 if who=='w' else 1; lantern((.80*s,-.18,at(.8*s,-.18)-.02),.72,6 if W else 5,.3)
else:
    e,h=figure('m',pal=GREEN); e.location=(.47,.06,at(.47,.06)-.015); e.rotation_euler=(0,0,-.32); h.rotation_euler=(.03,0,-.22)
    e,h=figure('w',pal=RED); e.location=(-.50,-.04,at(-.5,0)-.015); e.rotation_euler=(0,0,.28); h.rotation_euler=(.03,0,.20)
    lantern((.0,-.72,at(0,-.72)-.02),.50,4,.3)
if W:
    area((-4,-5,5),(0,0,.9),2.6,620,'#ffe6c6'); area((5,-2,3.5),(0,0,1),3,170,'#cfe0ff'); area((2.5,5,5),(0,0,1.2),3,520,'#ffd9ae')
else: area((-3.4,-4.5,4.6),(0,0,.9),2.0,430,'#ffe9cd'); area((4,-3,3),(0,0,1),3,90,'#fff3e2')
z=1.02; wd={'m':2.75,'w':2.75,'u':3.0}[who]; camera((0,-6.6,1.45),(0,0,z+.02),lens=36*6.6/(wd*4/3),fstop=1.1,focus=6.5)
sc=1 if q=='f' else .3; render(f'/tmp/c_{who}_{sea}_{q}.png',int(810*sc),int(1080*sc),32 if q=='f' else 16,exposure=.85 if W else .8,look='AgX - Punchy')
