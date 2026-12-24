"""The felt couple in Moroccan dress. Man: striped wool djellaba with its hood (qob) lying on the back, sfifa braid and
aakad knots, red fez, yellow pointed belgha. Woman: velvet takchita, an embroidered dfina open over a light tahtiya,
gold mdamma belt, wide sleeves, jewelled circlet and embroidered cherbil."""
import sys; sys.path.insert(0,'/root/r')
from lib import *
from lib import _m
import bmesh
F=-math.pi/2  # front
SK='#dda37b'
def rgb(h): return np.array(hexc(h)[:3])
def felt(n,c,noise=.16,**k): return mat('felt_'+n,c,rough=1,noise=noise,nscale=14,bump=.5,bscale=90,sheen=.35,**k)
def gold(): return mat('goldthread','#c9994a',rough=.36,metal=.85,bump=.5,bscale=300)
def paint(o,col):
    n=len(o.data.vertices); col=np.asarray(col,float); col=np.vstack([col,np.repeat(col[-1:],n-len(col),0)]) if len(col)<n else col
    a=o.data.color_attributes.new('Col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.hstack([col,np.ones((n,1))]).ravel()); o['painted']=1
def nap(o,n,L,w=.0011,lay=1.1):
    """felt nap; on painted cloth each fibre takes the colour below it"""
    if 'painted' not in o: return fuzz(o,n,L=L,w=w,lay=lay)
    base=np.empty(len(o.data.vertices)*4); o.data.color_attributes['Col'].data.foreach_get('color',base); base=base.reshape(-1,4)[:,:3]
    v,t=world_mesh(o); st=rng.bit_generator.state; q=fuzz(o,n,L=L,w=w,lay=lay)
    P=np.empty(n*15); q.data.vertices.foreach_get('co',P); P=P.reshape(n,5,3)[:,:2].mean(1)
    from mathutils.kdtree import KDTree
    kd=KDTree(len(v)); [kd.insert(p,i) for i,p in enumerate(v)]; kd.balance()
    c=np.array([base[kd.find(p)[1]%len(base)] for p in P]); c*=rng.uniform(.88,1.12,(n,1))
    paint(q,np.repeat(np.clip(c,0,1),5,0)); return q
# ---------------------------------------------------------------- head
def head(kind):
    skin=mat('skin',SK,rough=.85,vcol=True,bump=.22,bscale=140,sheen=.25,sss=.06); R=.265; ch=.10 if kind=='m' else .23
    k_=lambda z:1-ch*np.clip(-z/R,0,1)**1.7
    def fn(u,t):
        p=u*np.pi; z=R*1.03*np.cos(p); k=k_(z); return R*np.sin(p)*np.cos(t)*k,R*.95*np.sin(p)*np.sin(t)*k,z
    o=surf(fn,60,110,skin,'head'); v=np.array([p.co[:] for p in o.data.vertices]); k=np.zeros(len(v))
    for sx in(-1,1):
        d=np.linalg.norm((v-np.array([sx*.142,-.195,-.052]))*[1,1,1.15],axis=1); k=np.maximum(k,np.exp(-(d/.052)**2)*(.42 if kind=='m' else .62))
    paint(o,rgb(SK)*(1-k[:,None])+rgb('#d0604f')*k[:,None]); parts=[o]
    dark=mat('bead','#17100c',rough=.12,coat=1); br=mat('brow','#2a1a12',rough=1)
    def on(xx,zz,off=0):
        k=float(k_(zz)); y=-math.sqrt(max(0,1-(xx/(R*k))**2-(zz/(R*1.03))**2))*R*.95*k; return (xx,y-off,zz)
    if kind=='m':
        wh=mat('eyew','#f6efe6',rough=.25,coat=.6)
        for s in(-1,1):
            parts+= [ball(on(s*.086,.030,-.012),.031,wh,seg=28,scale=(1,.6,.86)), ball(on(s*.084,.030,.004),.0195,mat('iris','#2c170d',rough=.1,coat=1),seg=24,scale=(1,.55,1)),
                     ball(on(s*.084-.006,.038,.0150),.0046,mat('glint','#ffffff',emit=1.2),seg=10)]
            parts.append(tube([on(s*.121,.034,.004),on(s*.104,.054,.008),on(s*.084,.059,.009),on(s*.064,.053,.008),on(s*.052,.037,.004)],[.002,.0052,.0058,.0050,.002],dark,n=20,c=8))
            parts.append(tube([on(s*.138,.096,.004),on(s*.095,.121,.007),on(s*.050,.104,.005)],[.003,.0095,.0065],br,n=16,c=8))
    else:
        for s in(-1,1):
            parts.append(tube([on(s*.130,.035,.003),on(s*.110,.017,.004),on(s*.085,.011,.004),on(s*.055,.028,.003)],[.003,.0060,.0060,.003],dark,n=20,c=8))
            for ex,ez,l in [(.133,.033,1),(.121,.021,1),(.106,.013,.9),(.090,.010,.7)]: parts.append(tube([on(s*ex,ez,.003),on(s*(ex+.013*l),ez-.013*l,.006)],[.0028,.0010],dark,n=4,c=6))
            parts.append(tube([on(s*.138,.086,.004),on(s*.097,.107,.005),on(s*.052,.093,.004)],[.002,.0058,.0036],br,n=16,c=8))
    ns=mat('nose','#d48f69',rough=.85,sheen=.2,bump=.2)
    parts.append(tube([on(0,.030,-.006),on(0,.0,.004),on(0,-.024,.016),on(0,-.036,.010)],[.006,.0125,.021 if kind=='m' else .0175,.010],ns,n=22,c=20))
    for s in(-1,1): parts.append(ball(on(s*(.0185 if kind=='m' else .015),-.033,.004),.0110 if kind=='m' else .0090,ns,seg=16))
    if kind=='m': parts.append(tube([on(-.060,-.103,.022),on(-.026,-.127,.030),on(.026,-.127,.030),on(.060,-.103,.022)],[.002,.0085,.0085,.002],mat('lip','#b0584a',rough=.7),n=18,c=10))
    else:
        lp=mat('lipw','#a92f3b',rough=.45,coat=.2)
        parts.append(tube([on(-.044,-.087,.001),on(-.012,-.0935,.005),on(0,-.0970,.005),on(.012,-.0935,.005),on(.044,-.087,.001)],[.002,.0062,.0050,.0062,.002],lp,n=26,c=10))
        parts.append(tube([on(-.037,-.092,.001),on(0,-.1105,.006),on(.037,-.092,.001)],[.002,.0082,.002],lp,n=20,c=10))
    return parts,on,R
def hand(m,s,curl=.35,spread=.10,k=1.):
    """right hand for s=1: fingers up (+z), palm to the viewer (-y), thumb towards the body"""
    p=[ball((0,0,0),.05*k,m,seg=28,scale=(.92,.52,1.05))]
    for i,(x,l) in enumerate([(-.034,.062),(-.012,.072),(.011,.068),(.032,.053)]):
        a=(x/.034)*spread*1.6; b=[(x*k,0,.030*k)]
        for q in (.5,1.): b.append(((x+math.sin(a)*l*q)*k,-curl*l*q*q*k,(.030+l*q*math.cos(curl*q))*k))
        p.append(tube(b,[.0155*k,.0150*k,.0125*k],m,n=14,c=14)); p.append(ball(b[-1],.0125*k,m,seg=14))
    b=[(-s*.030*k,-.004*k,-.022*k),(-s*.060*k,-.012*k,.006*k),(-s*.070*k,-.018*k,.036*k)]
    p.append(tube(b,[.019*k,.0165*k,.013*k],m,n=14,c=14)); p.append(ball(b[-1],.013*k,m,seg=14)); return p
def parent(parts,loc,rot=(0,0,0),scale=1):
    e=bpy.data.objects.new('e',None); bpy.context.collection.objects.link(e)
    for p in parts: p.parent=e
    e.location=loc; e.rotation_euler=rot; e.scale=(scale,)*3; bpy.context.view_layer.update(); return e
# ---------------------------------------------------------------- cloth
CREAM,BROWN='#dfc79c','#5e3822'
def stripes(t,n):
    """cream wool with fine brown stripes, a wide and a narrow one"""
    p=(np.asarray(t)*n/(2*np.pi))%1; d=np.maximum(np.clip(1-np.abs(p-.5)/.11,0,1)**.35*(np.abs(p-.5)<.11),.75*(np.abs(p-.0)<.03)+.75*(np.abs(p-1)<.03))
    d=np.clip(d,0,1)[...,None]; return rgb(CREAM)*(1-d)+rgb(BROWN)*d
def robe(m,H=1.28,hem=.44,sh=.205,folds=9,seed=0,amp=.05,cols=240,rows=90,grow=0,cut=None):
    ph=seed*1.7
    def prof(u):
        z=.07+u*(H-.07); r=hem*(1-u)*.62+hem*.38*(1-u)**3+sh*np.minimum(1,u*1.6)
        return z,np.where(u>.86,r*(.60*np.sqrt(np.clip(1-((u-.86)/.155)**2,.0,1))+.40),r)+grow
    def fn(u,t):
        z,r=prof(u); a=(1-u)**1.6*amp; r=r+a*np.cos(folds*t+ph+1.2*np.sin(2*t))+a*.4*np.cos((folds*2+1)*t+ph)
        return r*np.cos(t),.82*r*np.sin(t),z+.012*np.cos(folds*t)*(1-u)**4
    o=surf(fn,rows,cols,m,'robe')
    if cut: # open front below the belt
        b=bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); dele=[]
        for f_ in b.faces:
            i=[v.index for v in f_.verts]; u=np.mean([q//cols for q in i])/(rows-1); t=(np.mean([(q%cols-3*cols//4+cols//2)%cols for q in i])-cols//2)*2*np.pi/cols
            if abs(t)<cut(u): dele.append(f_)
        bmesh.ops.delete(b,geom=dele,context='FACES'); b.to_mesh(o.data); b.free()
    def at(u,t,off=0):
        x,y,z=fn(np.array(float(u)),np.array(float(t))); n=np.array([math.cos(t)*.82,math.sin(t),.25]); n/=np.linalg.norm(n); return np.array([float(x),float(y),float(z)])+n*off
    return o,at
def solid(o,th): s=o.modifiers.new('so','SOLIDIFY'); s.thickness=th; return o
def scroll(put,g,size,flip=1,pearls=None):
    """one tarz motif: an S-shaped stem with curled ends, leaves and a bud. put(a,b) -> point on the cloth"""
    out=[]; S=lambda a,b:put(flip*a*size,b*size)
    c=[(.05,-1),(.42,-.72),(.40,-.25),(0,0),(-.40,.25),(-.42,.72),(-.05,1)]; out.append(tube([S(*p) for p in c],.0052,g,n=34,c=7))
    for q in(-1,1):
        sp=[(q*(.0+.30*(1-r)*math.cos(6.5*r+1.2)),q*(-.62)+q*.30*(1-r)*math.sin(6.5*r+1.2)) for r in np.linspace(0,.85,12)]; out.append(tube([S(*p) for p in sp],.0042,g,n=30,c=7))
        for a,b,an in [(.52,-.98,.5),(.60,-.42,-.5),(.30,.02,1.2)]:
            a*=q;b*=q; d=(math.cos(an)*q,math.sin(an)*q); out.append(tube([S(a-.0*d[0],b),S(a+.13*d[0],b+.13*d[1]),S(a+.27*d[0],b+.27*d[1])],[.002,.0085,.0015],g,n=10,c=8,flat=.6))
    if pearls: out.append(ball(S(0,0),.0095,pearls,seg=14))
    return out
def rosette(put,g,size,centre):
    out=[ball(put(0,0),size*.26,centre,seg=16)]
    for k in range(8):
        a=k*math.pi/4; out.append(tube([put(size*r*math.cos(a),size*r*math.sin(a)) for r in(.3,.65,1)],[.003,.0095,.002],g,n=9,c=8,flat=.6))
    return out
def slippers(kind,g):
    P=[]; fz=[]; m=felt('belgha','#e3aa1f',.10) if kind=='m' else felt('cherbil','#7c1730',.12)
    for s in(-1,1):
        a=s*(.42 if kind=='m' else .30); fw=np.array([math.sin(a),-math.cos(a),0]); sd=np.array([math.cos(a),math.sin(a),0]); o=np.array([s*.125,-.03 if kind=='m' else -.10,0])
        q=lambda f,x,z:o+fw*f+sd*x+np.array([0,0,z])
        b=tube([q(-.08,0,.050),q(.10,0,.058),q(.26,0,.050),q(.36,0,.046),q(.445,0,.072)],[.070,.088,.074,.040,.006],m,n=34,c=26,flat=.60); P.append(b); fz.append((b,7000,.007))
        P.append(tube([q(-.10,0,.012),q(.10,0,.012),q(.28,0,.012),q(.40,0,.022)],[.070,.092,.070,.012],mat('sole','#7a4a26',rough=.8),n=26,c=20,flat=.14))
        if kind=='m': P.append(tube([q(.17+.02*math.cos(w),.07*math.sin(w),.050+.052*math.cos(w)) for w in np.linspace(-1.5,1.5,20)],.0045,mat('seam','#b27f12',rough=.8),raw=True,c=7))
        else:
            for w in(.24,.29,.335): r=np.interp(w,[.2,.36],[.080,.042]); P.append(tube([q(w,r*math.sin(x),.050+r*.62*math.cos(x)) for x in np.linspace(-1.4,1.4,20)],.0045,g,raw=True,c=7))
    return P,fz
# ---------------------------------------------------------------- figures
def figure(kind,yaw=0,wave=False):
    P=[]; fz=[]; g=gold(); skinh=mat('hand',SK,rough=.85,bump=.2,sheen=.25,sss=.06)
    if kind=='m':
        wool=mat('wool',CREAM,rough=1,vcol=True,bump=.6,bscale=110,sheen=.3); silk=mat('silkbraid','#8a5a2c',rough=.5,metal=.25,bump=.5,bscale=300)
        cols=1100; o,at=robe(wool,seed=1,hem=.335,sh=.195,folds=7,amp=.032,cols=cols); T_=np.linspace(0,2*np.pi,cols,endpoint=False)
        w=np.repeat(stripes(T_,46)[None],90,0).reshape(-1,3)*rng.uniform(.94,1.06,(90*cols,1)); paint(o,np.clip(w,0,1)); solid(o,.02); P.append(o); fz.append((o,60000,.011))
        # sfifa from the neck to the waist with its aakad knots, a seam below, side slits
        us=np.linspace(.50,.93,40)
        for s in(-1,1): P.append(tube([at(u,F+s*(.055+.02*(1-u)),.010) for u in us],.0085,silk,raw=True,c=9,flat=.6)); P.append(tube([at(u,F+s*(.105+.03*(1-u)),.008) for u in us],.0040,silk,raw=True,c=7))
        P.append(tube([at(.50,F+x,.012) for x in np.linspace(-.12,.12,10)],.0075,silk,raw=True,c=8)); P+=rosette(lambda a,b:at(.475+b/1.21,F+a/.27,.012),silk,.030,silk)
        for u in np.linspace(.525,.915,20): P.append(ball(at(u,F,.018),.0118,silk,seg=14)); P.append(tube([at(u,F+x,.013) for x in(-.075,0,.075)],.0040,silk,n=8,c=6))
        P.append(tube([at(u,F,.004) for u in np.linspace(.0,.46,30)],.0032,silk,raw=True,c=6))
        P.append(tube([at(.012,t,.006) for t in np.linspace(0,2*np.pi,180)],.0075,silk,raw=True,c=8))
        for s in(0,math.pi):
            for d in(-.035,.035): P.append(tube([at(u,s+d*(1-u*3),.010) for u in np.linspace(.0,.22,16)],.0065,silk,raw=True,c=8))
        cloth=wool; trim=silk
    else:
        velvet=mat('velvet','#0e4a3a',rough=.85,noise=.22,nscale=9,bump=.25,bscale=160,sheen=.9); satin=mat('satin','#e9d7ae',rough=.42,noise=.10,nscale=6,bump=.12,bscale=60,sheen=.3); ruby=mat('ruby','#8c0f2a',rough=.08,coat=1); pearl=mat('pearl','#f6ecdc',rough=.2,coat=.8)
        ub=.585; cut=lambda u:.62*max(0,(ub-.02-u)/ub)**.85 if u<ub-.02 else 0
        inn,ai=robe(satin,seed=2,hem=.425,sh=.19,folds=11,amp=.040); P.append(inn)
        o,at=robe(velvet,seed=2,hem=.47,sh=.2,folds=11,amp=.050,cols=360,cut=cut); solid(o,.016); P.append(o); fz.append((o,52000,.006))
        # hem band of the light under-dress
        for u,w in((.03,.008),(.075,.004)): P.append(tube([ai(u,F+t,.007) for t in np.linspace(-.7,.7,60)],w,g,raw=True,c=8))
        for t in np.linspace(-.42,.42,7): P+=rosette(lambda a,b,t=t:ai(.145+b/1.21,F+t+a/.40,.008),g,.026,ruby)
        # sfifa along both edges of the open front and round the hem
        for s in(-1,1):
            us=np.linspace(.012,ub-.03,60)
            for d,w,off in((.018,.0095,.012),(.052,.0042,.010)): P.append(tube([at(u,F+s*(cut(u)+d),off) for u in us],w,g,raw=True,c=9,flat=.6))
            for u in np.linspace(.10,.47,5): P+=scroll(lambda a,b,u=u:at(u+b/1.21,F+s*(cut(u+b/1.21)+.135+.05*u)+a/.40,.010),g,.050,s,pearl)
            for k in(.45,1): P.append(tube([at(.02 if k==1 else .075,F+s*q,.010) for q in np.linspace(cut(.02)+.01,math.pi,110)],.0095 if k==1 else .0042,g,raw=True,c=8))
            for q in np.linspace(.92,2.9,8): P+=scroll(lambda a,b,q=q:at(.165+b/1.21,F+s*q+a/.47,.010),g,.060,s,pearl)
        # bodice: braid, knots and embroidered plastron
        us=np.linspace(ub+.03,.925,40)
        for s in(-1,1):
            P.append(tube([at(u,F+s*.075,.012) for u in us],.0090,g,raw=True,c=9,flat=.6)); P.append(tube([at(u,F+s*.13,.010) for u in us],.0040,g,raw=True,c=7))
            for u in(.70,.80,.885): P+=scroll(lambda a,b,u=u:at(u+b/1.21,F+s*.33+a/.23,.011),g,.046,s,pearl)
        for u in np.linspace(ub+.05,.915,14): P.append(ball(at(u,F,.018),.0125,g,seg=14)); P.append(tube([at(u,F+x,.013) for x in(-.075,0,.075)],.0042,g,n=8,c=6))
        # mdamma: chased gold belt with a large buckle
        bz=lambda t,d:at(ub+d,t,.016); ring=np.linspace(0,2*np.pi,200)
        bl=solid(mesh('belt',[at(ub+d,t,.018+.010*(1-(d/.034)**2)) for d in np.linspace(-.034,.034,9) for t in ring[:-1]],grid_faces(9,199,True),g),.010); P.append(bl)
        for d in(-.034,.034): P.append(tube([at(ub+d,t,.024) for t in ring],.0075,g,raw=True,c=8))
        for t in np.linspace(.34,2*np.pi-.34,22): P.append(ball(at(ub,F+t,.032),.0125,ruby if int(round(t*10))%2 else pearl,seg=14))
        bk=lambda a,b,off=.036:at(ub+b/1.21,F+a/.25,off); th=np.linspace(0,2*np.pi,60)
        P.append(ball(bk(0,0,.022),.066,g,seg=32,scale=(1,.28,.92))); P.append(tube([bk(.070*math.cos(a),.064*math.sin(a),.030) for a in th],.0080,g,raw=True,c=8)); P+=rosette(lambda a,b:bk(a,b,.044),g,.048,ruby)
        for k in range(12): a=k*math.pi/6; P.append(ball(bk(.056*math.cos(a),.051*math.sin(a),.042),.0058,pearl,seg=10))
        cloth=velvet; trim=g
    a_,b_=slippers(kind,g); P+=a_; fz+=b_
    # collar band
    P.append(tube([at(.935,t,.006) for t in np.linspace(0,2*np.pi,80)],.0125,trim,raw=True,c=9))
    # sleeves, wide at the wrist, and hands
    for s in(-1,1):
        if kind=='w': pts=[(s*.13,0,1.105),(s*.315,-.015,.985),(s*.405,-.09,.845),(s*.425,-.185,.735)]; rad=[.080,.094,.118,.168]; hr=(math.pi-.50,s*.10,s*1.15)
        elif wave and s==-1: pts=[(s*.14,0,1.10),(s*.33,-.03,1.00),(s*.45,-.10,1.12),(s*.475,-.12,1.27)]; rad=[.088,.102,.108,.135]; hr=(-.08,s*.12,0)
        else: pts=[(s*.14,0,1.10),(s*.315,-.01,.94),(s*.375,-.04,.77),(s*.385,-.07,.60)]; rad=[.088,.102,.110,.138]; hr=(math.pi-.12,-s*.10,s*1.05)
        c_=360 if kind=='m' else 60; sl=tube(pts,rad,cloth,n=60,c=c_,cap=False)
        if kind=='m': paint(sl,np.clip(np.repeat(stripes(np.linspace(0,2*np.pi,c_,endpoint=False),18)[None],60,0).reshape(-1,3)*rng.uniform(.94,1.06,(60*c_,1)),0,1))
        solid(sl,.014); P.append(sl); fz.append((sl,15000,.011 if kind=='m' else .006))
        c=catmull(pts,60); T=c[-1]-c[-3]; T/=np.linalg.norm(T); a=np.cross(T,[.3,.8,.1]); a/=np.linalg.norm(a); b=np.cross(T,a)
        rg=lambda q,back,off:c[-1]-T*back+(np.interp(1-back/.45,np.linspace(0,1,4),rad)+off)*(math.cos(q)*a+math.sin(q)*b)
        P.append(tube([rg(q,0,.003) for q in np.linspace(0,2*np.pi,70)],.0095,trim,raw=True,c=8)); P.append(tube([rg(q,.035,.006) for q in np.linspace(0,2*np.pi,70)],.0042,trim,raw=True,c=7))
        if kind=='w':
            for q in np.linspace(0,2*np.pi,9,endpoint=False): P+=scroll(lambda x,y,q=q:rg(q+x/.15,.092+y,.008),g,.044,1,pearl)
        wr=c[-1]+T*(.0 if kind=='m' else -.02); hp_=c[-1]+T*(.062 if kind=='m' else .045)
        P.append(tube([c[-1]-T*.16,c[-1]-T*.05,hp_],[.040,.037,.033],skinh,n=16,c=20))
        h=parent(hand(skinh,s if not(wave and s==-1) else -1,curl=.18 if wave and s==-1 else .55,spread=.16 if wave and s==-1 else .04,k=1.12 if kind=='m' else .98),hp_+T*.030,hr); P.append(h)
        if kind=='w': P.append(tube([hp_-T*.035+.041*(math.cos(q)*a+math.sin(q)*b) for q in np.linspace(0,2*np.pi,40)],.0065,g,raw=True,c=8))
    hp,on,R=head(kind); fh_=[]; hz=1.485 if kind=='m' else 1.47
    def shell(col,name,k,pol,keep,n,L):
        def f(u,t): q=u*np.pi*pol; r=R*k; return r*np.sin(q)*np.cos(t),r*.97*np.sin(q)*np.sin(t)+.008,r*1.03*np.cos(q)
        o=surf(f,170,520,col,name); b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b,geom=[q for q in b.faces if not keep(q.calc_center_median())],context='FACES'); b.to_mesh(o.data); b.free(); hp.append(o); fz.append((o,n,L)); return o
    if kind=='m':
        bd=felt('beard','#2b1a12',.3)
        def fb(u,t): q=np.pi*.52+u*np.pi*.46; r=R*(.985+.05*np.sin(u*np.pi*.9+.35)); k=1-.06*u; return r*np.sin(q)*np.cos(t)*k,r*.95*np.sin(q)*np.sin(t)*k,r*1.03*np.cos(q)
        b=surf(fb,60,180,bd,'beard'); bm=bmesh.new(); bm.from_mesh(b.data)
        gone=lambda c:(c.y<.06 and c.z>-.118-.040*math.exp(-(c.x/.070)**2)+1.25*max(0,abs(c.x)-.165)) or c.y>.09
        bmesh.ops.delete(bm,geom=[q for q in bm.faces if gone(q.calc_center_median())],context='FACES'); bm.to_mesh(b.data); bm.free(); solid(b,.014); hp.append(b); fz.append((b,30000,.009))
        for s in(-1,1): mo=tube([on(s*.002,-.066,.016),on(s*.030,-.077,.018),on(s*.062,-.079,.014),on(s*.092,-.056,.010)],[.007,.0118,.0085,.002],bd,n=20,c=12); hp.append(mo); fz.append((mo,2200,.007))
        shell(felt('hair','#2b1a12',.3),'hair',1.035,.60,lambda c:not(c.y<-.03 and c.z<.165),14000,.012)
        for s in(-1,1): hp.append(ball((s*.258,.0,.0),.045,skinh,seg=24,scale=(.50,.8,1.1))); hp.append(tube([(s*.274,-.028,.030),(s*.281,-.012,.036),(s*.279,.006,.012),(s*.272,-.010,-.018)],.0055,skinh,n=14,c=8))
        fe=felt('fez','#8e1b28')
        def ff(u,t): r=np.interp(u,[0,.02,.80,.88,.92,1],[.198,.205,.162,.156,.144,.0]); z=np.interp(u,[0,.02,.80,.88,.92,1],[0,.01,.205,.222,.228,.231]); return r*np.cos(t),r*np.sin(t),z
        f_=surf(ff,60,90,fe,'fez'); f_.location=(0,.015,.158); f_.rotation_euler=(-.10,.05,0); hp.append(f_); fz.append((f_,22000,.007))
        tk=mat('tassel','#1b1512',rough=.8,bump=.6); hp.append(tube([(0,.0,.39),(.07,-.02,.405),(.15,-.03,.385),(.185,-.04,.30)],.006,tk,n=26,c=8)); hp.append(ball((.186,-.04,.300),.014,tk,seg=16))
        for q in range(34): a=q*2.4; r_=.017*math.sqrt(q/34); hp.append(tube([(.186,-.04,.305),(.187+r_*math.cos(a),-.04+r_*math.sin(a),.26),(.188+1.5*r_*math.cos(a),-.042+1.5*r_*math.sin(a),.175)],.0032,tk,n=8,c=5))
        # the hood lying on the shoulders: a roll that meets in a V on the chest, its point hanging behind
        def roll(u,t):
            a=(u-.5)*2*np.pi*.985; fr=np.cos(a)*-1 # -1 back .. 1 front (a=0 back)
            rr=.066+.030*(-fr)-.030*np.clip(fr,0,1)**6; X=(.212-.02*fr)*np.sin(a)*(1-.55*np.clip(fr,0,1)**5); Y=.035+.215*np.cos(a)-.03*np.clip(fr,0,1)**3; Z=1.262-.085*np.clip(fr,0,1)**2.2+.035*np.clip(-fr,0,1)
            return X+rr*np.cos(t)*np.sin(a),Y+rr*np.cos(t)*np.cos(a),Z+rr*.95*np.sin(t)
        c_=300; ro=surf(roll,150,c_,wool,'qob'); paint(ro,np.clip(np.repeat(stripes(np.linspace(0,2*np.pi,c_,endpoint=False),12)[None],150,0).reshape(-1,3)*rng.uniform(.94,1.06,(150*c_,1)),0,1)); P.append(ro); fz.append((ro,22000,.011))
        P.append(tube([np.array([float(q) for q in roll(np.array(x),np.array(2.35))]) for x in np.linspace(0.01,.99,90)],.0062,silk,raw=True,c=8))
        ti=tube([(0,.24,1.27),(.0,.33,1.16),(.0,.36,.98),(.0,.34,.80)],[.17,.15,.085,.008],wool,n=40,c=120,flat=.45,up=(0,1,0)); paint(ti,np.clip(np.repeat(stripes(np.linspace(0,2*np.pi,120,endpoint=False),10)[None],40,0).reshape(-1,3),0,1)); P.append(ti); fz.append((ti,6000,.011))
    else:
        hm=felt('hairw','#2f1a12',.35)
        shell(hm,'hair',1.045,.64,lambda c:not(c.y<.0 and c.z<.188-3.1*max(0,abs(c.x)-.015)**1.5),24000,.010)
        # smooth strands from the parting, chignon at the nape, locks on the shoulders
        for s in(-1,1):
            for q in range(9):
                e=.16+.14*q; pt=[]
                for w in np.linspace(0,1,9): ang=w*1.75; r=R*1.052; x=s*r*math.sin(ang); zz=r*1.03*math.cos(ang); y=-math.cos(ang*.55)*r*(.62-.17*q)*math.cos(min(1.4,ang*.75)); n_=r/math.sqrt(x*x+y*y+zz*zz); pt.append((x*n_,y*n_+.008,zz*n_))
                if q>0: hp.append(tube(pt,.0085,hm,n=26,c=8))
            for q in range(4):
                x=s*(.205+.016*q); y=-.095+.045*q; k=tube([(x,y,.06),(x+s*.030,y-.02,-.07),(x+s*.002,y-.040,-.18),(x+s*.035,y-.05,-.28),(x+s*.004,y-.055,-.37-.014*q)],[.024,.034,.032,.026,.006],hm,n=34,c=14); hp.append(k); fz.append((k,2600,.008))
            hp.append(ball(on(s*.247,-.052,.0),.001,g,seg=6))
            ex=(s*.262,-.095,-.060); hp.append(tube([(ex[0]+.021*math.cos(a),ex[1],ex[2]-.024+.024*math.sin(a)) for a in np.linspace(0,2*np.pi,26)],.0042,g,raw=True,c=8)); hp.append(ball((ex[0],ex[1]-.004,ex[2]-.024),.0085,ruby,seg=14)); hp.append(ball((ex[0],ex[1],ex[2]-.066),.0110,g,seg=14,scale=(.8,.8,1.5)))
        bn=ball((0,.17,.215),.115,hm,seg=36,scale=(1.1,.9,.85)); hp.append(bn); fz.append((bn,7000,.010))
        # circlet with jewels and a drop on the forehead
        def cir(a,dz=0,off=0): z=.128+dz+.020*(1-math.cos(a)); r=math.sqrt(max(.001,(R*1.052)**2-(z/1.03)**2))+.004+off; return (r*math.sin(a),-r*.97*math.cos(a)+.008,z)
        for dz,w in((0,.0085),(.030,.0055)): hp.append(tube([cir(a,dz) for a in np.linspace(-1.9,1.9,70)],w,g,raw=True,c=9))
        for i,a in enumerate(np.linspace(-1.5,1.5,17)): hp.append(ball(cir(a,.015,.004),.0100,ruby if i%2==0 else pearl,seg=14))
        for a,h in((-.50,.030),(-.25,.044),(0,.064),(.25,.044),(.50,.030)): c0=np.array(cir(a,.030)); c1=np.array(cir(a,.030+h)); hp.append(tube([np.array(cir(a-.10,.030)),c1,np.array(cir(a+.10,.030))],.0046,g,n=14,c=8)); hp.append(ball(c1,.0085,pearl,seg=12))
        hp.append(ball(on(0,.100,.010),.0110,ruby,seg=16,scale=(.8,.6,1.25))); hp.append(tube([cir(0),on(0,.116,.009)],.0032,g,n=5,c=7))
    e2=parent(hp,(0,-.015 if kind=='m' else -.02,hz)); FH=[]
    for (o_,n,L) in fz:
        bpy.context.view_layer.update(); q=nap(o_,n,L); P.append(q) if o_ in P else FH.append(q)
    bpy.context.view_layer.update()
    for q in FH: q.parent=e2; q.matrix_parent_inverse=e2.matrix_world.inverted()
    e=bpy.data.objects.new('fig',None); bpy.context.collection.objects.link(e); bpy.context.view_layer.update()
    for q in P+[e2]: q.parent=e
    return e,e2
if __name__=='__main__':
    which=sys.argv[1]; z=float(sys.argv[2]) if len(sys.argv)>2 else 0; reset(); world('#dfe9f2','#ffffff',.55)
    ground=mesh('g',[(-9,-9,0),(9,-9,0),(9,9,0),(-9,9,0)],[(0,1,2,3)],mat('snow','#f2f5f8',rough=.7,sss=.2))
    e,h=figure(which,wave=which=='m')
    area((-2.6,-3.4,3.6),(0,0,.9),2.2,190,'#fff3e2'); area((3,-1.5,2.2),(0,0,1),2,45,'#d8e6ff'); area((1,3,3),(0,0,1.2),1.5,120,'#ffe3bd')
    if z: camera((0,-6.2,1.5),(0,0,1.33),lens=150)
    else: camera((0,-6.2,1.35),(0,0,.95),lens=72)
    render(f'/tmp/doll_{which}{"_z" if z else ""}.png',600,800,32)
