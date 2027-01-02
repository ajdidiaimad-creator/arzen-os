"""Draws the large watch of the home page in Blender. See README.md."""
import bpy,sys,math,json
from mathutils import Vector,Matrix
a=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
V,OUT,SC,SP=a[0],a[1],float(a[2]),int(a[3]);HANDS='hands' in a
VAR={
 'emerald':dict(dial=(.0,.06,.034),metal=(1,.70,.33),idx='baton',strap=(.012,.011,.010),stitch=(.03,.026,.02)),
 'blue':dict(dial=(.004,.024,.10),metal=(.80,.81,.83),idx='baton2',strap=(.008,.016,.04),stitch=(.3,.32,.36)),
 'black':dict(dial=(.012,.012,.013),metal=(.03,.03,.032),acc=(1,.68,.34),idx='dart',strap=(.01,.01,.01),stitch=(.55,.36,.17),sub=1),
 'ivory':dict(dial=(.74,.66,.53),metal=(.98,.58,.40),idx='roman',strap=(.16,.055,.022),stitch=(.5,.3,.17),light=1),
}[V]
acc=VAR.get('acc',VAR['metal'])
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;D=bpy.data
def mat(n,base,metal=0,rough=.3,**k):
    m=D.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*base,1);b.inputs['Metallic'].default_value=metal;b.inputs['Roughness'].default_value=rough
    for q,v in k.items():b.inputs[q.replace('_',' ')].default_value=v
    return m,b
def obj(n,vs,fs,m,ang=32,bev=0,seg=3):
    me=D.meshes.new(n);me.from_pydata(vs,[],fs);me.validate();me.update();o=D.objects.new(n,me);S.collection.objects.link(o);me.materials.append(m)
    import bmesh;bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free()
    me.shade_smooth();me.set_sharp_from_angle(angle=math.radians(ang))
    if bev:
        q=o.modifiers.new('b','BEVEL');q.width=bev;q.segments=seg;q.limit_method='ANGLE';q.harden_normals=True
    return o
def lathe(n,pr,m,N=360,ang=32,wob=None):
    vs=[];fs=[]
    for r,z in pr:
        for i in range(N):
            t=2*math.pi*i/N;rr=r*(1+(wob(t) if wob else 0));vs.append((rr*math.cos(t),rr*math.sin(t),z))
    for j in range(len(pr)-1):
        for i in range(N):k=(i+1)%N;fs.append((j*N+i,j*N+k,(j+1)*N+k,(j+1)*N+i))
    return obj(n,vs,fs,m,ang)
def prism(n,poly,z0,z1,m,bev=.01,M=None,seg=3):
    k=len(poly);vs=[(x,y,z0) for x,y in poly]+[(x,y,z1) for x,y in poly]
    if M:vs=[tuple(M@Vector(v)) for v in vs]
    fs=[tuple(range(k))[::-1],tuple(range(k,2*k))]+[(i,(i+1)%k,k+(i+1)%k,k+i) for i in range(k)]
    return obj(n,vs,fs,m,30,bev,seg)
pol,pb=mat('polished',VAR['metal'],1,.10 if V!='black' else .22)
bru,bb=mat('brushed',VAR['metal'],1,.3,Anisotropic=.7)
ac,_=mat('accent',acc,1,.2)
# dial: sunray
dm,db=mat('dial',VAR['dial'],.0 if VAR.get('light') else .85,.38 if not VAR.get('light') else .42,Anisotropic=.85)
nt=dm.node_tree;L=nt.links
tg=nt.nodes.new('ShaderNodeTangent');tg.direction_type='RADIAL';tg.axis='Z';L.new(tg.outputs[0],db.inputs['Tangent'])
if VAR.get('light'):db.inputs['Coat Weight'].default_value=.3
def masked(n,img,base,rough,z,lift=0):
    m,b=mat(n,base,1,rough);t=m.node_tree;tx=t.nodes.new('ShaderNodeTexImage');tx.image=D.images.load(os.path.abspath(img));tx.image.colorspace_settings.name='Non-Color'
    tr=t.nodes.new('ShaderNodeBsdfTransparent');mx=t.nodes.new('ShaderNodeMixShader');o=t.nodes['Material Output']
    t.links.new(tx.outputs[0],mx.inputs[0]);t.links.new(tr.outputs[0],mx.inputs[1]);t.links.new(b.outputs[0],mx.inputs[2]);t.links.new(mx.outputs[0],o.inputs[0])
    if lift:
        bu=t.nodes.new('ShaderNodeBump');bu.inputs['Strength'].default_value=.6;bu.inputs['Distance'].default_value=.01;t.links.new(tx.outputs[0],bu.inputs['Height']);t.links.new(bu.outputs[0],b.inputs['Normal'])
    e=1.3;q=obj(n,[(-e,-e,z),(e,-e,z),(e,e,z),(-e,e,z)],[(0,1,2,3)],m);uv=q.data.uv_layers.new()
    for l in q.data.loops:v=q.data.vertices[l.vertex_index].co;uv.data[l.index].uv=((v.x+e)/2/e,(v.y+e)/2/e)
dark=(.05,.03,.02)
inkc=dark if VAR.get('light') else (.85,.8,.7)
N=360
lathe('dial',[(1.275,0),(.6,0),(.0001,0)],dm)
LG='logo2.png' if VAR.get('light') else 'logo.png'
masked('logo',LG,acc if not VAR.get('light') else (.55,.27,.14),.38,.012,1)
for k in range(1,5):
    masked(f'logo{k}',LG,acc if not VAR.get('light') else (.55,.27,.14),.2,.012-.0025*k)
masked('track','track.png',inkc,.5,.002)
reh,_=mat('rehaut',VAR['dial'] if not VAR.get('light') else VAR['metal'],.9,.35)
lathe('rehaut',[(1.27,0),(1.335,.15)],reh)
lathe('bezel',[(1.335,.10),(1.335,.175),(1.345,.19),(1.355,.198),(1.40,.188),(1.44,.15),(1.465,.09),(1.47,.05),(1.46,.035)],pol,ang=40)
lathe('case',[(1.46,.035),(1.51,.025),(1.53,.005),(1.53,-.25),(1.51,-.28),(1.45,-.31),(1.3,-.38),(.9,-.42),(.001,-.42)],bru,ang=25)
# case side brushed: tangent around the axis
t=bru.node_tree;tg=t.nodes.new('ShaderNodeTangent');tg.direction_type='RADIAL';tg.axis='Z';t.links.new(tg.outputs[0],bb.inputs['Tangent'])
# crystal: reflections only, nothing is bent
g=D.materials.new('glass');g.use_nodes=True;t=g.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial');mx=t.nodes.new('ShaderNodeMixShader');fr=t.nodes.new('ShaderNodeFresnel');fr.inputs[0].default_value=1.33;tr=t.nodes.new('ShaderNodeBsdfTransparent');gl=t.nodes.new('ShaderNodeBsdfGlossy');gl.inputs['Roughness'].default_value=.02
mu=t.nodes.new('ShaderNodeMath');mu.operation='MULTIPLY';mu.inputs[1].default_value=.06;t.links.new(fr.outputs[0],mu.inputs[0]);t.links.new(mu.outputs[0],mx.inputs[0]);t.links.new(tr.outputs[0],mx.inputs[1]);t.links.new(gl.outputs[0],mx.inputs[2]);t.links.new(mx.outputs[0],o.inputs[0])
pr=[(1.335,.185)]+[(1.335*c,.185+.07*(1-c*c)) for c in(.98,.95,.9,.8,.6,.4,.2,.001)];lathe('glass',pr,g,ang=60)
# hour marks
def at(deg,r):return Matrix.Rotation(math.radians(-deg),4,'Z')@Matrix.Translation((0,r,0))
if VAR['idx']=='roman':
    f=D.fonts.load(os.path.abspath('roman.ttf'))
    for h,s in enumerate(['XII','I','II','III','IIII','V','VI','VII','VIII','IX','X','XI']):
        c=D.curves.new(s,'FONT');c.body=s;c.font=f;c.size=.37;c.extrude=.009;c.bevel_depth=.0035;c.align_x='CENTER';c.align_y='CENTER';q=D.objects.new(s,c);S.collection.objects.link(q);q.matrix_world=at(h*30,.985)@Matrix.Rotation(math.pi if h in(4,5,6,7,8) else 0,4,'Z')@Matrix.Translation((0,0,.011));c.materials.append(mat('rom',(.42,.19,.10),1,.25)[0])
else:
    for h in range(12):
        if VAR.get('sub') and h==6:continue
        xs=[-.05,.05] if h==0 else [0]
        for x in xs:
            M=at(h*30,1)@Matrix.Translation((x,0,0))
            if VAR['idx']=='baton':p=[(-.027,-.15),(.027,-.15),(.027,.15),(-.027,.15)]
            elif VAR['idx']=='baton2':p=[(-.018,-.17),(.018,-.17),(.033,.14),(-.033,.14)]
            else:p=[(-.008,-.19),(.008,-.19),(.04,.14),(-.04,.14)]
            prism('i',p,0,.05,ac,.014,M,2)
if VAR.get('sub'):
    c=-.56;sm,sb=mat('sub',(.02,.02,.021),.85,.33,Anisotropic=.9)
    t=sm.node_tree;w=t.nodes.new('ShaderNodeTexWave');w.wave_type='RINGS';w.rings_direction='Z';w.inputs['Scale'].default_value=26;tc=t.nodes.new('ShaderNodeTexCoord');bu=t.nodes.new('ShaderNodeBump');bu.inputs['Strength'].default_value=.25;bu.inputs['Distance'].default_value=.004;t.links.new(tc.outputs['Object'],w.inputs['Vector']);t.links.new(w.outputs[1],bu.inputs['Height']);t.links.new(bu.outputs[0],sb.inputs['Normal'])
    lathe('sub',[(.33,.004),(.15,.004),(.0001,.004)],sm).location=(0,c,0)
    lathe('subr',[(.325,.004),(.33,.02),(.342,.022),(.35,.004)],ac).location=(0,c,0)
    for i in range(24):
        l=.06 if i%6==0 else .03;prism('st',[(-.005,-l/2),(.005,-l/2),(.005,l/2),(-.005,l/2)],.004,.009,ac,0,Matrix.Translation((0,c,0))@at(i*15,.29-l/2+.015))
    if 'sh' in a:prism('sh',[(-.012,-.06),(.012,-.06),(.004,.22),(-.004,.22)],.02,.03,ac,.003,Matrix.Translation((0,c,0))@at(152,0))
# lugs
pf=[(1.05,0),(1.42,.0),(1.68,-.05),(1.86,-.16),(1.98,-.33),(2.02,-.5),(1.97,-.55),(1.86,-.5),(1.72,-.40),(1.5,-.33),(1.05,-.3)]
for sx in(-1,1):
    for sy in(-1,1):
        vs=[];k=len(pf)
        for j,(x0,x1) in enumerate([(.74,1.02)]):
            for xx in(x0,x1):
                for y,z in pf:
                    w=(y-1.05)/.97;X=xx if xx==x0 else x1-.06*w*w
                    vs.append((sx*X,sy*y,z))
        obj('lug',vs,[tuple(range(k)),tuple(range(k,2*k))]+[(i,(i+1)%k,k+(i+1)%k,k+i) for i in range(k)],pol,30,.03,4)
# crown
M=Matrix.Rotation(math.pi/2,4,'Y');cr=lathe('crown',[(.001,1.9),(.12,1.9),(.155,1.885),(.17,1.86),(.17,1.70),(.155,1.68),(.1,1.67),(.1,1.55)],pol,N=480,ang=50,wob=lambda t:.035*max(-.6,min(.6,math.sin(30*t))));cr.matrix_world=Matrix.Translation((-.06,0,-.12))@M
# strap
le,lb=mat('leather',VAR['strap'],0,.48,Specular_IOR_Level=.45);t=le.node_tree;tc=t.nodes.new('ShaderNodeTexCoord');vo=t.nodes.new('ShaderNodeTexVoronoi');vo.feature='DISTANCE_TO_EDGE';vo.inputs['Scale'].default_value=34;no=t.nodes.new('ShaderNodeTexNoise');no.inputs['Scale'].default_value=60;no.inputs['Detail'].default_value=6;ad=t.nodes.new('ShaderNodeMath');ad.operation='MULTIPLY_ADD';ad.inputs[1].default_value=.5;rp=t.nodes.new('ShaderNodeMapRange');rp.inputs[2].default_value=.12;rp.clamp=True;bu=t.nodes.new('ShaderNodeBump');bu.inputs['Strength'].default_value=.22;bu.inputs['Distance'].default_value=.012
t.links.new(tc.outputs['Object'],vo.inputs['Vector']);t.links.new(tc.outputs['Object'],no.inputs['Vector']);t.links.new(vo.outputs[0],rp.inputs[0]);t.links.new(no.outputs[0],ad.inputs[0]);t.links.new(rp.outputs[0],ad.inputs[2]);t.links.new(ad.outputs[0],bu.inputs['Height']);t.links.new(bu.outputs[0],lb.inputs['Normal'])
sm,_=mat('stitch',VAR['stitch'],0,.7)
def path(sy):
    p=Vector((0,sy*1.60,-.20));an=math.radians(-12);out=[];ds=.03
    for i in range(222):
        out.append((p.copy(),an));p=p+Vector((0,sy*math.cos(an),math.sin(an)))*ds;s=i*ds
        an-=math.radians(1.5 if s<.5 else (1.05 if s<2.6 else .95))
    return out
for sy in(-1,1):
    P=path(sy);U=28;vs=[];fs=[]
    for i,(p,an) in enumerate(P):
        s=i*.03;w=.715-.10*min(1,s/3.2);nrm=Vector((0,-sy*math.sin(an),math.cos(an)))
        pad=.105*math.exp(-s/2.0)+.05;cap=min(1,(s+.02)/.10)**.5
        for j in range(U+1):
            u=-1+2*j/U;h=.045+pad*(1-abs(u/.80)**3)*(abs(u)<.80)
            if abs(u)>.97:h-=.02
            vs.append(tuple(p+nrm*(h*cap)+Vector((u*w,0,0))))
        vs.append(tuple(p-nrm*.05+Vector((w,0,0))));vs.append(tuple(p-nrm*.05+Vector((-w,0,0))))
    R=U+3
    for i in range(len(P)-1):
        for j in range(R):k=(j+1)%R;fs.append((i*R+j,i*R+k,(i+1)*R+k,(i+1)*R+j))
    fs.append(tuple(range(R)));obj('strap',vs,fs,le,50)
    for i in range(4,180,4):
        (p,an),(q,_)=P[i],P[i+3];s=i*.03;w=.715-.10*min(1,s/3.2);nrm=Vector((0,-sy*math.sin(an),math.cos(an)))
        for sx in(-1,1):
            d=(q-p).normalized();x=Vector((1,0,0));B=[]
            c0=p+nrm*.052+x*(sx*w*.885);r=.013;ring=[(math.cos(z),math.sin(z)) for z in [k*math.pi/4 for k in range(8)]];n=5;vv=[];ff=[]
            for e in range(n):
                f=e/(n-1);hh=.5+.5*math.sin(math.pi*f)
                for cx,cy in ring:vv.append(tuple(c0+d*(f*.078)+x*(cx*r*hh)+nrm*(cy*r*hh+.004*math.sin(math.pi*f))))
            for e in range(n-1):
                for k in range(8):ff.append((e*8+k,e*8+(k+1)%8,(e+1)*8+(k+1)%8,(e+1)*8+k))
            obj('s',vv,ff,sm,80)
# camera: from the front, lower left, turned so that twelve leans to the right
d=Vector((-.30,-.60,1)).normalized();dist=17;f=(-d);up0=Vector((0,1,0));r=f.cross(up0).normalized();u=r.cross(f);ro=math.radians(20);u2=u*math.cos(ro)-r*math.sin(ro);r2=f.cross(u2)
cam=D.cameras.new('c');co=D.objects.new('c',cam);S.collection.objects.link(co);S.camera=co;R=Matrix((r2,u2,-f)).transposed()
W,Hh=2000,3000;cam.sensor_fit='VERTICAL';cam.sensor_height=36;px=392.0;foc=px*dist/Hh*36;cam.lens=foc
cx,cy=1010,1305;cam.shift_x=-(cx-W/2)/Hh;cam.shift_y=(cy-Hh/2)/Hh
co.matrix_world=Matrix.Translation(d*dist)@R.to_4x4()
cam.dof.use_dof=True;cam.dof.focus_distance=dist-.25;cam.dof.aperture_fstop=foc/1000/ (.00042*1000) if 0 else .55
# the exact projection of the dial's own coordinates (x right, y DOWN, z up) to the 2000x3000 picture
K=Matrix(((px*dist,0,cx),(0,px*dist,cy),(0,0,1)));Rw=Matrix((r2,-u2,f));tt=-(Rw@(d*dist));E=[[Rw[i][0],-Rw[i][1],Rw[i][2],tt[i]] for i in range(3)]
Pm=[[sum(K[i][k]*E[k][j] for k in range(3)) for j in range(4)] for i in range(3)];n=Pm[2][3];json.dump([v/n for row in Pm for v in row],open('P.json','w'))
# light
S.world=D.worlds.new('w');S.world.use_nodes=True;S.world.node_tree.nodes['Background'].inputs[0].default_value=(.02,.022,.026,1);S.world.node_tree.nodes['Background'].inputs[1].default_value=.25
def area(loc,to,sx,sy,e,col=(1,1,1)):
    l=D.lights.new('a','AREA');l.shape='RECTANGLE';l.size=sx;l.size_y=sy;l.energy=e;l.color=col;o=D.objects.new('a',l);S.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(loc)-Vector(to)).to_track_quat('Z','Y').to_euler();o.visible_camera=False
k=.45 if VAR.get('light') else 1
def wv(a,b,c):return r2*a+u2*b+d*c
area(wv(-6,7,5),(0,0,0),6,2.2,900*k,(1,.93,.84))
area(wv(7,2.5,2.5),(0,0,0),1.2,7,420,(1,.80,.60))
area(wv(-7.5,-1.5,2),(0,0,0),.8,8,330,(.72,.84,1))
area(wv(1,-8,4),(0,-1,0),6,1,150,(1,.82,.65))
area(wv(-3,2.5,9),(0,0,0),3.5,3.5,85*k,(1,.95,.88))
area(wv(5.5,6,5),(0,0,0),2,3,200*k,(1,.88,.74))
area(wv(2,9,-3),(0,0,0),8,1,500,(1,.86,.7))
# backdrop: nearly black, a soft warm glow behind
bd=D.materials.new('bd');bd.use_nodes=True;t=bd.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial');em=t.nodes.new('ShaderNodeEmission');gr=t.nodes.new('ShaderNodeTexGradient');gr.gradient_type='SPHERICAL';tc=t.nodes.new('ShaderNodeTexCoord');ra=t.nodes.new('ShaderNodeValToRGB');ra.color_ramp.elements[0].color=(.0030,.0026,.0023,1);ra.color_ramp.elements[1].color=(.030,.018,.011,1);ra.color_ramp.interpolation='EASE'
t.links.new(tc.outputs['Object'],gr.inputs[0]);t.links.new(gr.outputs[1],ra.inputs[0]);t.links.new(ra.outputs[0],em.inputs[0]);t.links.new(em.outputs[0],o.inputs[0])
q=obj('bd',[(-3,-3,0),(3,-3,0),(3,3,0),(-3,3,0)],[(0,1,2,3)],bd);q.matrix_world=Matrix.Translation(-d*9+r2*-3.2+u2*1.2)@R.to_4x4()@Matrix.Scale(6,4);q.visible_glossy=False;q.visible_diffuse=False
if HANDS:
    for deg,l,wd,z in((305,.6,.042,.07),(54,.92,.036,.09)):
        prism('h',[(-.02,-.17),(.02,-.17),(wd,l*.82),(0,l),(-wd,l*.82)],z,z+.014,ac,.006,Matrix.Rotation(math.radians(-deg),4,'Z'),2)
S.render.engine='CYCLES';S.cycles.samples=SP;S.cycles.use_denoising=True;S.cycles.max_bounces=8;S.cycles.transparent_max_bounces=16;S.cycles.sample_clamp_indirect=4
S.render.resolution_x=W;S.render.resolution_y=Hh;S.render.resolution_percentage=int(SC*100);S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Medium High Contrast';S.render.image_settings.file_format='PNG';S.render.filepath=OUT;S.render.threads_mode='AUTO'
bpy.ops.render.render(write_still=True)
