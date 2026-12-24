import sys; sys.path.insert(0,'/root/r')
from lib import *
from lib import _m
def felt(n,c,noise=.22): return mat('felt_'+n,c,rough=1,noise=noise,nscale=14,bump=.5,bscale=90,sheen=.35)
def gold(): return mat('goldthread','#c99a45',rough=.45,metal=.75,bump=.6,bscale=300)
SK='#e2ab84'
def head(z,x,m_or_w,yaw):
    """head sphere with painted blush; returns parent empty"""
    skin=mat('skin',SK,rough=.95,vcol=True,bump=.35,bscale=120,sheen=.25)
    R=.265
    o=ball((0,0,0),R,skin,seg=96,scale=(1.0,.94,1.02),name='head')
    v=np.array([p.co[:] for p in o.data.vertices]); base=np.array(hexc(SK)[:3]); bl=np.array(hexc('#d2614f')[:3])
    k=np.zeros(len(v))
    for sx in(-1,1):
        d=np.linalg.norm(v-np.array([sx*.145,-.195,-.055]),axis=1); k=np.maximum(k,np.exp(-(d/.055)**2)*.75)
    col=base*(1-k[:,None])+bl*k[:,None]; a=o.data.color_attributes.new('Col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.hstack([col,np.ones((len(v),1))]).ravel())
    parts=[o]; dark=mat('bead','#17100c',rough=.12,coat=1); br=mat('brow','#2a1a12',rough=1)
    def on(xx,zz,off=0):
        y=-math.sqrt(max(0,1-(xx/R)**2-(zz/(R*1.02))**2))*R*.94; return (xx,y-off,zz)
    if m_or_w=='m':
        for s in(-1,1):
            parts.append(ball(on(s*.088,.035,-.004),.0235,dark,seg=24)); 
            parts.append(ball(on(s*.088-.007,.043,.0165),.0055,mat('glint','#ffffff',emit=1.2),seg=10))
            parts.append(tube([on(s*.135,.098,.004),on(s*.09,.115,.006),on(s*.05,.103,.004)],[.004,.0095,.006],br,n=14,c=8))
    else:
        for s in(-1,1):
            parts.append(tube([on(s*.130,.035,.003),on(s*.110,.018,.004),on(s*.085,.012,.004),on(s*.055,.028,.003)],[.004,.0065,.0065,.004],dark,n=18,c=8))
            for q,(ex,ez) in enumerate([(.134,.030),(.122,.018),(.107,.009)]): parts.append(tube([on(s*ex,ez,.003),on(s*(ex+.013),ez-.014,.006)],[.0032,.0015],dark,n=4,c=6))
            parts.append(tube([on(s*.135,.088,.004),on(s*.095,.106,.005),on(s*.055,.096,.004)],[.003,.0065,.004],br,n=14,c=8))
    parts.append(ball((0,-.262,-.022),.028,mat('nose','#dc9672',rough=.95,sheen=.2,bump=.3),seg=24,scale=(1,.9,.9)))
    if m_or_w=='m': parts.append(tube([on(-.04,-.112,.034),on(0,-.122,.040),on(.04,-.112,.034)],[.004,.007,.004],mat('lip','#a94c3c',rough=.9),n=12,c=8))
    else: parts.append(tube([on(-.042,-.095,.002),on(-.02,-.110,.004),on(.02,-.110,.004),on(.042,-.095,.002)],[.004,.0085,.0085,.004],mat('lipw','#a8323a',rough=.8),n=16,c=8))
    return parts,on,R
def parent(parts,loc,rot=(0,0,0),scale=1):
    e=bpy.data.objects.new('e',None); bpy.context.collection.objects.link(e)
    for p in parts: p.parent=e
    e.location=loc; e.rotation_euler=rot; e.scale=(scale,)*3; bpy.context.view_layer.update(); return e
def robe(col,trim,H=1.28,hem=.44,sh=.205,folds=9,seed=0):
    f=felt(col[0],col[1]); ph=seed*1.7
    def prof(u): # 0 hem ..1 neck
        z=.07+u*(H-.07)
        r=hem*(1-u)**1.0*.62+hem*.38*(1-u)**3+sh*np.minimum(1,u*1.6+.0)
        r=np.where(u>.86,r*np.sqrt(np.clip(1-((u-.86)/.155)**2,.0,1))*.80+.075,r) 
        return z,r
    def fn(u,t):
        z,r=prof(u); a=(1-u)**1.6*.05; w=a*np.cos(folds*t+ph+1.2*np.sin(2*t))+a*.4*np.cos((folds*2+1)*t+ph)
        r=r+w; return r*np.cos(t),.82*r*np.sin(t),z+.012*np.cos(folds*t)*(1-u)**4
    o=surf(fn,90,220,f,'robe'); 
    s=o.modifiers.new('so','SOLIDIFY'); s.thickness=.02
    def at(u,t,off=0):
        z,r=prof(np.array(u)); x,y,zz=fn(np.array(float(u)),np.array(float(t))); n=np.array([math.cos(t)*.82,math.sin(t),.25]); n/=np.linalg.norm(n); return np.array([float(x),float(y),float(zz)])+n*off
    return o,at
def figure(kind,yaw=0,wave=False,pal=None):
    P=[]; fz=[]
    g=gold()
    col=pal; o,at=robe(col,g,seed=1 if kind=='m' else 2,hem=.37 if kind=='m' else .46,sh=.185 if kind=='m' else .2); P.append(o); fz.append((o,70000,.015,None))
    F=-math.pi/2
    # centre braid with knots, hem and side trims
    P.append(tube([at(u,F,.012) for u in np.linspace(.02,.93,50)],.011,g,raw=True,c=10,flat=.6))
    for s in(-1,1): P.append(tube([at(u,F+s*(.07+.05*u),.008) for u in np.linspace(.02,.93,50)],.0045,g,raw=True,c=8))
    for u in np.linspace(.36,.90,13): P.append(ball(at(u,F,.026),.0135,g,seg=16))
    P.append(tube([at(.025,t,.008) for t in np.linspace(0,2*np.pi,180)],.010,g,raw=True,c=8))
    P.append(tube([at(.065,t,.004) for t in np.linspace(0,2*np.pi,180)],.0045,g,raw=True,c=8))
    # stitched stars round the hem
    cr=mat('stitch','#f3e6cc',rough=1,bump=.4)
    for t in np.linspace(0,2*np.pi,16,endpoint=False)+.2:
        c=at(.125,t,.012); tx=np.array([-math.sin(t),math.cos(t)*.82,0]); tz=np.array([-.12*math.cos(t),-.12*math.sin(t),1])
        for a in np.arange(4)*math.pi/4:
            d=(tx*math.cos(a)+tz*math.sin(a))*.026; P.append(tube([c-d,c,c+d],.0042,cr,n=5,c=6))
    # babouches
    bm=felt('bab_'+kind,'#d9a531' if kind=='m' else '#b98a3a'); 
    for s in(-1,1):
        b=tube([(s*.115,.05,.05),(s*.12,-.16,.055),(s*.125,-.33,.05),(s*.127,-.43,.075)],[.075,.092,.07,.012],bm,n=26,c=22,flat=.62); P.append(b); fz.append((b,9000,.010,None))
    # sleeves + mittens
    skinh=mat('hand',SK,rough=.95,bump=.35,sheen=.25); f=felt(*col)
    for s in(-1,1):
        if wave and s==-1: pts=[(s*.14,0,1.10),(s*.33,-.03,1.00),(s*.45,-.10,1.13),(s*.475,-.12,1.30)]; hand=(s*.478,-.125,1.375); hr=(0,0,0)
        elif kind=='w': pts=[(s*.13,0,1.10),(s*.33,-.02,.93),(s*.33,-.20,.77),(s*.13,-.375,.80)]; hand=(s*.045,-.40,.815); hr=(0,1.3*s,0)
        else: pts=[(s*.14,0,1.10),(s*.32,-.01,.93),(s*.385,-.04,.76),(s*.40,-.07,.60)]; hand=(s*.402,-.078,.565); hr=(0,0,0)
        sl=tube(pts,[.085,.098,.098,.122],f,n=40,c=36,cap=False); m_=sl.modifiers.new('so','SOLIDIFY'); m_.thickness=.016; P.append(sl); fz.append((sl,16000,.014,None))
        c=catmull(pts,40); T=c[-1]-c[-3]; T/=np.linalg.norm(T); a=np.cross(T,[.3,.8,.1]); a/=np.linalg.norm(a); b=np.cross(T,a)
        P.append(tube([c[-1]+.125*(math.cos(q)*a+math.sin(q)*b) for q in np.linspace(0,2*np.pi,50)],.010,g,raw=True,c=8))
        h=ball(hand,.062,skinh,seg=32,scale=(.86,.72,1.12),rot=hr); P.append(h); fz.append((h,3500,.007,None))
        if not (kind=='w'): 
            th=ball((hand[0]-s*.052,hand[1]-.012,hand[2]+(-.005 if not(wave and s==-1) else -.012)),.026,skinh,seg=20,scale=(.75,.8,1.25),rot=(0,s*.5*(1 if not(wave and s==-1) else -1),0)); P.append(th)
    # head
    hp,on,R=head(0,0,kind,0); hz=1.485 if kind=='m' else 1.47
    if kind=='m':
        bd=felt('beard','#2b1a12',.3)
        def fb(u,t): # beard shell on lower face
            th=np.pi*(.5+.02)+u*np.pi*.46; r=R*(1.0+.045*np.sin(u*np.pi*.9+.35)); 
            return r*np.sin(th)*np.cos(t),r*.95*np.sin(th)*np.sin(t),r*1.03*np.cos(th)
        # cheek line dips: build by filtering faces
        b=surf(fb,40,120,bd,'beard'); import bmesh; bm_=bmesh.new(); bm_.from_mesh(b.data)
        dele=[f_ for f_ in bm_.faces if (lambda c:(c.y<.06 and c.z>-.105-.055*math.exp(-(c.x/.075)**2)+1.1*max(0,abs(c.x)-.175)) or c.y>.09)(f_.calc_center_median())]
        bmesh.ops.delete(bm_,geom=dele,context='FACES'); bm_.to_mesh(b.data); bm_.free(); so=b.modifiers.new('so','SOLIDIFY'); so.thickness=.02; hp.append(b); fz.append((b,26000,.014,None))
        for s in(-1,1):
            mo=tube([on(s*.004,-.062,.018),on(s*.04,-.066,.018),on(s*.075,-.088,.010)],[.012,.014,.004],bd,n=16,c=12); hp.append(mo); fz.append((mo,2200,.010,None))
        hr_=felt('hair','#2b1a12',.3)
        def fh(u,t): th=u*np.pi*.60; r=R*1.045; return r*np.sin(th)*np.cos(t),r*.96*np.sin(th)*np.sin(t)+.012,r*1.03*np.cos(th)
        ha=surf(fh,30,90,hr_,'hair'); bm_=bmesh.new(); bm_.from_mesh(ha.data); bmesh.ops.delete(bm_,geom=[f_ for f_ in bm_.faces if f_.calc_center_median().y<-.03 and f_.calc_center_median().z<.165],context='FACES'); bm_.to_mesh(ha.data); bm_.free(); hp.append(ha); fz.append((ha,14000,.018,None))
        for s in(-1,1): hp.append(ball((s*.262,.0,.0),.045,mat('hand',SK),seg=24,scale=(.55,.8,1.1)))
        fe=felt('fez','#8e1f2b')
        def ff(u,t):
            r=np.interp(u,[0,.02,.80,.88,.92,1],[.198,.205,.158,.152,.140,.0]); z=np.interp(u,[0,.02,.80,.88,.92,1],[0,.01,.205,.222,.228,.231]); return r*np.cos(t),r*np.sin(t),z
        fzz=surf(ff,60,90,fe,'fez'); fzz.location=(0,.015,.158); fzz.rotation_euler=(-.10,.05,0); hp.append(fzz); fz.append((fzz,22000,.011,None))
        tk=mat('tassel','#1b1512',rough=.8,bump=.6)
        hp.append(tube([(0,.0,.39),(.07,-.02,.405),(.15,-.03,.385),(.185,-.04,.30)],.006,tk,n=26,c=8))
        for q in range(26):
            a=q*2.4; r_=.016*math.sqrt(q/26); hp.append(tube([(.186,-.04,.305),(.187+r_*math.cos(a),-.04+r_*math.sin(a),.26),(.188+1.5*r_*math.cos(a),-.042+1.5*r_*math.sin(a),.185)],.0035,tk,n=8,c=5))
    else:
        hm=felt('hairw','#3a2117',.35)
        def fh(u,t): th=u*np.pi*.62; r=R*1.05; return r*np.sin(th)*np.cos(t),r*.97*np.sin(th)*np.sin(t)+.008,r*1.03*np.cos(th)
        import bmesh
        ha=surf(fh,44,130,hm,'hair'); bm_=bmesh.new(); bm_.from_mesh(ha.data)
        bmesh.ops.delete(bm_,geom=[f_ for f_ in bm_.faces if (lambda c:c.y<.0 and c.z<.205-1.6*max(0,abs(c.x)-.04)**1.35*2.2)(f_.calc_center_median())],context='FACES'); bm_.to_mesh(ha.data); bm_.free(); hp.append(ha); fz.append((ha,20000,.016,None))
        for s in(-1,1): # wavy locks falling on the shoulders
            for q in range(6):
                x=s*(.195+.018*q); y=-.135+.035*q
                k=tube([(x,y,.09),(x+s*.035,y-.02,-.05),(x+s*.005,y-.045,-.17),(x+s*.045,y-.05,-.29),(x+s*.01,y-.06,-.40-.012*q)],[.030,.036,.034,.030,.008],hm,n=30,c=14); hp.append(k); fz.append((k,3200,.012,None))
        # hood up with a white fur edge
        hd=f
        def fd(u,t):
            th=u*np.pi*.80; r=R*1.24; x=r*np.sin(th)*np.cos(t)*1.0; z=r*1.10*np.sin(th)*np.sin(t); y=.0
            return x,z,r
        def hood(u,t): # u: front rim(0)->back tip(1), t around the face axis (y)
            r=np.interp(u,[0,.25,.55,.8,.93,1],[.300,.330,.305,.20,.09,.0]); y=np.interp(u,[0,.25,.55,.8,.93,1],[-.155,-.02,.14,.27,.335,.36])
            z=1.08*r*np.sin(t)+.10*u**2; z=np.where(np.sin(t)<0,z*1.12,z); return r*np.cos(t),y,z+.005
        ho=surf(hood,50,120,hd,'hood'); so=ho.modifiers.new('so','SOLIDIFY'); so.thickness=.018; hp.append(ho); fz.append((ho,42000,.014,None))
        fur=mat('fur','#f5efe4',rough=1,sheen=.4)
        rim=[(.302*math.cos(t),-.16,1.08*.302*math.sin(t)*(1.12 if math.sin(t)<0 else 1)+.005) for t in np.linspace(0,2*np.pi,90)]
        fu=tube(rim,.036,fur,raw=True,c=14); hp.append(fu); fz.append((fu,60000,.050,None))
        hp.append(ball((0,-.225,.205),.02,g,seg=20)); 
        for q in range(8): a=q*math.pi/4; hp.append(ball((.03*math.cos(a),-.222+.003*math.sin(a),.205+.03*math.sin(a)),.0075,g,seg=10))
        # belt (mdamma)
        ub=.60; P.append(tube([at(ub,t,.012) for t in np.linspace(0,2*np.pi,160)],.030,g,raw=True,c=12,flat=.35))
        for w_ in(-.026,.026): P.append(tube([at(ub+w_,t,.018) for t in np.linspace(0,2*np.pi,160)],.007,g,raw=True,c=8))
    if kind=='m': # folded hood behind + knitted scarf
        def hb(u,t): r=.075*np.sin(np.pi*np.clip(u,.02,.98))**.6; a=np.pi*1.15*(u-.5)*2; R0=.20; return (R0+r*np.cos(t))*np.sin(a),.03+(R0+r*np.cos(t))*np.cos(a)*.9,1.23+r*1.1*np.sin(t)
        hb_=surf(hb,50,30,f,'hoodback'); P.append(hb_); fz.append((hb_,14000,.014,None))
        sc=mat('scarf','#efe2c8',rough=1,sheen=.35,noise=.1)
        def cable(path,wid,n,name):
            c=catmull(path,n)
            T=np.gradient(c,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]
            for k in range(7): # ribbed strands
                q=(k-3)/3; out=[]
                for i in range(n):
                    s_=np.cross(T[i],[0,-1,.0]) if name=='tail' else np.array([0,0,1.]); s_/=np.linalg.norm(s_); 
                    nrm=np.cross(s_,T[i]); nrm*=-1 if name=='tail' else 1
                    out.append(c[i]+s_*q*wid+nrm*.007*math.sin(i*1.25+k*math.pi)*1.0)
                b_=tube(out,.0165,sc,raw=True,c=9); P.append(b_); fz.append((b_,1700,.013,None))
        cable([(.21*math.cos(t),.01+.205*math.sin(t)*(1.02),1.262+.03*math.sin(t)) for t in np.linspace(-math.pi/2,1.5*math.pi,14)],.062,110,'neck')
        cable([(.07,-.215,1.25),(.085,-.265,1.14),(.092,-.285,.98),(.095,-.300,.80)],.050,60,'tail')
        for k in range(9): x=.045+.0125*k; P.append(tube([(x,-.302,.80),(x+.002,-.312,.76),(x-.002,-.312,.715)],[.007,.006,.004],sc,n=8,c=6))
    e2=parent(hp,(0,-.015 if kind=='m' else -.02,hz),(0,0,0)); 
    FH=[]
    for (o_,n,L,_) in fz:
        bpy.context.view_layer.update(); q=fuzz(o_,n,L=L); P.append(q) if o_ in P else FH.append(q)
    bpy.context.view_layer.update()
    for q in FH: q.parent=e2; q.matrix_parent_inverse=e2.matrix_world.inverted()
    e=bpy.data.objects.new('fig',None); bpy.context.collection.objects.link(e); bpy.context.view_layer.update()
    for q in P+[e2]: q.parent=e
    return e,e2
GREEN=('green','#1f5a48'); RED=('red','#8a1d33')
if __name__=='__main__':
    which=sys.argv[1]; reset(); world('#dfe9f2','#ffffff',.55)
    ground=mesh('g',[(-9,-9,0),(9,-9,0),(9,9,0),(-9,9,0)],[(0,1,2,3)],mat('snow','#f2f5f8',rough=.7,sss=.2))
    e,h=figure(which,wave=which=='m',pal=GREEN if which=='m' else RED)
    area((-2.6,-3.4,3.6),(0,0,.9),2.2,190,'#fff3e2'); area((3,-1.5,2.2),(0,0,1),2,45,'#d8e6ff'); area((1,3,3),(0,0,1.2),1.5,120,'#ffe3bd')
    camera((0,-6.2,1.35),(0,0,.95),lens=72); render(f'/tmp/doll_{which}.png',600,800,40)
