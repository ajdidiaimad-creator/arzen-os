import bpy, math, sys, os
from mathutils import Vector

W, H, SAMPLES, OUT = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
D = '/tmp/riad/'
BOTTLES = sys.argv[5].split(',') if len(sys.argv) > 5 else []

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = True
sc.cycles.max_bounces = 6
sc.cycles.caustics_reflective = False
sc.cycles.caustics_refractive = False
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.render.film_transparent = False
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
sc.view_settings.exposure = 0.15

world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
bg = world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.012, 0.016, 0.03, 1); bg.inputs[1].default_value = 1.0

def mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    return m, m.node_tree.nodes, m.node_tree.links

def img_node(nodes, path, non_color=False):
    n = nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(path)
    if non_color: n.image.colorspace_settings.name = 'Non-Color'
    return n

def box(name, loc, size, m=None):
    bpy.ops.mesh.primitive_cube_add(location=loc); o = bpy.context.object; o.name = name
    o.scale = (size[0] / 2, size[1] / 2, size[2] / 2); bpy.ops.object.transform_apply(scale=True)
    if m: o.data.materials.append(m)
    return o

def uv_cube(o, scale=1.0):
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.cube_project(cube_size=scale); bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False)

# ---------- materials ----------
# wet stone floor
floor_m, n, l = mat('floor')
p = n['Principled BSDF']
tc = n.new('ShaderNodeTexCoord'); br = n.new('ShaderNodeTexBrick')
br.inputs['Scale'].default_value = 1.5; br.inputs['Mortar Size'].default_value = 0.02; br.offset = 0.5
br.inputs['Color1'].default_value = (0.03, 0.024, 0.02, 1); br.inputs['Color2'].default_value = (0.1, 0.08, 0.062, 1)
br.inputs['Mortar'].default_value = (0.015, 0.012, 0.01, 1)
l.new(tc.outputs['Object'], br.inputs['Vector'])
nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 6; nz.inputs['Detail'].default_value = 8
l.new(tc.outputs['Object'], nz.inputs['Vector'])
mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs['Factor'].default_value = 0.25
l.new(br.outputs['Color'], mix.inputs[6]); l.new(nz.outputs['Color'], mix.inputs[7])
l.new(mix.outputs[2], p.inputs['Base Color'])
rr = n.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = 0.04; rr.inputs['To Max'].default_value = 0.3
l.new(nz.outputs['Fac'], rr.inputs['Value']); l.new(rr.outputs['Result'], p.inputs['Roughness'])
bump = n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.35
nz2 = n.new('ShaderNodeTexNoise'); nz2.inputs['Scale'].default_value = 40; l.new(tc.outputs['Object'], nz2.inputs['Vector'])
add = n.new('ShaderNodeMath'); add.operation = 'ADD'
l.new(br.outputs['Fac'], add.inputs[0]); l.new(nz2.outputs['Fac'], add.inputs[1])
l.new(add.outputs[0], bump.inputs['Height']); l.new(bump.outputs['Normal'], p.inputs['Normal'])

# plaster wall with zellige dado below 1.3 m
wall_m, n, l = mat('wall')
p = n['Principled BSDF']
tc = n.new('ShaderNodeTexCoord'); geo = n.new('ShaderNodeNewGeometry')
z = img_node(n, D + 'zellige.png'); zh = img_node(n, D + 'zellige_h.png', True)
mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (0.75, 0.75, 0.75)
l.new(tc.outputs['UV'], mp.inputs['Vector']); l.new(mp.outputs['Vector'], z.inputs['Vector']); l.new(mp.outputs['Vector'], zh.inputs['Vector'])
nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3; nz.inputs['Detail'].default_value = 6
plaster = n.new('ShaderNodeMix'); plaster.data_type = 'RGBA'; plaster.inputs['Factor'].default_value = 0.3
plaster.inputs[6].default_value = (0.5, 0.34, 0.2, 1); l.new(nz.outputs['Color'], plaster.inputs[7])
sep = n.new('ShaderNodeSeparateXYZ'); l.new(geo.outputs['Position'], sep.inputs[0])
lt = n.new('ShaderNodeMath'); lt.operation = 'LESS_THAN'; lt.inputs[1].default_value = 1.9; l.new(sep.outputs['Z'], lt.inputs[0])
cm = n.new('ShaderNodeMix'); cm.data_type = 'RGBA'; l.new(lt.outputs[0], cm.inputs['Factor'])
l.new(plaster.outputs[2], cm.inputs[6]); l.new(z.outputs['Color'], cm.inputs[7]); l.new(cm.outputs[2], p.inputs['Base Color'])
rm = n.new('ShaderNodeMix'); rm.data_type = 'FLOAT'; l.new(lt.outputs[0], rm.inputs['Factor'])
rm.inputs[2].default_value = 0.85; rm.inputs[3].default_value = 0.12; l.new(rm.outputs[0], p.inputs['Roughness'])
bump = n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.5; l.new(zh.outputs['Color'], bump.inputs['Height']); l.new(bump.outputs['Normal'], p.inputs['Normal'])

# carved cedar wood
wood_m, n, l = mat('wood')
p = n['Principled BSDF']; p.inputs['Base Color'].default_value = (0.11, 0.05, 0.022, 1); p.inputs['Roughness'].default_value = 0.45
tc = n.new('ShaderNodeTexCoord'); wh = img_node(n, D + 'wood_h.png', True)
mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (2.2, 2.2, 2.2)
l.new(tc.outputs['UV'], mp.inputs['Vector']); l.new(mp.outputs['Vector'], wh.inputs['Vector'])
bump = n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 1.0; bump.inputs['Distance'].default_value = 0.02
l.new(wh.outputs['Color'], bump.inputs['Height']); l.new(bump.outputs['Normal'], p.inputs['Normal'])

# pierced brass for lanterns
brass_m, n, l = mat('brass')
p = n['Principled BSDF']; p.inputs['Base Color'].default_value = (0.75, 0.5, 0.22, 1); p.inputs['Metallic'].default_value = 1; p.inputs['Roughness'].default_value = 0.32
msk = img_node(n, D + 'lantern_mask.png', True)
tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.3, 1.3, 1.3)
l.new(tc.outputs['UV'], mp.inputs['Vector']); l.new(mp.outputs['Vector'], msk.inputs['Vector'])
tr = n.new('ShaderNodeBsdfTransparent'); mx = n.new('ShaderNodeMixShader')
out = n['Material Output']
l.new(msk.outputs['Color'], mx.inputs[0]); l.new(tr.outputs[0], mx.inputs[1]); l.new(p.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], out.inputs['Surface'])
brass_solid, n, l = mat('brass_solid')
p = n['Principled BSDF']; p.inputs['Base Color'].default_value = (0.7, 0.46, 0.2, 1); p.inputs['Metallic'].default_value = 1; p.inputs['Roughness'].default_value = 0.3

def emit(name, color, strength):
    m, n, l = mat(name); n.remove(n['Principled BSDF']); e = n.new('ShaderNodeEmission')
    e.inputs[0].default_value = color; e.inputs[1].default_value = strength; l.new(e.outputs[0], n['Material Output'].inputs['Surface'])
    return m
glow = emit('glow', (1.0, 0.62, 0.28, 1), 40)

# ---------- geometry ----------
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 10, 0)); fl = bpy.context.object; fl.data.materials.append(floor_m)

# back wall with three horseshoe arches
wall = box('wall', (0, 9, 3.5), (18, 0.6, 7), wall_m)
for i, xx in enumerate((-3.4, 0, 3.4)):
    c1 = box(f'c{i}', (xx, 9, 1.35), (2.1, 2, 2.7))
    bpy.ops.mesh.primitive_cylinder_add(radius=1.22, depth=2, location=(xx, 9, 2.75), rotation=(math.pi / 2, 0, 0), vertices=96)
    c2 = bpy.context.object
    for c in (c1, c2):
        mod = wall.modifiers.new('b', 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.object = c; mod.solver = 'EXACT'
        bpy.context.view_layer.objects.active = wall; bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(c, do_unlink=True)
uv_cube(wall, 1.0)
# inner courtyard behind the arches, warm wall and lantern glows
inner = box('inner', (0, 13, 3.5), (20, 0.4, 7), wall_m); uv_cube(inner, 1.0)
for xx in (-3.4, 0, 3.4):
    bpy.ops.object.light_add(type='AREA', location=(xx, 12.6, 3.5)); L = bpy.context.object; L.data.energy = 220; L.data.size = 3; L.data.color = (1, 0.6, 0.3)
    L.rotation_euler = (math.radians(-60), 0, 0)
# right side wall with a carved door
rw = box('rwall', (5.6, 3, 3.5), (0.5, 14, 7), wall_m); uv_cube(rw, 1.0)
door = box('door', (5.3, 1.8, 1.7), (0.12, 2.4, 3.4), wood_m); uv_cube(door, 1.0)
frame = box('frame', (5.32, 1.8, 1.7), (0.1, 2.8, 3.8), wood_m)
frame.modifiers.new('s', 'SOLIDIFY')
# left zellige column
col = box('col', (-5.0, 3.5, 3.5), (0.9, 0.9, 7), wall_m); uv_cube(col, 1.0)

def lantern(loc, s=1.0, power=60):
    x, y, zz = loc
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.3 * s, depth=0.75 * s, location=(x, y, zz + 0.5 * s)); b = bpy.context.object; b.data.materials.append(brass_m)
    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.33 * s, radius2=0.06 * s, depth=0.42 * s, location=(x, y, zz + 1.08 * s)); t = bpy.context.object; t.data.materials.append(brass_m)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.34 * s, depth=0.1 * s, location=(x, y, zz + 0.08 * s)); f = bpy.context.object; f.data.materials.append(brass_solid)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.05 * s, location=(x, y, zz + 1.34 * s)); k = bpy.context.object; k.data.materials.append(brass_solid)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.07 * s, location=(x, y, zz + 0.5 * s)); g = bpy.context.object; g.data.materials.append(glow)
    bpy.ops.object.light_add(type='POINT', location=(x, y, zz + 0.5 * s)); L = bpy.context.object; L.data.energy = power; L.data.color = (1, 0.62, 0.3); L.data.shadow_soft_size = 0.02

lantern((-2.55, -1.2, 0), 1.25, 90)
lantern((3.3, 0.6, 0), 1.0, 70)
for xx in (-3.4, 0, 3.4):
    lantern((xx, 10.6, 2.35), 0.42, 45)
    lantern((xx + 0.55, 8.0, 0), 0.5, 55)

# our bottles: cut-out photos on planes standing on the stone
for i, path in enumerate(BOTTLES):
    im = bpy.data.images.load(path); ar = im.size[0] / im.size[1]
    h = (0.84, 1.0, 0.84)[i % 3]
    m, n, l = mat(f'b{i}'); p = n['Principled BSDF']; t = n.new('ShaderNodeTexImage'); t.image = im
    l.new(t.outputs['Color'], p.inputs['Base Color']); l.new(t.outputs['Alpha'], p.inputs['Alpha']); p.inputs['Roughness'].default_value = 0.35
    p.inputs['Specular IOR Level'].default_value = 0.5; p.inputs['Coat Weight'].default_value = 0.3; p.inputs['Coat Roughness'].default_value = 0.06
    bpy.ops.mesh.primitive_plane_add(size=1, location=(-1.15 + i * 0.6, -2.7 + (i % 2) * 0.12, h / 2), rotation=(math.pi / 2, 0, 0))
    o = bpy.context.object; o.scale = (h * ar, h, 1); o.data.materials.append(m)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.subdivide(number_cuts=24); bpy.ops.object.mode_set(mode='OBJECT')
    half = max(abs(v.co.x) for v in o.data.vertices) or 1
    for v in o.data.vertices: v.co.z = -((v.co.x / half) ** 2) * half * 0.55   # round like a bottle, centre towards the camera
    bpy.ops.object.shade_smooth()

# warm key light on the bottles (as if from a lantern beside the camera) and wall sconces that graze the zellige
bpy.ops.object.light_add(type='AREA', location=(-2.4, -4.6, 1.5)); K = bpy.context.object; K.data.energy = 55; K.data.size = 1.2; K.data.color = (1, 0.7, 0.42)
K.rotation_euler = (Vector((-0.7, -2.5, 0.5)) - K.location).to_track_quat('-Z', 'Y').to_euler()
bpy.ops.object.light_add(type='AREA', location=(1.8, -4.4, 2.2)); K2 = bpy.context.object; K2.data.energy = 18; K2.data.size = 2.0; K2.data.color = (1, 0.78, 0.55)
K2.rotation_euler = (Vector((-0.7, -2.5, 0.5)) - K2.location).to_track_quat('-Z', 'Y').to_euler()
for xx in (-5.1, -1.7, 1.7, 5.1):
    lantern((xx, 8.35, 2.6), 0.5, 90)
bpy.ops.object.light_add(type='AREA', location=(0, 5.0, 3.2)); Z = bpy.context.object; Z.data.energy = 45; Z.data.shape = 'RECTANGLE'; Z.data.size = 12; Z.data.size_y = 0.5; Z.data.color = (1, 0.72, 0.48)
Z.rotation_euler = (Vector((0, 8.7, 0.9)) - Z.location).to_track_quat('-Z', 'Y').to_euler()
# camera, low and close, shallow focus on the bottles
bpy.ops.object.camera_add(location=(0.35, -6.2, 0.62)); cam = bpy.context.object; sc.camera = cam
cam.data.lens = 30
d = Vector((0.0, 6.0, 1.35)) - cam.location; cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
cam.data.dof.use_dof = True; cam.data.dof.focus_distance = 3.7; cam.data.dof.aperture_fstop = 2.4

sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print('rendered', OUT)
