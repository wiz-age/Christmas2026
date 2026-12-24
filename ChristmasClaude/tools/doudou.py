"""把 12/10 的豆豆（little_night_gardener.blend）摆回零位并导出 GLB。

用法：Blender -b <blend> --python tools/doudou.py -- <输出.glb>
"""
import sys
import bpy

out = sys.argv[sys.argv.index("--") + 1]
objects = bpy.data.objects
# 只留角色本体；花房、水壶、花盆都不带走。眼睛只带“好奇”那套，开心眼是曲线对象，在网页端重建。
names = [o.name for o in objects if o.name.startswith(("Pip_", "Eye_Curious"))]
for name in names:
    o = objects[name]
    o.hide_render = o.hide_viewport = False
    o.hide_set(False)
for name in ("Pip_Root", "Pip_Torso_Pivot", "Pip_Head_Pivot", "Pip_Antenna_Pivot",
             "Pip_Arm_Pivot_L", "Pip_Arm_Pivot_R"):
    o = objects[name]
    o.animation_data_clear()
    o.rotation_mode = "XYZ"
    o.rotation_euler = (0, 0, 0)
    if name == "Pip_Root":
        o.location = (0, 0, 0)
for name in names:
    for m in objects[name].modifiers:
        if m.type == "SUBSURF":
            m.levels = m.render_levels = 2

bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.update()
for name in names:
    o = objects[name]
    o.select_set(True)
    print("KEEP", name, [round(v, 3) for v in o.matrix_world.translation], [round(v, 3) for v in o.dimensions])
bpy.ops.export_scene.gltf(
    filepath=out, export_format="GLB", use_selection=True, export_apply=True,
    export_animations=False, export_yup=True, export_texcoords=False)
