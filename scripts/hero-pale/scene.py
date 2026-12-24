"""One path-traced scene per house: plaster wall with two arches, stone table, round travertine podium.
Units: bottle height = 1, podium top z=0, bottle at x=y=0.
usage: scene.py <dukhni|osma> <out.png> <x0> <x1> <z0> <z1> <px per unit> <samples> [profile.json]"""
import bpy,sys,json,math
from mathutils import Vector
S,out=sys.argv[1],sys.argv[2];x0,x1,z0,z1,ppu,spp=map(float,sys.argv[3:9]);prof=sys.argv[9] if len(sys.argv)>9 else None
OS=S=='osma'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene;col=sc.collection
H,DIST=.8,6.5
def mat(name):
    m=bpy.data.materials.new(name);m.use_nodes=True;t=m.node_tree;t.nodes.clear();return m,t
def N(t,k,**kw):
    n=t.nodes.new(k)
    for a,v in kw.items():
        if a.startswith('i_'): n.inputs[a[2:].replace('_',' ')].default_value=v
        else: setattr(n,a,v)
    return n
def ramp(t,stops,src):
    r=N(t,'ShaderNodeValToRGB');e=r.color_ramp.elements
    while len(e)<len(stops):e.new(.5)
    for q,(p,c) in zip(e,stops):q.position=p;q.color=(*c,1) if len(c)==3 else c
    t.links.new(src,r.inputs[0]);return r.outputs[0]
def g(v):return (v,v,v)
def lin(h):
    c=[int(h[i:i+2],16)/255 for i in(1,3,5)];return tuple(((v+.055)/1.055)**2.4 if v>.04045 else v/12.92 for v in c)
def stone(name,a,b,pits,scale,rough,bands=True):
    m,t=mat(name);L=t.links.new;tc=N(t,'ShaderNodeTexCoord').outputs['Object']
    mp=N(t,'ShaderNodeMapping');mp.inputs['Scale'].default_value=(1,1,5 if bands else 1);L(tc,mp.inputs[0])
    big=N(t,'ShaderNodeTexNoise',i_Scale=1.6*scale,i_Detail=8,i_Roughness=.6,i_Distortion=.6);L(mp.outputs[0],big.inputs['Vector'])
    mp2=N(t,'ShaderNodeMapping');mp2.inputs['Scale'].default_value=(2.2,5.5,16);mp2.inputs['Rotation'].default_value=(.03,.06,.35);L(tc,mp2.inputs[0])
    vein=N(t,'ShaderNodeTexNoise',i_Scale=1.3*scale,i_Detail=10,i_Roughness=.62,i_Distortion=1.1);L(mp2.outputs[0],vein.inputs['Vector'])
    c1=ramp(t,[(.3,a),(.7,b)],big.outputs[0])
    c2=ramp(t,[(.32,g(.74)),(.5,g(1)),(.66,g(.88))],vein.outputs[0])
    mx=N(t,'ShaderNodeMix',data_type='RGBA',blend_type='MULTIPLY');mx.inputs[0].default_value=.8;L(c1,mx.inputs[6]);L(c2,mx.inputs[7]);cur=mx.outputs[2]
    fine=N(t,'ShaderNodeTexNoise',i_Scale=70,i_Detail=6,i_Roughness=.7);L(tc,fine.inputs['Vector'])
    bs=N(t,'ShaderNodeBsdfPrincipled',i_Roughness=rough);bs.inputs['Specular IOR Level'].default_value=.4
    bp=N(t,'ShaderNodeBump',i_Strength=.12,i_Distance=.01);L(fine.outputs[0],bp.inputs['Height'])
    if pits:
        mp3=N(t,'ShaderNodeMapping');mp3.inputs['Scale'].default_value=(1,1,2.6);L(tc,mp3.inputs[0])
        p=N(t,'ShaderNodeTexNoise',i_Scale=30,i_Detail=6,i_Roughness=.7,i_Distortion=.5);L(mp3.outputs[0],p.inputs['Vector'])
        cl=N(t,'ShaderNodeTexNoise',i_Scale=3.2,i_Detail=2);L(mp3.outputs[0],cl.inputs['Vector'])
        ad=N(t,'ShaderNodeMath',operation='MULTIPLY_ADD');L(cl.outputs[0],ad.inputs[0]);ad.inputs[1].default_value=.45;L(p.outputs[0],ad.inputs[2])
        th=ramp(t,[(pits-.012,g(1)),(pits+.045,g(0))],ad.outputs[0]) if False else None
        mr=N(t,'ShaderNodeMapRange');mr.inputs['From Min'].default_value=pits;mr.inputs['From Max'].default_value=pits+.05;mr.interpolation_type='SMOOTHSTEP';geo=N(t,'ShaderNodeNewGeometry');sn=N(t,'ShaderNodeSeparateXYZ');L(geo.outputs['True Normal'],sn.inputs[0])
        tp=N(t,'ShaderNodeMath',operation='MULTIPLY_ADD');L(sn.outputs[2],tp.inputs[0]);tp.inputs[1].default_value=-.075;L(ad.outputs[0],tp.inputs[2]);L(tp.outputs[0],mr.inputs[0])
        dk=N(t,'ShaderNodeMix',data_type='RGBA');L(mr.outputs[0],dk.inputs[0]);dk.inputs[7].default_value=(*[v*.5 for v in (a[0],a[1]*.86,a[2]*.7)],1);L(cur,dk.inputs[6]);cur=dk.outputs[2]
        b2=N(t,'ShaderNodeBump',i_Strength=.9,i_Distance=.022);b2.invert=True;L(mr.outputs[0],b2.inputs['Height']);L(bp.outputs[0],b2.inputs['Normal']);bp=b2
    L(cur,bs.inputs['Base Color']);L(bp.outputs[0],bs.inputs['Normal'])
    L(bs.outputs[0],N(t,'ShaderNodeOutputMaterial').inputs[0]);return m
def plaster(name,a,b):
    m,t=mat(name);L=t.links.new;tc=N(t,'ShaderNodeTexCoord').outputs['Object']
    n1=N(t,'ShaderNodeTexNoise',i_Scale=.9,i_Detail=7,i_Roughness=.62,i_Distortion=.8);L(tc,n1.inputs['Vector'])
    n2=N(t,'ShaderNodeTexNoise',i_Scale=9,i_Detail=8,i_Roughness=.6,i_Distortion=.5);L(tc,n2.inputs['Vector'])
    bs=N(t,'ShaderNodeBsdfPrincipled',i_Roughness=.85);L(ramp(t,[(.3,a),(.7,b)],n1.outputs[0]),bs.inputs['Base Color'])
    bp=N(t,'ShaderNodeBump',i_Strength=.35,i_Distance=.03);L(n2.outputs[0],bp.inputs['Height']);L(bp.outputs[0],bs.inputs['Normal'])
    L(bs.outputs[0],N(t,'ShaderNodeOutputMaterial').inputs[0]);return m
def cube(n,lo,hi,m):
    bpy.ops.mesh.primitive_cube_add(size=1,location=[(a+b)/2 for a,b in zip(lo,hi)]);o=bpy.context.object;o.name=n;o.scale=[b-a for a,b in zip(lo,hi)];bpy.ops.object.transform_apply(location=False,scale=True);o.data.materials.append(m);return o
if OS: wa,wb=lin('#dcbfa6'),lin('#ecd6c1');ta,tb=lin('#d9b79a'),lin('#ecd5bd');pa,pb=lin('#d8b494'),lin('#eed8bf')
else:  wa,wb=lin('#cdae90'),lin('#e0c8ac');ta,tb=lin('#cdaa88'),lin('#e4c9aa');pa,pb=lin('#cfa47c'),lin('#e8caa6')
W=plaster('wall',wa,wb);T=stone('table',ta,tb,0,.7,.28,False);P=stone('podium',pa,pb,.80,1.4,.5)
PT=.1
cube('table',(-14,-6.2,-PT-.4),(14,8,-PT),T)
bpy.ops.mesh.primitive_cylinder_add(vertices=256,radius=.8,depth=PT,location=(0,0,-PT/2));pod=bpy.context.object;pod.data.materials.append(P)
bv=pod.modifiers.new('b','BEVEL');bv.width=.008;bv.segments=3;bv.limit_method='ANGLE';bpy.ops.object.shade_smooth_by_angle(angle=.6)
# wall with arches
WY,WT=3.2,.26
cu=bpy.data.curves.new('wall','CURVE');cu.dimensions='2D';cu.fill_mode='BOTH';cu.extrude=WT/2;cu.bevel_depth=.02;cu.bevel_resolution=3
def poly(pts):
    s=cu.splines.new('POLY');s.points.add(len(pts)-1)
    for q,(x,y) in zip(s.points,pts):q.co=(x,y,0,1)
    s.use_cyclic_u=True
poly([(-14,-.6),(14,-.6),(14,9),(-14,9)])
def arch(cx,hw,sp,pointed):
    pts=[(cx-hw,-.4)]
    n=40
    if pointed: # two arcs, centres set in from the sides
        R=hw*1.35;c=R-hw;a1=math.acos(c/R)
        pts+=[(cx+c-R*math.cos(a1*i/n),sp+R*math.sin(a1*i/n)) for i in range(n+1)]
        pts+=[(cx-c+R*math.cos(a1*(n-i)/n),sp+R*math.sin(a1*(n-i)/n)) for i in range(1,n+1)]
    else: pts+=[(cx-hw*math.cos(math.pi*i/(2*n)),sp+hw*math.sin(math.pi*i/(2*n))) for i in range(2*n+1)]
    pts.append((cx+hw,-.4));poly(pts)
for k in range(-5,5):arch((k+.5)*2.72,.82,1.05 if OS else 1.0,not OS)
wo=bpy.data.objects.new('wall',cu);wo.rotation_euler=(math.pi/2,0,0);wo.location=(0,WY+WT/2,0);cu.materials.append(W);col.objects.link(wo)
cube('back',(-14,WY+WT-.01,-.6),(14,WY+WT+.2,9),W)
# sun through a screen
d=Vector((-.62,.55,-.72) if OS else (.62,.55,-.72)).normalized()
sun=bpy.data.lights.new('sun','SUN');sun.energy=5.2 if OS else 5.6;sun.color=(1,.88,.74) if OS else (1,.85,.68);sun.angle=.03
so=bpy.data.objects.new('sun',sun);so.rotation_euler=d.to_track_quat('-Z','Y').to_euler();col.objects.link(so)
m,t=mat('gobo');L=t.links.new;tc=N(t,'ShaderNodeTexCoord').outputs['Object']
no=N(t,'ShaderNodeTexNoise',i_Scale=.55,i_Detail=2);L(tc,no.inputs['Vector'])
rot=N(t,'ShaderNodeMapping');L(tc,rot.inputs[0]);rot.inputs['Rotation'].default_value=(0,0,math.radians(float(__import__('os').environ.get('GA','32' if not OS else '-32'))));rot.inputs['Location'].default_value=(float(__import__('os').environ.get('GX','0')),0,0)
sx=N(t,'ShaderNodeSeparateXYZ');L(rot.outputs[0],sx.inputs[0])
def math_(op,a,b,c=None):
    n=N(t,'ShaderNodeMath',operation=op)
    for i,v in enumerate((a,b,c)):
        if v is None:continue
        if isinstance(v,(int,float)):n.inputs[i].default_value=v
        else:L(v,n.inputs[i])
    return n.outputs[0]
u=math_('MULTIPLY_ADD',no.outputs[0],.5,sx.outputs[0])
w1=math_('SINE',math_('MULTIPLY',u,3.6),0);w2=math_('SINE',math_('MULTIPLY_ADD',u,9.7,1.1),0)
w=math_('MULTIPLY_ADD',w2,.8,w1)
mr=N(t,'ShaderNodeMapRange');mr.inputs['From Min'].default_value=-.35;mr.inputs['From Max'].default_value=.35;mr.interpolation_type='SMOOTHSTEP';L(w,mr.inputs[0])
lo=.10
mr.inputs['To Min'].default_value=lo;val=mr.outputs[0]
if not OS: # carved wooden screen: small lattice inside part of the light
    def lat(ax):
        return math_('ABSOLUTE',math_('SINE',math_('MULTIPLY',ax,9.5),0),0)
    lx=lat(math_('ADD',sx.outputs[0],sx.outputs[1]));ly=lat(math_('SUBTRACT',sx.outputs[0],sx.outputs[1]))
    mn=math_('MINIMUM',lx,ly);mm=N(t,'ShaderNodeMapRange');mm.inputs['From Min'].default_value=.22;mm.inputs['From Max'].default_value=.42;L(mn,mm.inputs[0])
    # only away from the bottle: strength grows with |x|
    gate=N(t,'ShaderNodeMapRange');gate.inputs['From Min'].default_value=1.0;gate.inputs['From Max'].default_value=1.8;gate.interpolation_type='SMOOTHSTEP';L(math_('ABSOLUTE',sx.outputs[1],0),gate.inputs[0])
    lk=math_('ADD',mm.outputs[0],math_('SUBTRACT',1,gate.outputs[0]));lk=math_('MINIMUM',lk,1)
    val=math_('MULTIPLY',val,math_('MULTIPLY_ADD',lk,.75,.25))
tr=N(t,'ShaderNodeBsdfTransparent');cb=N(t,'ShaderNodeCombineColor');[L(val,cb.inputs[i]) for i in range(3)];L(cb.outputs[0],tr.inputs[0]);L(tr.outputs[0],N(t,'ShaderNodeOutputMaterial').inputs[0])
bpy.ops.mesh.primitive_plane_add(size=60);gb=bpy.context.object;gb.data.materials.append(m)
gb.rotation_euler=so.rotation_euler;gb.location=Vector((0,0,.4))-d*9
for a in('visible_camera','visible_diffuse','visible_glossy','visible_transmission'):setattr(gb,a,False)
wd=bpy.data.worlds.new('w');sc.world=wd;wd.use_nodes=True;bg=wd.node_tree.nodes['Background'];bg.inputs[0].default_value=(1,.95,.90,1) if OS else (1,.92,.83,1);bg.inputs[1].default_value=.62 if OS else .5
if prof:
    p=json.load(open(prof));import bmesh
    me=bpy.data.meshes.new('b');bm=bmesh.new();rings=[];K=64
    for z,l,r in p['rows']:
        c=(l+r)/2;hw=(r-l)/2
        e=p['sq'];ring=[]
        for i in range(K):
            a=2*math.pi*i/K;cs,sn=math.cos(a),math.sin(a);sg=lambda v:math.copysign(abs(v)**(2/e),v)
            ring.append(bm.verts.new((c+hw*sg(cs),hw*p['depth']*sg(sn),z)))
        rings.append(ring)
    for A,B in zip(rings,rings[1:]):
        for i in range(K):bm.faces.new((A[i],A[(i+1)%K],B[(i+1)%K],B[i]))
    bm.faces.new(rings[0][::-1]);bm.faces.new(rings[-1]);bm.to_mesh(me);me.shade_smooth()
    m,t=mat('bot');L=t.links.new;c=(*lin(p['color']),1)
    df=N(t,'ShaderNodeBsdfPrincipled',i_Roughness=.35);df.inputs['Base Color'].default_value=c
    tr=N(t,'ShaderNodeBsdfTransparent');tr.inputs[0].default_value=(*[max(v,.02)**.5 for v in c[:3]],1)
    mx=N(t,'ShaderNodeMixShader');mx.inputs[0].default_value=p['clear'];L(df.outputs[0],mx.inputs[1]);L(tr.outputs[0],mx.inputs[2]);L(mx.outputs[0],N(t,'ShaderNodeOutputMaterial').inputs[0])
    bo=bpy.data.objects.new('b',me);me.materials.append(m);bo.visible_camera=False;col.objects.link(bo)
cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);col.objects.link(co);sc.camera=co
co.location=(0,-DIST,H);co.rotation_euler=(math.pi/2,0,0)
w,h=x1-x0,z1-z0;cam.sensor_fit='HORIZONTAL';cam.sensor_width=36;cam.lens=36*DIST/w
cam.shift_x=((x0+x1)/2)/w;cam.shift_y=((z0+z1)/2-H)/w
cam.dof.use_dof=True;cam.dof.focus_distance=DIST-.15;cam.dof.aperture_fstop=cam.lens/1000/(2*float(__import__('os').environ.get('AP','.055')))
r=sc.render;r.engine='CYCLES';r.resolution_x=round(w*ppu);r.resolution_y=round(h*ppu);r.resolution_percentage=100
cy=sc.cycles;cy.device='CPU';cy.samples=int(spp);cy.use_adaptive_sampling=True;cy.adaptive_threshold=.02;cy.use_denoising=True;cy.denoiser='OPENIMAGEDENOISE';cy.max_bounces=6;cy.transparent_max_bounces=8;cy.seed=3
sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=float(__import__('os').environ.get('EV','0'))
r.image_settings.file_format='PNG';r.image_settings.color_depth='8';r.filepath=__import__('os').path.abspath(out)
bpy.ops.render.render(write_still=True)
