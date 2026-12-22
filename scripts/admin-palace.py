import bpy, sys, math, json
sys.path.insert(0, '/tmp/obj')
import objs as O
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
W, H, S = int(sys.argv[-3]), int(sys.argv[-2]), int(sys.argv[-1])
sc = O.reset(); sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.film_transparent = False
w = sc.world.node_tree.nodes['Background']; w.inputs[0].default_value = (0.95, 0.88, 0.78, 1); w.inputs[1].default_value = 0.28
plaster = O.mat('plaster', (0.86, 0.78, 0.66), 0, 0.75)
nt = plaster.node_tree; n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 40; bm = nt.nodes.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.05
nt.links.new(n.outputs['Fac'], bm.inputs['Height']); nt.links.new(bm.outputs['Normal'], nt.nodes['Principled BSDF'].inputs['Normal'])
niche = O.mat('niche', (0.74, 0.64, 0.52), 0, 0.8)
gold = O.gold()
# arches: (x, width radius, label)
A = [(-5.0, 0.95, 'orders'), (-2.6, 0.95, 'shipping'), (0.0, 1.35, 'sales'), (2.6, 0.95, 'support'), (5.0, 0.95, 'stock')]
bpy.ops.mesh.primitive_cube_add(location=(0, 0, 2.6)); wall = bpy.context.object; wall.scale = (8, 0.35, 2.6); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
O.put(wall, plaster)
for x, r, _ in A:
    hs = 1.35 if r < 1 else 1.55          # springing height of the arch
    bpy.ops.mesh.primitive_cube_add(location=(x, 0, hs / 2 + 0.25)); c1 = bpy.context.object; c1.scale = (r * 0.86, 1, hs / 2 + 0.25)
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=r, depth=2, location=(x, 0, hs + 0.25), rotation=(math.radians(90), 0, 0)); c2 = bpy.context.object
    for c in (c1, c2):
        md = wall.modifiers.new('cut', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = c; c.hide_render = True; c.hide_viewport = True
    # gold trim around the arch: a thin torus segment
    bpy.ops.mesh.primitive_torus_add(major_radius=r + 0.06, minor_radius=0.035, location=(x, -0.37, hs + 0.25), rotation=(math.radians(90), 0, 0)); t = bpy.context.object; O.put(t, gold); O.smooth(t)
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.035, depth=hs + 0.25, location=(x + sx * (r + 0.06), -0.37, (hs + 0.25) / 2)); O.put(bpy.context.object, gold)
    # cut the lower half of the torus (below the springing line) by hiding it under the jambs: scale torus flat at bottom is complex, accept full ring hidden by floor? keep only top half
    bpy.ops.object.select_all(action='DESELECT'); t.select_set(True); bpy.context.view_layer.objects.active = t
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
    for v in t.data.vertices: v.select = (t.matrix_world @ v.co).z < hs + 0.25
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.delete(type='VERT'); bpy.ops.object.mode_set(mode='OBJECT')
# niche back wall and floor
bpy.ops.mesh.primitive_cube_add(location=(0, 1.3, 2.6)); b = bpy.context.object; b.scale = (8, 0.1, 2.6); O.put(b, niche)
bpy.ops.mesh.primitive_cube_add(location=(0, -1.5, -0.05)); f = bpy.context.object; f.scale = (9, 3, 0.05); O.put(f, O.marble())
# zellige band along the bottom of the wall
z = O.mat('zel', (0.03, 0.12, 0.1), 0, 0.12, coat=1)
bpy.ops.mesh.primitive_cube_add(location=(0, -0.36, 0.12)); zb = bpy.context.object; zb.scale = (8, 0.02, 0.12); O.put(zb, z)
spots = {}
def place(fn, x, scale=0.62):  # objects scaled down into the niche
    before = set(bpy.data.objects)
    fn()
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        o.location = Vector((o.location.x * scale + x, o.location.y * scale + 0.55, o.location.z * scale + 0.3)); o.scale = (o.scale[0] * scale, o.scale[1] * scale, o.scale[2] * scale)
for x, r, key in A:
    fn = {'orders': O.o_parcel, 'shipping': O.o_van, 'sales': O.o_bottle, 'support': O.o_bell, 'stock': O.o_lowstock}[key]
    place(fn, x, 0.95 if key == 'sales' else 0.72)
# lights: warm sun through the arches from the left, soft front fill, lantern glow in each niche
bpy.ops.object.light_add(type='SUN', location=(0, 0, 10)); sun = bpy.context.object; sun.data.energy = 4.5; sun.data.color = (1, 0.88, 0.7); sun.rotation_euler = (math.radians(52), 0, math.radians(-38)); sun.data.angle = math.radians(2)
bpy.ops.object.light_add(type='AREA', location=(0, -8, 3)); fl = bpy.context.object; fl.data.energy = 900; fl.data.size = 10; fl.rotation_euler = (math.radians(80), 0, 0)
for x, r, _ in A:
    bpy.ops.object.light_add(type='POINT', location=(x, 0.6, 2.2 if r < 1 else 2.6)); l = bpy.context.object; l.data.energy = 60; l.data.color = (1, 0.8, 0.5); l.data.shadow_soft_size = 0.4
bpy.ops.object.camera_add(location=(0, -15.2, 1.75)); cam = bpy.context.object; cam.data.lens = 38; cam.rotation_euler = (math.radians(90), 0, 0); sc.camera = cam
sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = 0.0
bpy.context.view_layer.update()
for x, r, key in A:
    hs = 1.35 if r < 1 else 1.55
    top = world_to_camera_view(sc, cam, Vector((x, -0.37, hs + 0.25 + r + 0.1)))
    base = world_to_camera_view(sc, cam, Vector((x, -0.37, 0.2)))
    left = world_to_camera_view(sc, cam, Vector((x - r, -0.37, 1)))
    right = world_to_camera_view(sc, cam, Vector((x + r, -0.37, 1)))
    spots[key] = dict(x=round((left.x + right.x) / 2, 4), top=round(1 - top.y, 4), bottom=round(1 - base.y, 4), w=round(right.x - left.x, 4))
json.dump(spots, open('/tmp/obj/palace.json', 'w'), indent=1)
sc.cycles.samples = S; sc.render.filepath = '/tmp/obj/palace.png'; bpy.ops.render.render(write_still=True); print('rendered palace', flush=True)
