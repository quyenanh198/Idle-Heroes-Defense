"""
Blender headless 2.5D skeletal animation pipeline for Cổng Cổ Tích.

For each character texture in art/<id>.webp, this script:
  1. Builds a 20x20 subdivided 2.5D mesh with subtle convex volume and exact UVs.
  2. Builds a 5-bone Blender Armature (root, torso, head, left, right) with smooth
     Gaussian vertex weights.
  3. Keyframes an 8-frame animation (frames 0..3 cyclic idle/walk, frames 4..7
     attack/lunge/trick action) tailored to the character's archetype.
  4. Renders 8 transparent RGBA PNG frames with Cycles CPU (Standard color management
     + Emission/Transparent BSDF to preserve original hand-painted colors).

Usage:
  blender --background --python tools/blender-animate.py -- [--only id1,id2] [--save-blend]
"""

import json
import math
import os
import sys
import bpy
from mathutils import Euler, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ART_DIR = os.path.join(ROOT, 'art')
TMP_DIR = os.environ.get('ANIM_TMP') or os.path.join(ROOT, '.tmp-anim')

PAD_TOP = 0.2
PAD_BOTTOM = 0.12
PAD_X = 0.3
CAM_H = 1.0 + PAD_TOP + PAD_BOTTOM
CAM_Z = (1.0 + PAD_TOP - PAD_BOTTOM) * 0.5

# 16 heroes, 15 foes, 11 bosses (aliases bicon->bi, keocon->keo): (archetype, frame height, fps).
H, BOSS_H = 256, 400
CHARACTERS = {
    # Heroes
    'noi': ('hero_melee', H, 6),
    'la': ('hero_ranged', H, 7),
    'bot': ('hero_melee', H, 6),
    'coc': ('hero_ranged', H, 7),
    'sen': ('hero_ranged', H, 6),
    'hac': ('hero_ranged', H, 6),
    'kiem': ('hero_melee', H, 7),
    'no': ('hero_ranged', H, 7),
    'thuy': ('hero_ranged', H, 6),
    'sao': ('hero_ranged', H, 7),
    'meo': ('hero_ranged', H, 6),
    'ren': ('hero_melee', H, 6),
    'thuoc': ('hero_ranged', H, 7),
    'trong': ('hero_melee', H, 7),
    'khi': ('hero_melee', H, 8),
    'rong': ('hero_melee', H, 6),
    # Foes
    'nam': ('foe_walk', H, 8),
    'nhen': ('foe_crawl', H, 10),
    'bi': ('foe_walk', H, 8),
    'qua': ('foe_fly', H, 10),
    'oc': ('foe_crawl', H, 6),
    'cua': ('foe_walk', H, 8),
    'soi': ('foe_walk', H, 9),
    'da': ('foe_walk', H, 6),
    'heo': ('foe_walk', H, 10),
    'bang': ('foe_crawl', H, 6),
    'suong': ('foe_ghost', H, 7),
    'keo': ('foe_walk', H, 8),
    'banhquy': ('foe_walk', H, 7),
    'tinhsao': ('foe_fly', H, 9),
    'co': ('foe_fly', H, 10),
    # Bosses
    'vuanam': ('boss', BOSS_H, 7),
    'cayda': ('boss', BOSS_H, 6),
    'trau': ('boss', BOSS_H, 7),
    'rua': ('boss', BOSS_H, 6),
    'casau': ('boss', BOSS_H, 6),
    'ho': ('boss', BOSS_H, 7),
    'cao': ('boss', BOSS_H, 7),
    'rongxanh': ('boss', BOSS_H, 7),
    'thuytinh': ('boss', BOSS_H, 7),
    'keocung': ('boss', BOSS_H, 7),
    'dongho': ('boss', BOSS_H, 7),
}
# Foes painted facing the field; js/scene.js turns them round. All other foes already face the gate, so their moves are mirrored here.
FACE_RIGHT = {'bang', 'suong', 'keo', 'banhquy', 'tinhsao', 'co', 'thuytinh', 'keocung', 'dongho'}


def mirrored(pose):
    """The same move for a picture that faces left."""
    out = {}
    for name, (loc, rot, scl) in pose.items():
        side = {'left': 'right', 'right': 'left'}.get(name, name)
        out[side] = ((-loc[0], loc[1], loc[2]), (rot[0], -rot[1], -rot[2]), scl)
    return out


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    only = None
    save_blend = False
    i = 0
    while i < len(argv):
        if argv[i] == '--only' and i + 1 < len(argv):
            only = set(argv[i + 1].split(','))
            i += 2
        elif argv[i] == '--save-blend':
            save_blend = True
            i += 1
        else:
            i += 1
    return only, save_blend


def pose_for(archetype, frame):
    """
    Return per-bone transforms (loc (dx,dy,dz), rot_deg (rx,ry,rz), scale (sx,sy,sz))
    for frame 0..7. Frames 0..3 form a seamless idle/walk cycle; 4..7 form action.
    Note: Camera looks along +Y; screen-right is +X, screen-up is +Z, screen-roll is Y.
    """
    is_action = frame >= 4
    phase = (frame % 4) * (math.pi * 0.5)
    s = math.sin(phase)
    c = math.cos(phase)

    # Default neutral pose
    p = {
        'root': ((0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (1.0, 1.0, 1.0)),
        'torso': ((0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (1.0, 1.0, 1.0)),
        'head': ((0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (1.0, 1.0, 1.0)),
        'left': ((0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (1.0, 1.0, 1.0)),
        'right': ((0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (1.0, 1.0, 1.0)),
    }

    if archetype == 'hero_melee':
        if not is_action:
            p['root'] = ((0.0, 0.0, 0.015 * s), (0.0, 2.0 * s, 0.0), (1.0 - 0.02 * s, 1.0, 1.0 + 0.025 * s))
            p['torso'] = ((0.0, 0.0, 0.01 * s), (0.0, 3.0 * c, 0.0), (1.0, 1.0, 1.0))
            p['head'] = ((0.0, 0.0, 0.0), (0.0, -3.0 * s, 0.0), (1.0, 1.0, 1.0))
            p['left'] = ((0.0, 0.0, 0.0), (0.0, 7.0 * s, 0.0), (1.0, 1.0, 1.0))
            p['right'] = ((0.0, 0.0, 0.0), (0.0, -8.0 * s, 0.0), (1.0, 1.0, 1.0))
        else:
            # 4: wind-up back, 5: strike forward, 6: follow-through, 7: settle
            k = frame - 4
            lean = [-9.0, 14.0, 7.0, 1.5][k]
            dx = [-0.04, 0.08, 0.04, 0.01][k]
            dz = [-0.02, 0.03, 0.01, 0.0][k]
            arm = [-22.0, 28.0, 14.0, 3.0][k]
            sx = [0.94, 1.08, 1.03, 1.0][k]
            sz = [1.06, 0.94, 0.98, 1.0][k]
            p['root'] = ((dx, 0.0, dz), (0.0, lean * 0.45, 0.0), (sx, 1.0, sz))
            p['torso'] = ((0.0, 0.0, 0.0), (0.0, lean * 0.6, 4.0 if k == 1 else 0.0), (1.0, 1.0, 1.0))
            p['head'] = ((0.0, 0.0, 0.0), (0.0, -lean * 0.25, 0.0), (1.0, 1.0, 1.0))
            p['left'] = ((0.0, 0.0, 0.0), (0.0, -arm * 0.5, 0.0), (1.0, 1.0, 1.0))
            p['right'] = ((0.0, 0.0, 0.0), (0.0, arm, 0.0), (1.0, 1.0, 1.0))

    elif archetype == 'hero_ranged':
        if not is_action:
            p['root'] = ((0.0, 0.0, 0.018 * s), (0.0, -2.0 * s, 0.0), (1.0 - 0.02 * s, 1.0, 1.0 + 0.025 * s))
            p['torso'] = ((0.0, 0.0, 0.0), (0.0, 2.5 * c, 0.0), (1.0, 1.0, 1.0))
            p['head'] = ((0.0, 0.0, 0.0), (0.0, 3.5 * s, 0.0), (1.0, 1.0, 1.0))
            p['left'] = ((0.0, 0.0, 0.0), (0.0, -6.0 * s, 0.0), (1.0, 1.0, 1.0))
            p['right'] = ((0.0, 0.0, 0.0), (0.0, 6.0 * c, 0.0), (1.0, 1.0, 1.0))
        else:
            # 4: draw back, 5: release recoil, 6: bounce forward, 7: settle
            k = frame - 4
            lean = [-10.0, -5.0, 6.0, 1.0][k]
            dx = [-0.05, -0.03, 0.03, 0.0][k]
            arm_r = [-18.0, 22.0, 8.0, 0.0][k]
            arm_l = [14.0, -10.0, -4.0, 0.0][k]
            p['root'] = ((dx, 0.0, [0.0, 0.03, 0.01, 0.0][k]), (0.0, lean * 0.4, 0.0), ([0.95, 1.06, 1.02, 1.0][k], 1.0, [1.05, 0.95, 0.99, 1.0][k]))
            p['torso'] = ((0.0, 0.0, 0.0), (0.0, lean * 0.55, 0.0), (1.0, 1.0, 1.0))
            p['head'] = ((0.0, 0.0, 0.0), (0.0, -lean * 0.3, 0.0), (1.0, 1.0, 1.0))
            p['left'] = ((0.0, 0.0, 0.0), (0.0, arm_l, 0.0), (1.0, 1.0, 1.0))
            p['right'] = ((0.0, 0.0, 0.0), (0.0, arm_r, 0.0), (1.0, 1.0, 1.0))

    elif archetype == 'hero_float':
        if not is_action:
            p['root'] = ((0.015 * c, 0.0, 0.045 * s + 0.02), (0.0, 3.0 * c, 0.0), (1.0, 1.0, 1.0))
            p['torso'] = ((0.0, 0.0, 0.0), (0.0, -4.0 * s, 0.0), (1.0, 1.0, 1.0))
            p['head'] = ((0.0, 0.0, 0.0), (0.0, 5.0 * c, 0.0), (1.0, 1.0, 1.0))
            p['left'] = ((0.0, 0.0, 0.0), (0.0, 18.0 * s, 0.0), (1.0, 1.0, 1.0))
            p['right'] = ((0.0, 0.0, 0.0), (0.0, -18.0 * s, 0.0), (1.0, 1.0, 1.0))
        else:
            k = frame - 4
            dz = [-0.02, 0.09, 0.05, 0.02][k]
            wing = [-24.0, 30.0, 12.0, -4.0][k]
            p['root'] = (([0.0, 0.06, 0.03, 0.0][k], 0.0, dz), (0.0, [-6.0, 10.0, 5.0, 0.0][k], 0.0), ([0.94, 1.08, 1.03, 1.0][k], 1.0, [1.06, 0.94, 0.98, 1.0][k]))
            p['torso'] = ((0.0, 0.0, 0.0), (0.0, [-4.0, 8.0, 3.0, 0.0][k], 0.0), (1.0, 1.0, 1.0))
            p['head'] = ((0.0, 0.0, 0.0), (0.0, [5.0, -8.0, -3.0, 0.0][k], 0.0), (1.0, 1.0, 1.0))
            p['left'] = ((0.0, 0.0, 0.0), (0.0, wing, 0.0), (1.0, 1.0, 1.0))
            p['right'] = ((0.0, 0.0, 0.0), (0.0, -wing, 0.0), (1.0, 1.0, 1.0))

    elif archetype == 'foe_walk':
        if not is_action:
            hop = abs(s)
            p['root'] = ((0.0, 0.0, 0.045 * hop), (0.0, 6.5 * s, 0.0), (1.0 + 0.04 * (1 - hop), 1.0, 1.0 - 0.04 * (1 - hop)))
            p['torso'] = ((0.0, 0.0, 0.0), (0.0, -4.0 * s, 3.0 * c), (1.0, 1.0, 1.0))
            p['head'] = ((0.0, 0.0, 0.0), (0.0, 5.5 * c, 0.0), (1.0, 1.0, 1.0))
            p['left'] = ((0.0, 0.0, 0.0), (0.0, 14.0 * s, 0.0), (1.0, 1.0, 1.0))
            p['right'] = ((0.0, 0.0, 0.0), (0.0, -14.0 * s, 0.0), (1.0, 1.0, 1.0))
        else:
            k = frame - 4
            # Lunge in local +X (flipped in scene if needed)
            p['root'] = (([-0.04, 0.09, 0.04, 0.0][k], 0.0, [-0.01, 0.04, 0.01, 0.0][k]), (0.0, [-10.0, 16.0, 6.0, 0.0][k], 0.0), ([0.93, 1.1, 1.03, 1.0][k], 1.0, [1.07, 0.92, 0.98, 1.0][k]))
            p['torso'] = ((0.0, 0.0, 0.0), (0.0, [-6.0, 10.0, 4.0, 0.0][k], 0.0), (1.0, 1.0, 1.0))
            p['head'] = ((0.0, 0.0, 0.0), (0.0, [-5.0, 12.0, 3.0, 0.0][k], 0.0), (1.0, 1.0, 1.0))
            p['left'] = ((0.0, 0.0, 0.0), (0.0, [-14.0, 20.0, 8.0, 0.0][k], 0.0), (1.0, 1.0, 1.0))
            p['right'] = ((0.0, 0.0, 0.0), (0.0, [14.0, -20.0, -8.0, 0.0][k], 0.0), (1.0, 1.0, 1.0))

    elif archetype == 'foe_crawl':
        if not is_action:
            p['root'] = ((0.025 * s, 0.0, 0.015 * abs(c)), (0.0, 3.0 * s, 0.0), (1.0 + 0.09 * s, 1.0, 1.0 - 0.07 * s))
            p['torso'] = ((0.0, 0.0, 0.0), (0.0, -5.0 * c, 0.0), (1.0 - 0.04 * s, 1.0, 1.0 + 0.05 * s))
            p['head'] = ((0.0, 0.0, 0.0), (0.0, 6.0 * s, 0.0), (1.0, 1.0, 1.0))
            p['left'] = ((0.0, 0.0, 0.0), (0.0, 8.0 * c, 0.0), (1.0, 1.0, 1.0))
            p['right'] = ((0.0, 0.0, 0.0), (0.0, -8.0 * c, 0.0), (1.0, 1.0, 1.0))
        else:
            k = frame - 4
            p['root'] = (([-0.03, 0.08, 0.03, 0.0][k], 0.0, [0.03, -0.02, 0.01, 0.0][k]), (0.0, [-8.0, 14.0, 5.0, 0.0][k], 0.0), ([0.9, 1.14, 1.04, 1.0][k], 1.0, [1.1, 0.88, 0.97, 1.0][k]))
            p['torso'] = ((0.0, 0.0, 0.0), (0.0, [-6.0, 12.0, 4.0, 0.0][k], 0.0), (1.0, 1.0, 1.0))
            p['head'] = ((0.0, 0.0, 0.0), (0.0, [0.0, 8.0, 2.0, 0.0][k], 0.0), (1.0, 1.0, 1.0))

    elif archetype == 'foe_fly':
        if not is_action:
            p['root'] = ((0.0, 0.0, 0.055 * s), (0.0, 4.0 * c, 0.0), (1.0, 1.0, 1.0))
            p['torso'] = ((0.0, 0.0, 0.0), (0.0, -3.0 * s, 0.0), (1.0, 1.0, 1.0))
            p['head'] = ((0.0, 0.0, 0.0), (0.0, 4.0 * c, 0.0), (1.0, 1.0, 1.0))
            p['left'] = ((0.0, 0.0, 0.0), (0.0, 28.0 * s, 0.0), (1.0, 1.0, 1.0))
            p['right'] = ((0.0, 0.0, 0.0), (0.0, -28.0 * s, 0.0), (1.0, 1.0, 1.0))
        else:
            k = frame - 4
            wing = [32.0, -30.0, -10.0, 6.0][k]
            p['root'] = (([-0.03, 0.09, 0.04, 0.0][k], 0.0, [0.06, -0.04, 0.01, 0.0][k]), (0.0, [-10.0, 18.0, 7.0, 0.0][k], 0.0), (1.0, 1.0, 1.0))
            p['head'] = ((0.0, 0.0, 0.0), (0.0, [-6.0, 14.0, 4.0, 0.0][k], 0.0), (1.0, 1.0, 1.0))
            p['left'] = ((0.0, 0.0, 0.0), (0.0, wing, 0.0), (1.0, 1.0, 1.0))
            p['right'] = ((0.0, 0.0, 0.0), (0.0, -wing, 0.0), (1.0, 1.0, 1.0))

    elif archetype == 'foe_ghost':
        if not is_action:
            p['root'] = ((0.025 * s, 0.0, 0.05 * c), (0.0, 7.0 * s, 0.0), (1.0 - 0.04 * c, 1.0, 1.0 + 0.05 * c))
            p['torso'] = ((0.0, 0.0, 0.0), (0.0, -10.0 * s, 0.0), (1.0, 1.0, 1.0))
            p['head'] = ((0.0, 0.0, 0.0), (0.0, 8.0 * c, 0.0), (1.0, 1.0, 1.0))
            p['left'] = ((0.0, 0.0, 0.0), (0.0, 16.0 * c, 0.0), (1.0, 1.0, 1.0))
            p['right'] = ((0.0, 0.0, 0.0), (0.0, 16.0 * c, 0.0), (1.0, 1.0, 1.0))
        else:
            k = frame - 4
            p['root'] = (([-0.03, 0.08, 0.04, 0.0][k], 0.0, [0.02, 0.07, 0.03, 0.0][k]), (0.0, [-8.0, 14.0, 6.0, 0.0][k], 0.0), ([0.92, 1.12, 1.05, 1.0][k], 1.0, [1.08, 1.08, 1.02, 1.0][k]))
            p['torso'] = ((0.0, 0.0, 0.0), (0.0, [-8.0, 10.0, 4.0, 0.0][k], 0.0), (1.0, 1.0, 1.0))
            p['left'] = ((0.0, 0.0, 0.0), (0.0, [-20.0, 26.0, 10.0, 0.0][k], 0.0), (1.0, 1.0, 1.0))
            p['right'] = ((0.0, 0.0, 0.0), (0.0, [20.0, -26.0, -10.0, 0.0][k], 0.0), (1.0, 1.0, 1.0))

    else:  # boss
        if not is_action:
            stomp = abs(s)
            p['root'] = ((0.0, 0.0, 0.035 * stomp), (0.0, 5.0 * s, 0.0), (1.0 + 0.05 * (1 - stomp), 1.0, 1.0 - 0.045 * (1 - stomp)))
            p['torso'] = ((0.0, 0.0, 0.0), (0.0, -4.0 * s, 4.0 * c), (1.0, 1.0, 1.0))
            p['head'] = ((0.0, 0.0, 0.0), (0.0, 5.0 * c, 0.0), (1.0, 1.0, 1.0))
            p['left'] = ((0.0, 0.0, 0.0), (0.0, 16.0 * s, 0.0), (1.0, 1.0, 1.0))
            p['right'] = ((0.0, 0.0, 0.0), (0.0, -16.0 * s, 0.0), (1.0, 1.0, 1.0))
        else:
            # Boss stomp / trick pulse
            k = frame - 4
            p['root'] = ((0.0, 0.0, [0.06, -0.03, 0.02, 0.0][k]), (0.0, [-8.0, 12.0, 5.0, 0.0][k], 0.0), ([0.92, 1.13, 1.04, 1.0][k], 1.0, [1.1, 0.89, 0.97, 1.0][k]))
            p['torso'] = ((0.0, 0.0, 0.0), (0.0, [-10.0, 14.0, 5.0, 0.0][k], 0.0), (1.0, 1.0, 1.0))
            p['head'] = ((0.0, 0.0, 0.0), (0.0, [-8.0, 10.0, 3.0, 0.0][k], 0.0), (1.0, 1.0, 1.0))
            p['left'] = ((0.0, 0.0, 0.0), (0.0, [-26.0, 28.0, 10.0, 0.0][k], 0.0), (1.0, 1.0, 1.0))
            p['right'] = ((0.0, 0.0, 0.0), (0.0, [26.0, -28.0, -10.0, 0.0][k], 0.0), (1.0, 1.0, 1.0))

    return p


def build_character_scene(char_id, tex_path, archetype, target_h):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 4
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 0
    scene.cycles.diffuse_bounces = 0
    scene.cycles.glossy_bounces = 0
    scene.cycles.transmission_bounces = 0
    scene.cycles.transparent_max_bounces = 2
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'

    img = bpy.data.images.load(tex_path)
    orig_w, orig_h = img.size[0], img.size[1]
    aspect = orig_w / float(orig_h)

    cam_w = aspect * (1.0 + 2.0 * PAD_X)
    fh = int(target_h)
    fw = int(round(fh * (cam_w / CAM_H)))
    if fw % 2 != 0:
        fw += 1
    scene.render.resolution_x = fw
    scene.render.resolution_y = fh
    scene.render.resolution_percentage = 100

    # Orthographic camera looking along +Y
    cam_data = bpy.data.cameras.new('Cam')
    cam_data.type = 'ORTHO'
    cam_data.sensor_fit = 'VERTICAL'
    cam_data.ortho_scale = CAM_H
    cam_obj = bpy.data.objects.new('Cam', cam_data)
    cam_obj.location = (0.0, -4.0, CAM_Z)
    cam_obj.rotation_euler = Euler((math.pi * 0.5, 0.0, 0.0), 'XYZ')
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    # 20x20 subdivided 2.5D mesh
    nx, nz = 20, 20
    verts = []
    faces = []
    uvs = []
    for iz in range(nz + 1):
        v = iz / float(nz)
        for ix in range(nx + 1):
            u = ix / float(nx)
            x = (u - 0.5) * aspect
            z = v
            r2 = ((2.0 * u - 1.0) ** 2 + (2.0 * v - 1.0) ** 2) * 0.5
            y = -0.045 * max(0.0, 1.0 - r2)
            verts.append((x, y, z))
            uvs.append((u, v))

    stride = nx + 1
    for iz in range(nz):
        for ix in range(nx):
            a = iz * stride + ix
            b = a + 1
            c = a + stride + 1
            d = a + stride
            faces.append((a, b, c, d))

    mesh = bpy.data.meshes.new(f'{char_id}_mesh')
    mesh.from_pydata(verts, [], faces)
    mesh.update()

    uv_layer = mesh.uv_layers.new(name='UVMap')
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            uv_layer.data[li].uv = uvs[vi]

    mesh_obj = bpy.data.objects.new(char_id, mesh)
    scene.collection.objects.link(mesh_obj)

    # Emission + Transparent BSDF material preserving original fairy-tale colors
    mat = bpy.data.materials.new(f'{char_id}_mat')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    n_tex = nt.nodes.new('ShaderNodeTexImage')
    n_tex.image = img
    n_tex.extension = 'CLIP'
    n_emit = nt.nodes.new('ShaderNodeEmission')
    n_emit.inputs['Strength'].default_value = 1.0
    n_trans = nt.nodes.new('ShaderNodeBsdfTransparent')
    n_mix = nt.nodes.new('ShaderNodeMixShader')
    n_out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(n_tex.outputs['Color'], n_emit.inputs['Color'])
    nt.links.new(n_tex.outputs['Alpha'], n_mix.inputs['Fac'])
    nt.links.new(n_trans.outputs['BSDF'], n_mix.inputs[1])
    nt.links.new(n_emit.outputs['Emission'], n_mix.inputs[2])
    nt.links.new(n_mix.outputs['Shader'], n_out.inputs['Surface'])
    mesh_obj.data.materials.append(mat)

    # 5-bone Armature — all bones point along +Z with roll=0 so EVERY bone shares
    # unified local axes: +X = screen-right, +Y = screen-up, +Z = out of screen.
    # Thus loc=(dx, dz, 0), rot=(pitch, turn3d, tilt2d), scale=(sx, sz, 1).
    arm_data = bpy.data.armatures.new(f'{char_id}_arm')
    arm_obj = bpy.data.objects.new(f'{char_id}_arm', arm_data)
    scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')

    eb = arm_data.edit_bones
    b_root = eb.new('root')
    b_root.head = Vector((0.0, 0.0, 0.0))
    b_root.tail = Vector((0.0, 0.0, 0.28))
    b_root.roll = 0.0

    b_torso = eb.new('torso')
    b_torso.head = Vector((0.0, 0.0, 0.28))
    b_torso.tail = Vector((0.0, 0.0, 0.64))
    b_torso.roll = 0.0
    b_torso.parent = b_root

    b_head = eb.new('head')
    b_head.head = Vector((0.0, 0.0, 0.64))
    b_head.tail = Vector((0.0, 0.0, 1.0))
    b_head.roll = 0.0
    b_head.parent = b_torso

    b_left = eb.new('left')
    b_left.head = Vector((-0.24 * aspect, 0.0, 0.46))
    b_left.tail = Vector((-0.24 * aspect, 0.0, 0.72))
    b_left.roll = 0.0
    b_left.parent = b_torso

    b_right = eb.new('right')
    b_right.head = Vector((0.24 * aspect, 0.0, 0.46))
    b_right.tail = Vector((0.24 * aspect, 0.0, 0.72))
    b_right.roll = 0.0
    b_right.parent = b_torso

    bpy.ops.object.mode_set(mode='OBJECT')

    # Assign smooth analytical Gaussian vertex weights
    bone_names = ['root', 'torso', 'head', 'left', 'right']
    vgroups = {name: mesh_obj.vertex_groups.new(name=name) for name in bone_names}
    for vi, (u, v) in enumerate(uvs):
        dx = (u - 0.5) * 2.0  # -1..1
        w_root = math.exp(-((v - 0.10) / 0.22) ** 2)
        w_torso = math.exp(-((v - 0.46) / 0.26) ** 2) * math.exp(-((dx / 0.75) ** 2))
        w_head = math.exp(-((v - 0.86) / 0.24) ** 2) * math.exp(-((dx / 0.90) ** 2))
        w_left = math.exp(-((dx + 0.78) / 0.44) ** 2) * math.exp(-((v - 0.52) / 0.36) ** 2)
        w_right = math.exp(-((dx - 0.78) / 0.44) ** 2) * math.exp(-((v - 0.52) / 0.36) ** 2)
        weights = {
            'root': w_root + 0.02,
            'torso': w_torso + 0.02,
            'head': w_head,
            'left': w_left,
            'right': w_right,
        }
        total = sum(weights.values())
        for name, val in weights.items():
            norm = val / total
            if norm > 0.005:
                vgroups[name].add([vi], norm, 'REPLACE')

    mod = mesh_obj.modifiers.new(name='Armature', type='ARMATURE')
    mod.object = arm_obj
    mesh_obj.parent = arm_obj

    # Keyframe all 8 poses
    # pose_for returns (loc=(dx, dy, dz), rot_deg=(pitch, tilt2d, turn3d), scale=(sx, sy, sz))
    # Map to unified bone-local space: loc=(dx, dz, 0), rot=(pitch, turn3d, -tilt2d), scale=(sx, sz, 1).
    scene.frame_start = 0
    scene.frame_end = 7
    for name in bone_names:
        arm_obj.pose.bones[name].rotation_mode = 'XYZ'

    for frame in range(8):
        scene.frame_set(frame)
        poses = pose_for(archetype, frame)
        if not archetype.startswith('hero') and char_id not in FACE_RIGHT:
            poses = mirrored(poses)
        for name, (loc, rot_deg, scl) in poses.items():
            pb = arm_obj.pose.bones[name]
            dx, _dy, dz = loc
            pitch, tilt2d, turn3d = rot_deg
            sx, _sy, sz = scl
            pb.location = Vector((dx, dz, 0.0))
            pb.rotation_euler = Euler(
                (math.radians(pitch), math.radians(turn3d), math.radians(-tilt2d)),
                'XYZ',
            )
            pb.scale = Vector((sx, sz, 1.0))
            pb.keyframe_insert(data_path='location', frame=frame)
            pb.keyframe_insert(data_path='rotation_euler', frame=frame)
            pb.keyframe_insert(data_path='scale', frame=frame)

    return scene, fw, fh, orig_w, orig_h


def main():
    only, save_blend = parse_args()
    os.makedirs(TMP_DIR, exist_ok=True)
    meta_path = os.path.join(TMP_DIR, 'meta.json')
    meta = {}
    if only and os.path.exists(meta_path):
        with open(meta_path, 'r', encoding='utf-8') as f:
            meta = json.load(f)

    targets = [cid for cid in CHARACTERS if not only or cid in only]
    print(f'[blender-animate] Rendering {len(targets)} characters (8 frames each)...', flush=True)

    for idx, cid in enumerate(targets, 1):
        archetype, target_h, fps = CHARACTERS[cid]
        tex_path = os.path.join(ART_DIR, f'{cid}.webp')
        if not os.path.exists(tex_path):
            raise FileNotFoundError(f'Missing source texture: {tex_path}')

        scene, fw, fh, orig_w, orig_h = build_character_scene(cid, tex_path, archetype, target_h)
        out_dir = os.path.join(TMP_DIR, cid)
        os.makedirs(out_dir, exist_ok=True)

        if save_blend and idx == 1:
            blend_dir = os.path.join(ROOT, 'tools', 'blender')
            os.makedirs(blend_dir, exist_ok=True)
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(blend_dir, f'{cid}-rig.blend'))

        for frame in range(8):
            scene.frame_set(frame)
            scene.render.filepath = os.path.join(out_dir, f'f{frame}.png')
            bpy.ops.render.render(write_still=True)

        meta[cid] = {
            'frames': 8,
            'idle': [0, 4],
            'action': [4, 4],
            'fps': fps,
            'fw': fw,
            'fh': fh,
            'origW': orig_w,
            'origH': orig_h,
            'padTop': PAD_TOP,
            'padBottom': PAD_BOTTOM,
            'padX': PAD_X,
            'archetype': archetype,
        }
        print(f'[{idx}/{len(targets)}] {cid} ({archetype}) -> {fw}x{fh} x8', flush=True)

    with open(meta_path, 'w', encoding='utf-8') as f:
        json.dump(meta, f, indent=2, sort_keys=True)
    print(f'[blender-animate] Done. Metadata written to {meta_path}', flush=True)


if __name__ == '__main__':
    main()
