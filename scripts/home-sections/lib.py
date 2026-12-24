import bpy, numpy as np, math, random
from mathutils import Vector, Matrix
rng=np.random.default_rng(7); random.seed(7)
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def hexc(h):
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)]
    return tuple(((x/12.92) if x<=.04045 else ((x+.055)/1.055)**2.4) for x in c)+(1,)
def N(nt,t,**k):
    n=nt.nodes.new(t)
    for a,v in k.items():
        if a.startswith('_'): n.inputs[a[1:].replace('_',' ')].default_value=v
        else: setattr(n,a,v)
    return n
_m={}
def mat(name,col,rough=.9,metal=0,noise=.0,nscale=30,bump=0,bscale=200,sheen=0,sss=0,emit=0,col2=None,coat=0,vcol=False):
    if name in _m: return _m[name]
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=nt.nodes.get('Principled BSDF')
    if b is None:
        nt.nodes.clear(); b=N(nt,'ShaderNodeBsdfPrincipled'); o=N(nt,'ShaderNodeOutputMaterial'); nt.links.new(b.outputs[0],o.inputs[0])
    c=hexc(col); b.inputs['Base Color'].default_value=c; b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    b.inputs['Sheen Weight'].default_value=sheen; b.inputs['Coat Weight'].default_value=coat
    if sss: b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(.06,.06,.07); b.inputs['Subsurface Scale'].default_value=1
    if emit: b.inputs['Emission Color'].default_value=c; b.inputs['Emission Strength'].default_value=emit
    tc=N(nt,'ShaderNodeTexCoord')
    out=None
    if noise or col2:
        n=N(nt,'ShaderNodeTexNoise',_Scale=nscale,_Detail=6.); nt.links.new(tc.outputs['Object'],n.inputs['Vector'])
        r=N(nt,'ShaderNodeValToRGB'); nt.links.new(n.outputs[0],r.inputs[0])
        d=hexc(col2) if col2 else tuple(x*(1-noise) for x in c[:3])+(1,)
        l=c if col2 else tuple(min(1,x*(1+noise*.7)) for x in c[:3])+(1,)
        r.color_ramp.elements[0].position=.32; r.color_ramp.elements[1].position=.68
        r.color_ramp.elements[0].color=d; r.color_ramp.elements[1].color=l; out=r.outputs[0]
        nt.links.new(out,b.inputs['Base Color'])
    if vcol:
        a=N(nt,'ShaderNodeVertexColor',layer_name='Col'); nt.links.new(a.outputs[0],b.inputs['Base Color'])
    if bump:
        n=N(nt,'ShaderNodeTexNoise',_Scale=bscale,_Detail=8.); nt.links.new(tc.outputs['Object'],n.inputs['Vector'])
        bp=N(nt,'ShaderNodeBump',_Strength=bump,_Distance=.01); nt.links.new(n.outputs[0],bp.inputs['Height']); nt.links.new(bp.outputs[0],b.inputs['Normal'])
    _m[name]=m; return m
def mesh(name,v,f,m,smooth=True,loc=(0,0,0)):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(map(float,x)) for x in v],[],[tuple(map(int,x)) for x in f]); me.update()
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    o=bpy.data.objects.new(name,me); o.location=loc; bpy.context.collection.objects.link(o)
    if m: me.materials.append(m)
    return o
def grid_faces(r,c,wrap):
    f=[]
    for i in range(r-1):
        for j in range(c if wrap else c-1):
            k=(j+1)%c; f.append((i*c+j,i*c+k,(i+1)*c+k,(i+1)*c+j))
    return f
def surf(fn,r,c,m,name='s',wrap=True,cap=False):
    """fn(u,t)->xyz arrays; u along 0..1, t around 0..2pi"""
    u=np.linspace(0,1,r)[:,None]*np.ones((1,c)); t=np.linspace(0,2*np.pi,c,endpoint=not wrap)[None,:]*np.ones((r,1))
    P=np.stack(np.broadcast_arrays(*fn(u,t)),-1).reshape(-1,3); f=grid_faces(r,c,wrap)
    if cap:
        P=np.vstack([P,P[:c].mean(0),P[-c:].mean(0)]); a,b=len(P)-2,len(P)-1
        f+=[(a,(j+1)%c,j) for j in range(c)]+[(b,(r-1)*c+j,(r-1)*c+(j+1)%c) for j in range(c)]
    return mesh(name,P,f,m)
def catmull(pts,n):
    p=np.array(pts,float); p=np.vstack([2*p[0]-p[1],p,2*p[-1]-p[-2]]); out=[]
    s=len(p)-3
    for x in np.linspace(0,s-1e-6,n):
        i=int(x); t=x-i; a,b,c,d=p[i:i+4]
        out.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3))
    return np.array(out)
def tube(pts,rad,m,n=40,c=16,name='tube',flat=1,up=(0,0,1),raw=False,cap=True,twist=0):
    P=np.array(pts,float) if raw else catmull(pts,n); n=len(P)
    R=np.interp(np.linspace(0,1,n),np.linspace(0,1,len(rad)),rad) if hasattr(rad,'__len__') else np.full(n,rad)
    T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]+1e-9
    V=[];U=np.array(up,float)
    a=np.cross(T[0],U); 
    if np.linalg.norm(a)<1e-3: a=np.cross(T[0],[1,0,.1])
    a/=np.linalg.norm(a)
    for i in range(n):
        a=a-T[i]*a.dot(T[i]); a/=np.linalg.norm(a)+1e-9; b=np.cross(T[i],a)
        t=np.linspace(0,2*np.pi,c,endpoint=False)+twist*i
        V.append(P[i]+R[i]*(np.cos(t)[:,None]*a+flat*np.sin(t)[:,None]*b))
    V=np.vstack(V); f=grid_faces(n,c,True)
    if cap:
        V=np.vstack([V,P[0],P[-1]]); A,B=len(V)-2,len(V)-1
        f+=[(A,(j+1)%c,j) for j in range(c)]+[(B,(n-1)*c+j,(n-1)*c+(j+1)%c) for j in range(c)]
    return mesh(name,V,f,m)
def ball(loc,r,m,seg=32,scale=(1,1,1),rot=None,name='ball'):
    def fn(u,t):
        p=u*np.pi; return r*scale[0]*np.sin(p)*np.cos(t),r*scale[1]*np.sin(p)*np.sin(t),r*scale[2]*np.cos(p)
    o=surf(fn,seg//2+1,seg,m,name); o.location=loc
    if rot: o.rotation_euler=rot
    return o
def world_mesh(o):
    dg=bpy.context.evaluated_depsgraph_get(); bpy.context.view_layer.update(); e=o.evaluated_get(dg); me=e.to_mesh(); me.calc_loop_triangles()
    v=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',v); v=v.reshape(-1,3)
    M=np.array(o.matrix_world); v=v@M[:3,:3].T+M[:3,3]
    t=np.empty(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('vertices',t); t=t.reshape(-1,3)
    e.to_mesh_clear(); return v,t
def scatter(o,n,face=None):
    v,t=world_mesh(o); a,b,c=v[t[:,0]],v[t[:,1]],v[t[:,2]]; nn=np.cross(b-a,c-a); ar=np.linalg.norm(nn,axis=1); nn/=ar[:,None]+1e-12
    p=ar.copy()
    if face is not None: p*=face(nn,(a+b+c)/3)
    k=rng.choice(len(t),n,p=p/p.sum()); u,w=rng.random((2,n)); s=u+w>1; u[s],w[s]=1-u[s],1-w[s]
    return a[k]+u[:,None]*(b-a)[k]+w[:,None]*(c-a)[k],nn[k]
def fuzz(o,n,L=.016,w=.0011,m=None,lay=1.1,sign=1,curl=.6,colors=None):
    """thin two-segment fibres over the surface: felt nap, fur, wool"""
    P,Nn=scatter(o,n); Nn=Nn*sign; r=rng.normal(size=(n,3)); d=Nn+lay*r*.6; d/=np.linalg.norm(d,axis=1)[:,None]
    d2=d+curl*rng.normal(size=(n,3)); d2/=np.linalg.norm(d2,axis=1)[:,None]
    l=L*(.4+rng.random(n)[:,None]*.9); s=np.cross(d,rng.normal(size=(n,3))); s/=np.linalg.norm(s,axis=1)[:,None]+1e-9; s*=w
    A=P-Nn*L*.1; B=A+d*l*.55; C=B+d2*l*.45
    V=np.stack([A-s,A+s,B-s*.8,B+s*.8,C],1).reshape(-1,3); i=np.arange(n)[:,None]*5
    me=bpy.data.meshes.new('fuzz'); q=np.hstack([i,i+1,i+3,i+2]); t=np.hstack([i+2,i+3,i+4])
    me.vertices.add(len(V)); me.vertices.foreach_set('co',V.ravel()); lo=np.concatenate([q.ravel(),t.ravel()]); me.loops.add(len(lo)); me.loops.foreach_set('vertex_index',lo)
    me.polygons.add(2*n); me.polygons.foreach_set('loop_start',np.concatenate([np.arange(n)*4,4*n+np.arange(n)*3])); me.update(calc_edges=True)
    ob=bpy.data.objects.new('fuzz',me); bpy.context.collection.objects.link(ob); me.materials.append(m or o.data.materials[0]); return ob
def displace(o,strength,size,mid=.5,typ='CLOUDS',depth=3):
    t=bpy.data.textures.new('t',typ); t.noise_scale=size
    if typ=='CLOUDS': t.noise_depth=depth
    d=o.modifiers.new('d','DISPLACE'); d.texture=t; d.strength=strength; d.mid_level=mid; d.texture_coords='GLOBAL'; return d
def subsurf(o,l=2):
    s=o.modifiers.new('s','SUBSURF'); s.levels=l; s.render_levels=l; return s
def area(loc,to,size,e,col='#ffffff',sy=None):
    l=bpy.data.lights.new('a','AREA'); l.energy=e; l.size=size; l.color=hexc(col)[:3]
    if sy: l.shape='RECTANGLE'; l.size_y=sy
    o=bpy.data.objects.new('a',l); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.collection.objects.link(o); return o
def point(loc,e,col='#ffb35c',r=.03):
    l=bpy.data.lights.new('p','POINT'); l.energy=e; l.shadow_soft_size=r; l.color=hexc(col)[:3]; o=bpy.data.objects.new('p',l); o.location=loc; bpy.context.collection.objects.link(o); return o
def world(top,bot,s=1):
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; nt=w.node_tree; nt.nodes.clear()
    tc=N(nt,'ShaderNodeTexCoord'); sx=N(nt,'ShaderNodeSeparateXYZ'); r=N(nt,'ShaderNodeValToRGB'); bg=N(nt,'ShaderNodeBackground',_Strength=s); o=N(nt,'ShaderNodeOutputWorld')
    nt.links.new(tc.outputs['Generated'],sx.inputs[0]); nt.links.new(sx.outputs[2],r.inputs[0]); nt.links.new(r.outputs[0],bg.inputs[0]); nt.links.new(bg.outputs[0],o.inputs[0])
    r.color_ramp.elements[0].color=hexc(bot); r.color_ramp.elements[1].color=hexc(top); r.color_ramp.elements[0].position=.0; r.color_ramp.elements[1].position=.45
    lp=N(nt,'ShaderNodeLightPath'); mm=N(nt,'ShaderNodeMath',operation='MULTIPLY_ADD'); mm.inputs[1].default_value=s*CAMSKY; mm.inputs[2].default_value=s; nt.links.new(lp.outputs['Is Camera Ray'],mm.inputs[0]); nt.links.new(mm.outputs[0],bg.inputs['Strength']); return w
CAMSKY=.7
def camera(loc,to,lens=60,fstop=None,focus=None,shift=(0,0)):
    c=bpy.data.cameras.new('c'); c.lens=lens; o=bpy.data.objects.new('c',c); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.collection.objects.link(o); bpy.context.scene.camera=o
    c.shift_x,c.shift_y=shift; c.clip_end=500
    if fstop: c.dof.use_dof=True; c.dof.aperture_fstop=fstop; c.dof.focus_distance=focus
    return o
def render(path,w,h,spp=64,transparent=False,exposure=0,look='AgX - Medium High Contrast',view='AgX',border=None):
    s=bpy.context.scene; s.render.engine='CYCLES'; c=s.cycles; c.device='CPU'; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=.02
    c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.max_bounces=8; c.diffuse_bounces=4; c.glossy_bounces=4; c.transparent_max_bounces=8; c.caustics_reflective=False; c.caustics_refractive=False
    c.sample_clamp_indirect=4; s.render.use_persistent_data=False
    s.render.resolution_x=w; s.render.resolution_y=h; s.render.film_transparent=transparent; s.render.filepath=path; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA' if transparent else 'RGB'
    s.view_settings.view_transform=view; s.view_settings.exposure=exposure
    try: s.view_settings.look=look
    except Exception as e: print(e)
    bpy.ops.render.render(write_still=True)
