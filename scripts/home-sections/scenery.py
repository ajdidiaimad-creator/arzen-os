import sys; sys.path.insert(0,'/root/r')
from lib import *
from lib import _m
def snowmat():
    if 'snow' in _m: return _m['snow']
    m=mat('snow','#f3f6fa',rough=.62,sss=.35,bump=.35,bscale=60); nt=m.node_tree; b=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]
    b.inputs['Subsurface Radius'].default_value=(.05,.06,.08); return m
def lnk(o,M):
    q=bpy.data.objects.new(o.name,o.data); q.matrix_world=M; bpy.context.collection.objects.link(q); return q
def tri_mesh(name,V,F,m,smooth=True): return mesh(name,V,F,m,smooth)
def branch(seed,snow=True):
    """one cedar bough (length 1 along +x): twigs with needles, snow lying on top"""
    r=np.random.default_rng(seed); nv=[];nf=[];sp=[]
    def needles(a,b,n,l):
        P=a+(b-a)*r.random((n,1)); d=(b-a)/np.linalg.norm(b-a)
        q=r.normal(size=(n,3)); q-=q@d[:,None]*d; q/=np.linalg.norm(q,axis=1)[:,None]; D=q*.8+d*.75; D/=np.linalg.norm(D,axis=1)[:,None]
        s=np.cross(D,r.normal(size=(n,3))); s/=np.linalg.norm(s,axis=1)[:,None]; w=.0042
        k=len(nv)and sum(len(x) for x in nv); nv.append(np.stack([P-s*w,P+s*w,P+D*l*(.7+.6*r.random((n,1)))],1).reshape(-1,3)); i=np.arange(n)[:,None]*3+k; nf.extend(np.hstack([i,i+1,i+2]).tolist())
    ax=lambda t:np.array([t,0,-.22*t*t+.06*t]); 
    for i in range(12): needles(ax(i/12),ax((i+1)/12),46,.075)
    tw=[]
    for i in range(20):
        t=.10+.86*i/20; s=1 if i%2 else -1; L=.40*(1-t)**.75+.09; a=ax(t); b=a+np.array([L*.72,s*L*.75,-.05*L-.03*r.random()]); needles(a,b,int(190*L)+30,.068); tw.append((a,b))
    o=mesh('needles',np.vstack(nv),nf,mat('needle','#24452f',rough=.75,noise=.35,nscale=6),False)
    st=tube([ax(t) for t in np.linspace(0,1,14)],[.016,.004],mat('bark','#3d2b20',rough=.95,bump=.6),raw=True,c=7)
    parts=[o,st]
    if snow:
        import bmesh; bm=bmesh.new()
        def blob(p,s):
            M=Matrix.Translation(Vector(p))@Matrix.Rotation(r.random()*6,4,'Z')@Matrix.Diagonal((s[0],s[1],s[2],1)); bmesh.ops.create_icosphere(bm,subdivisions=2,radius=1,matrix=M)
        for a,b in tw:
            L=np.linalg.norm(b-a)
            for q in np.arange(.25,1.02,.055/L): 
                if r.random()<.86: s=.034+.022*r.random(); blob(a+(b-a)*q+[0,0,.022],(s*1.25,s*1.1,s*.62))
        for t in np.arange(.12,.98,.045): s=.045+.022*r.random(); blob(ax(t)+[0,0,.028],(s*1.2,s,s*.65))
        me=bpy.data.meshes.new('bs'); bm.to_mesh(me); bm.free(); so=bpy.data.objects.new('bsnow',me); bpy.context.collection.objects.link(so); me.materials.append(snowmat())
        rm=so.modifiers.new('r','REMESH'); rm.mode='VOXEL'; rm.voxel_size=.013; rm.use_smooth_shade=True; sm=so.modifiers.new('sm','SMOOTH'); sm.factor=.6; sm.iterations=5; displace(so,.02,.05)
        dg=bpy.context.evaluated_depsgraph_get(); me2=bpy.data.meshes.new_from_object(so.evaluated_get(dg)); so.modifiers.clear(); so.data=me2; me2.polygons.foreach_set('use_smooth',[True]*len(me2.polygons)); parts.append(so)
    for p in parts: p.location=(0,0,-500)
    return parts
_br=[]
def tree(loc,h=2.4,w=.85,seed=0,tiers=25):
    if not _br: _br.extend(branch(i) for i in range(4))
    r=np.random.default_rng(100+seed); L=Matrix.Translation(Vector(loc))
    tk=tube([(0,0,-.05),(0,0,h*.5),(.0,0,h*.985)],[h*.032,h*.02,.003],mat('bark','#3d2b20'),n=12,c=10); tk.location=loc
    for i in range(tiers):
        u=i/(tiers-1); z=h*(.13+.84*u); R=w*(1-u)**.86*(.92+.16*r.random())+.05*h*.4; n=int(round(12-6*u))
        for k in range(n):
            a=2*math.pi*(k+r.random()*.35)/n+i*1.9; s=R*(.86+.28*r.random()); p=_br[r.integers(len(_br))]
            M=L@Matrix.Translation((0,0,z+.03*r.random()))@Matrix.Rotation(a,4,'Z')@Matrix.Rotation(.30-.85*u+.16*r.random(),4,'Y')@Matrix.Diagonal((s,s,s*1.25,1))
            for o in p: lnk(o,M)
def lantern(loc,s=1.,energy=6,yaw=0,on=True):
    """pierced brass lantern: eight-sided, star lattice, dome and ring"""
    br=mat('brass','#c08a3a',rough=.28,metal=1,bump=.15,bscale=60); gl=mat('glow','#ffb14d',emit=5.0 if on else 0)
    P=[]; n=8
    def pris(z0,z1,r0,r1,m=br,cap=True):
        V=[(r0*math.cos(a),r0*math.sin(a),z0) for a in np.arange(n)*2*math.pi/n+math.pi/8]+[(r1*math.cos(a),r1*math.sin(a),z1) for a in np.arange(n)*2*math.pi/n+math.pi/8]
        F=[(j,(j+1)%n,n+(j+1)%n,n+j) for j in range(n)]+([tuple(range(n))[::-1],tuple(range(n,2*n))] if cap else []); o=mesh('p',V,F,m,False); b=o.modifiers.new('b','BEVEL'); b.width=.006; b.segments=2; P.append(o); return o
    pris(0,.03,.17,.17); pris(.03,.06,.145,.135); pris(.06,.075,.15,.15); pris(.505,.525,.155,.155); 
    pris(.075,.505,.105,.105,gl)
    R=.142
    for j in range(n):
        a=j*2*math.pi/n+math.pi/8; P.append(tube([(R*math.cos(a),R*math.sin(a),.07),(R*math.cos(a),R*math.sin(a),.51)],.008,br,n=2,c=8))
        a2=a+math.pi/8; nx=np.array([math.cos(a2),math.sin(a2),0]); tx=np.array([-math.sin(a2),math.cos(a2),0]); r0=R*math.cos(math.pi/8); hw=R*math.sin(math.pi/8)
        def p2(x,z): return nx*r0+tx*x+np.array([0,0,z])
        for q in range(4):
            zc=.128+q*.107; 
            for rot in(0,math.pi/4):
                sq=[p2(.047*math.cos(rot+b),zc+.047*math.sin(rot+b)) for b in np.arange(5)*math.pi/2]
                P.append(tube(sq,.0042,br,raw=True,c=6))
            for sx in(-1,1): P.append(tube([p2(sx*.047,zc),p2(sx*hw,zc)],.004,br,n=2,c=6))
            P.append(tube([p2(-hw,zc+.0535),p2(hw,zc+.0535)],.0045,br,n=2,c=6))
    def dome(u,t): 
        r=np.interp(u,[0,.1,.3,.5,.65,.75,.85,1],[.165,.160,.148,.105,.05,.034,.03,.012]); z=np.interp(u,[0,.1,.3,.5,.65,.75,.85,1],[.525,.545,.605,.675,.71,.735,.77,.80]); r=r*(1+.035*np.cos(8*t)*np.sin(np.pi*np.clip(u/.65,0,1))); return r*np.cos(t),r*np.sin(t),z
    P.append(surf(dome,60,96,br,'dome')); P.append(ball((0,0,.755),.036,br,scale=(1,1,.7)))
    P.append(tube([(.05*math.cos(a),0,.845+.05*math.sin(a)) for a in np.linspace(0,2*np.pi,40)],.007,br,raw=True,c=10))
    def cap(u,t): r=.118*np.sqrt(np.clip(u,0,1)); return r*np.cos(t)*(1+.12*np.sin(3*t)),r*np.sin(t),.735-1.05*r*r/.118-.0+.0*u
    if on:
        p=point((0,0,.30),energy*s*s,'#ff9a3c',.09*s); P.append(p)
    e=parent_(P,loc,yaw,s); return e
def parent_(P,loc,yaw=0,s=1):
    e=bpy.data.objects.new('e',None); bpy.context.collection.objects.link(e)
    for p in P: p.parent=e
    e.location=loc; e.rotation_euler=(0,0,yaw); e.scale=(s,s,s); return e
def box(c,sz,m,taper=1.,bev=.02,sub=0,name='box'):
    x,y,z=[q/2 for q in sz]; t=taper; V=[(-x,-y,0),(x,-y,0),(x,y,0),(-x,y,0),(-x*t,-y*t,2*z),(x*t,-y*t,2*z),(x*t,y*t,2*z),(-x*t,y*t,2*z)]
    o=mesh(name,V,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],m,False,c); b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=3; return o
def kasbah(loc,s=1.,yaw=0,seed=0,light=True):
    """little earthen Atlas kasbah: two tapered towers and a wall, carved merlons, lit windows, snow on every ledge"""
    cl=mat('clay','#b98462',rough=.96,noise=.2,nscale=5,bump=.8,bscale=28); dk=mat('clayd','#8d5a3e',rough=.96,bump=.6,bscale=30); wd=mat('wood','#4a3022',rough=.85,bump=.6,bscale=40); gl=mat('win','#ffad4a',emit=6 if light else .2); sn=snowmat(); P=[]
    def soft(c,sz,m=sn,d=.03):
        o=box(c,sz,m,bev=min(sz)*.38); o.modifiers['b'].segments=4; subsurf(o,2); displace(o,d,.12); P.append(o)
    def win(x,y,z,w,h):
        P.append(box((x,y+.012,z),(w,.05,h),gl,bev=.004)); P.append(tube([(x-w/2,y-.012,z),(x-w/2,y-.012,z+h*.72),(x-w*.3,y-.012,z+h),(x,y-.012,z+h*1.13),(x+w*.3,y-.012,z+h),(x+w/2,y-.012,z+h*.72),(x+w/2,y-.012,z)],.013,dk,n=24,c=8))
        P.append(tube([(x,y-.016,z),(x,y-.016,z+h*1.1)],.007,wd,n=2,c=6)); P.append(tube([(x-w/2,y-.016,z+h*.5),(x+w/2,y-.016,z+h*.5)],.007,wd,n=2,c=6))
        soft((x,y-.03,z-.035),(w*1.35,.07,.04),d=.01)
    def tower(x,y,w,h):
        P.append(box((x,y,0),(w,w,h),cl,taper=.84,bev=.025)); t=w*.84; f=lambda z:-(w/2)*(1-.16*z/h)
        n=4
        for i in range(n):
            for j in range(n):
                if 0<i<n-1 and 0<j<n-1: continue
                px=x+(i/(n-1)-.5)*t*.88; py=y+(j/(n-1)-.5)*t*.88
                P.append(box((px,py,h-.01),(t*.17,t*.17,.085),cl,bev=.012)); P.append(box((px,py,h+.07),(t*.10,t*.10,.05),cl,bev=.01)); soft((px,py,h+.105),(t*.15,t*.15,.045),d=.012)
        soft((x,y,h-.02),(t*.84,t*.84,.07))
        for q,z in enumerate((h*.80,h*.745)): # carved band of lozenges
            for i in range(6):
                px=x+(i/5-.5)*t*.80; P.append(box((px,y+f(z)-.004,z-.022),(.034,.025,.034),dk,bev=.004)); P[-1].rotation_euler=(0,math.pi/4,0)
        win(x,y+f(h*.5),h*.47,w*.24,h*.13)
        for i in range(5): P.append(tube([(x+(i/4-.5)*t*.72,y+f(h*.66)+.03,h*.66),(x+(i/4-.5)*t*.72,y+f(h*.66)-.055,h*.66)],.013,wd,n=2,c=8))
        return f
    tower(-.42,0,.52,1.30); tower(.46,.12,.46,1.02)
    P.append(box((.02,.10,0),(.62,.34,.74),cl,taper=.96,bev=.02)); soft((.02,.10,.72),(.56,.32,.07))
    # door
    P.append(box((.03,-.075,0),(.20,.05,.33),wd,bev=.01)); P.append(tube([(-.09,-.105,0),(-.09,-.105,.27),(-.05,-.105,.37),(.03,-.105,.42),(.11,-.105,.37),(.15,-.105,.27),(.15,-.105,0)],.022,dk,n=30,c=8)); P.append(box((.03,-.07,.33),(.17,.04,.05),gl,bev=.004))
    win(-.17,-.075,.50,.075,.11) if False else None
    for i in range(6): P.append(tube([(-.2+i*.09,-.02,.60),(-.2+i*.09,-.13,.60)],.012,wd,n=2,c=8))
    if light: P.append(point((-.42,-.45,.62),2.2*s*s,'#ff9b45',.08)); P.append(point((.03,-.35,.25),2.6*s*s,'#ff9b45',.08))
    for i in range(16):
        a=i/16*2*math.pi; soft((.02+.85*math.cos(a),.06+.42*math.sin(a),-.03),(.36,.26,.15+.08*random.random()),d=.06)
    return parent_(P,loc,yaw,s)
def noise2(x,y,seed=0,oct=5):
    from mathutils import noise
    f=np.vectorize(lambda a,b:noise.fractal(Vector((a+seed*17.3,b-seed*9.1,seed)),1.0,2.0,oct)); return f(x,y)
def ridged(x,y,seed=0):
    from mathutils import noise
    f=np.vectorize(lambda a,b:noise.ridged_multi_fractal(Vector((a+seed*13.7,b,seed*3.1)),.9,2.1,7,1.0,2.0)); return f(x,y)
def mountains(y,x0,x1,h,depth,seed,m,res=(420,110),fr=.12):
    X,Y=np.meshgrid(np.linspace(x0,x1,res[0]),np.linspace(0,depth,res[1])); R=ridged(X*fr,Y*fr*1.3,seed); prof=np.sin(np.clip(Y/depth,0,1)*np.pi*.62); Z=h*prof*(.25+.42*R)-.3
    V=np.stack([X,Y+y,Z],-1).reshape(-1,3); return mesh('mt',V,grid_faces(res[1],res[0],False),m)
def mountainmat(haze):
    k='mtn%s'%haze
    if k in _m: return _m[k]
    m=bpy.data.materials.new(k); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); g=N(nt,'ShaderNodeNewGeometry'); s=N(nt,'ShaderNodeSeparateXYZ'); nt.links.new(g.outputs['Normal'],s.inputs[0])
    tc=N(nt,'ShaderNodeTexCoord'); n=N(nt,'ShaderNodeTexNoise',_Scale=1.4,_Detail=8.); nt.links.new(tc.outputs['Object'],n.inputs['Vector']); a=N(nt,'ShaderNodeMath',operation='MULTIPLY_ADD'); a.inputs[1].default_value=.55; nt.links.new(n.outputs[0],a.inputs[0]); nt.links.new(s.outputs[2],a.inputs[2])
    r=N(nt,'ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.80; r.color_ramp.elements[1].position=.98; r.color_ramp.elements[0].color=hexc('#a98672'); r.color_ramp.elements[1].color=hexc('#f2f5fa'); nt.links.new(a.outputs[0],r.inputs[0])
    d=N(nt,'ShaderNodeBsdfDiffuse'); nt.links.new(r.outputs[0],d.inputs[0]); e=N(nt,'ShaderNodeEmission'); e.inputs[0].default_value=hexc('#d3e2f4'); e.inputs[1].default_value=1.15; mx=N(nt,'ShaderNodeMixShader',_Fac=haze); nt.links.new(d.outputs[0],mx.inputs[1]); nt.links.new(e.outputs[0],mx.inputs[2]); o=N(nt,'ShaderNodeOutputMaterial'); nt.links.new(mx.outputs[0],o.inputs[0]); _m[k]=m; return m
def ground(x0,x1,y0,y1,mounds=(),res=(500,320),amp=.10,seed=3,m=None):
    """mounds: (x,y,height,radius)"""
    X,Y=np.meshgrid(np.linspace(x0,x1,res[0]),y0+(y1-y0)*np.linspace(0,1,res[1])**1.4); Z=amp*noise2(X*.55,Y*.55,seed)+amp*.16*noise2(X*2.6,Y*2.6,seed+1,3)+.012*noise2(X*9,Y*9,seed+2,2)
    for (x,y,h,r) in mounds:
        d=np.hypot((X-x),(Y-y)*1.15)/r; k=np.where(d<1,.5+.5*np.cos(np.pi*np.clip(d,0,1)),0); Z=Z*(1-k*.8)+h*k
    V=np.stack([X,Y,Z],-1).reshape(-1,3); o=mesh('ground',V,grid_faces(res[1],res[0],False),m or snowmat())
    def at(x,y): i=np.argmin((X-x)**2+(Y-y)**2); return float(Z.ravel()[i])
    return o,at
