import bpy, sys, math
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
names = argv[0].split(',') if argv else ['parcel']
SIZE = int(argv[1]) if len(argv) > 1 else 360
SAMPLES = int(argv[2]) if len(argv) > 2 else 64

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
    sc.render.resolution_x = sc.render.resolution_y = SIZE; sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.55, 0.5, 0.45, 1); bg.inputs[1].default_value = 0.35
    return sc

def mat(name, base, metal=0.0, rough=0.3, trans=0.0, ior=1.45, emit=None, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    b.inputs['Transmission Weight'].default_value = trans; b.inputs['IOR'].default_value = ior
    b.inputs['Coat Weight'].default_value = coat
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 2.0
    return m

def gold(): return mat('gold', (0.93, 0.68, 0.32), 1.0, 0.18)
def gold_brushed(): return mat('goldb', (0.9, 0.66, 0.34), 1.0, 0.32)
def onyx(): return mat('onyx', (0.006, 0.0055, 0.005), 0.0, 0.22, coat=0.6)
def ivory(): return mat('ivory', (0.86, 0.8, 0.7), 0.0, 0.45)
def glass(): return mat('glass', (0.95, 0.95, 0.95), 0.0, 0.02, trans=1.0, ior=1.5)
def liquid(): return mat('liq', (0.98, 0.5, 0.1), 0.0, 0.05, trans=1.0, ior=1.36)
def marble():
    m = mat('marble', (0.7, 0.66, 0.6), 0.0, 0.25, coat=0.4)
    nt = m.node_tree; n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 3.0; n.inputs['Detail'].default_value = 8
    r = nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = 0.45; r.color_ramp.elements[0].color = (0.62, 0.58, 0.52, 1)
    r.color_ramp.elements[1].position = 0.62; r.color_ramp.elements[1].color = (0.36, 0.31, 0.26, 1)
    nt.links.new(n.outputs['Fac'], r.inputs['Fac']); nt.links.new(r.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    return m

def put(o, m):
    o.data.materials.clear(); o.data.materials.append(m); return o
def bevel(o, w=0.03, seg=4):
    md = o.modifiers.new('b', 'BEVEL'); md.width = w; md.segments = seg; md.limit_method = 'ANGLE'; return o
def smooth(o):
    for p in o.data.polygons: p.use_smooth = True
    return o
def cube(loc, scale, m, bv=0.03):
    bpy.ops.mesh.primitive_cube_add(location=loc); o = bpy.context.object; o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); bevel(o, bv); smooth(o); return put(o, m)
def cyl(loc, r, d, m, verts=64, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc, rotation=rot); o = bpy.context.object; bevel(o, min(r, d) * 0.12); smooth(o); return put(o, m)
def sph(loc, r, m, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=r, location=loc); o = bpy.context.object; o.scale = scale; smooth(o); return put(o, m)

def pedestal():
    cyl((0, 0, -0.08), 1.05, 0.16, marble(), 96)

def light_rig(sc, target=(0, 0, 0.7)):
    def area(loc, energy, size, color=(1, 0.96, 0.9)):
        bpy.ops.object.light_add(type='AREA', location=loc); l = bpy.context.object; l.data.energy = energy; l.data.size = size; l.data.color = color
        d = Vector(target) - Vector(loc); l.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    area((-3, -3, 4), 650, 3)            # key
    area((3.5, -1.5, 2), 350, 2, (1, 0.9, 0.78))  # warm fill
    area((0.5, 3.5, 3.5), 700, 2.5)      # rim
    area((0, -4, 0.3), 60, 4)           # low front fill
def camera(sc, dist=4.5, h=2.0, look=(0, 0, 0.75), lens=50):
    bpy.ops.object.camera_add(location=(dist * math.sin(math.radians(-28)), -dist * math.cos(math.radians(28)), h)); c = bpy.context.object
    c.data.lens = lens; d = Vector(look) - c.location; c.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); sc.camera = c

# ---------------- objects ----------------
def o_parcel():
    pedestal(); iv = ivory(); g = gold()
    cube((0, 0, 0.62), (0.62, 0.62, 0.62), iv, 0.05)
    cube((0, 0, 0.62), (0.635, 0.14, 0.635), g, 0.02); cube((0, 0, 0.62), (0.14, 0.635, 0.635), g, 0.02)
    for a in (35, -35):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.22, minor_radius=0.06, location=(0.18 * (1 if a > 0 else -1), 0, 1.34), rotation=(math.radians(90), math.radians(a), 0))
        o = bpy.context.object; o.scale = (1, 0.55, 1); smooth(o); put(o, g)
    sph((0, 0, 1.3), 0.09, g)
def o_van():
    pedestal(); ox = onyx(); g = gold(); gl = mat('win', (0.05, 0.05, 0.06), 0, 0.05, coat=1)
    cube((0.2, 0, 0.72), (0.62, 0.5, 0.5), ox, 0.12)           # cargo
    cube((-0.68, 0, 0.58), (0.3, 0.48, 0.36), ox, 0.12)        # cab
    cube((-0.82, 0, 0.78), (0.12, 0.42, 0.14), gl, 0.05)       # windscreen
    cube((0.2, -0.505, 0.72), (0.5, 0.01, 0.08), g, 0.005)     # gold stripe
    for x in (-0.6, 0.48):
        for y in (-0.5, 0.5):
            cyl((x, y, 0.22), 0.2, 0.14, ox, 48, (math.radians(90), 0, 0)); cyl((x, y * 1.06, 0.22), 0.11, 0.04, g, 48, (math.radians(90), 0, 0))
def o_bell():
    pedestal(); g = gold()
    cyl((0, 0, 0.1), 0.85, 0.16, onyx(), 96)
    sph((0, 0, 0.18), 0.68, g, (1, 1, 0.82))
    bpy.ops.object.mode_set(mode='OBJECT'); o = bpy.context.object
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
    for v in o.data.vertices: v.select = v.co.z < 0
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.delete(type='VERT'); bpy.ops.object.mode_set(mode='OBJECT')
    sol = o.modifiers.new('s', 'SOLIDIFY'); sol.thickness = 0.03
    cyl((0, 0, 0.82), 0.05, 0.18, g, 32); sph((0, 0, 0.94), 0.1, g)
def bottle(liq_level=0.85, cap='gold', with_ped=True):
    if with_ped: pedestal()
    gl = glass(); g = gold() if cap == 'gold' else onyx()
    body = cube((0, 0, 0.78), (0.5, 0.32, 0.7), gl, 0.12)
    sol = body.modifiers.new('s', 'SOLIDIFY'); sol.thickness = 0.04
    h = 1.32 * liq_level
    if h > 0.02: cube((0, 0, 0.12 + h / 2), (0.44, 0.26, h / 2), liquid(), 0.08)
    cyl((0, 0, 1.56), 0.15, 0.16, gl, 48); cyl((0, 0, 1.66), 0.2, 0.06, gold(), 64)
    sph((0, 0, 1.92), 0.3, g)
    cube((0, -0.33, 0.78), (0.26, 0.005, 0.14), gold_brushed(), 0.004)
def o_bottle(): bottle(0.85)
def o_lowstock(): bottle(0.12, 'onyx')
def o_flask():
    pedestal(); gl = glass()
    bpy.ops.mesh.primitive_cone_add(vertices=96, radius1=0.7, radius2=0.16, depth=1.1, location=(0, 0, 0.6)); o = bpy.context.object; smooth(o); put(o, gl)
    o.modifiers.new('s', 'SOLIDIFY').thickness = 0.035
    bpy.ops.mesh.primitive_cone_add(vertices=96, radius1=0.64, radius2=0.38, depth=0.5, location=(0, 0, 0.3)); o = bpy.context.object; smooth(o); put(o, liquid())
    cyl((0, 0, 1.35), 0.16, 0.45, gl, 48); cyl((0, 0, 1.6), 0.2, 0.08, gold(), 48)
    for (x, z, r) in ((0.1, 0.75, 0.05), (-0.05, 0.95, 0.035), (0.04, 1.15, 0.025)): sph((x, -0.0, z), r, glass())
def o_bolt():
    pedestal()
    pts = [(0.15, 1.75), (-0.45, 0.75), (-0.05, 0.75), (-0.25, 0.0), (0.45, 1.05), (0.05, 1.05), (0.25, 1.75)]
    me = bpy.data.meshes.new('bolt'); me.from_pydata([(x, 0, z) for x, z in pts], [], [list(range(len(pts)))]); o = bpy.data.objects.new('bolt', me); bpy.context.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.extrude_region_move(TRANSFORM_OT_translate={'value': (0, 0.28, 0)}); bpy.ops.object.mode_set(mode='OBJECT')
    o.location = (0, -0.14, 0.05); bevel(o, 0.04, 5); put(o, gold())
def o_megaphone():
    pedestal(); g = gold()
    bpy.ops.mesh.primitive_cone_add(vertices=96, radius1=0.55, radius2=0.18, depth=1.1, location=(0.1, 0, 0.8), rotation=(0, math.radians(-75), 0)); o = bpy.context.object; smooth(o); put(o, g)
    o.modifiers.new('s', 'SOLIDIFY').thickness = 0.04
    cyl((-0.55, 0, 0.66), 0.2, 0.35, onyx(), 48, (0, math.radians(-75), 0))
    cube((-0.45, 0, 0.35), (0.07, 0.07, 0.22), onyx(), 0.03)
def o_chart():
    pedestal(); g = gold()
    for i, h in enumerate((0.45, 0.75, 0.6, 1.15)):
        cube((-0.6 + i * 0.4, 0, h / 2), (0.14, 0.14, h / 2), g, 0.03)
    sph((0.6, 0, 1.3), 0.08, g)
def o_register():
    pedestal(); ox = onyx(); g = gold()
    cube((0, 0.1, 0.32), (0.7, 0.5, 0.3), ox, 0.08)
    cube((0, -0.12, 0.66), (0.55, 0.28, 0.06), ox, 0.04)
    for i in range(3):
        for j in range(3): cube((-0.3 + i * 0.3, -0.18 + j * 0.13, 0.75), (0.1, 0.045, 0.025), g, 0.015)
    cube((0, 0.42, 0.95), (0.42, 0.05, 0.3), ox, 0.04); cube((0, 0.37, 0.98), (0.34, 0.01, 0.2), mat('scr', (0.1, 0.08, 0.05), 0, 0.1, emit=(0.95, 0.75, 0.4)), 0.01)
def o_coins():
    pedestal(); g = gold()
    for i in range(7): cyl((0.02 * math.sin(i * 1.7), 0.02 * math.cos(i * 2.1), 0.07 + i * 0.13), 0.42, 0.12, g, 96)
    for i in range(4): cyl((0.62, 0.15, 0.07 + i * 0.13), 0.3, 0.12, g, 96)

OBJ = dict(parcel=o_parcel, van=o_van, bell=o_bell, bottle=o_bottle, lowstock=o_lowstock, flask=o_flask, bolt=o_bolt, megaphone=o_megaphone, chart=o_chart, register=o_register, coins=o_coins)
for n in names:
    sc = reset()
    if n.startswith('flacon'):
        sc.render.resolution_x, sc.render.resolution_y = 640, 860
        bottle(1.0 if n == 'flacon_full' else 0.0, 'gold', with_ped=False); light_rig(sc, (0, 0, 1.0))
        bpy.ops.object.camera_add(location=(0, -6.2, 1.05)); c = bpy.context.object; c.data.lens = 70; c.rotation_euler = (math.radians(90), 0, 0); sc.camera = c
    else:
        OBJ[n](); light_rig(sc); camera(sc, look=(0, 0, 0.95))
    sc.render.filepath = f'/tmp/obj/out/{n}.png'; bpy.ops.render.render(write_still=True); print('rendered', n, flush=True)
