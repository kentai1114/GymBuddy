"""Draw demo animations for moves that have no free clip (see public/demos/SOURCE.txt).

Writes public/demos/figures/<exercise id>.svg (a looping stick figure, SMIL animation)
and public/demos/posters/<exercise id>.jpg (its first pose, for lists).
Usage: python3 make_figure_demos.py <GymBuddy folder>        (needs Pillow)"""
import os, sys
from PIL import Image, ImageDraw

W, H = 480, 270
BG = '#111114'
NEAR = '#f5f5f7'
FAR = '#7c7c86'
GROUND = '#2c2c33'
LIMB, TORSO, HEAD_R = 11, 14, 15

# A pose is {part: [(x, y), ...]}. Every pose of a move has the same parts with the
# same number of points, so SMIL can tween between them.

def jack(open_):
    if open_:
        return {
            'arm_l': [(236, 90), (210, 64), (196, 36)],
            'arm_r': [(244, 90), (270, 64), (284, 36)],
            'leg_l': [(234, 148), (216, 190), (200, 232)],
            'leg_r': [(246, 148), (264, 190), (280, 232)],
        }
    return {
        'arm_l': [(236, 90), (224, 118), (222, 148)],
        'arm_r': [(244, 90), (256, 118), (258, 148)],
        'leg_l': [(234, 148), (232, 190), (231, 232)],
        'leg_r': [(246, 148), (248, 190), (249, 232)],
    }

DOWN_A = [(238, 148), (242, 190), (240, 226), (254, 230)]
DOWN_B = [(238, 148), (238, 190), (235, 226), (249, 230)]
UP = [(238, 148), (280, 144), (276, 186), (290, 190)]
ARM_FWD = [(240, 92), (256, 118), (274, 102)]
ARM_BACK = [(240, 92), (224, 114), (214, 134)]
ARM_MID = [(240, 92), (238, 120), (246, 140)]

def knees(phase):
    # Side view facing right. Near leg up ↔ far arm forward, and the other way round.
    if phase == 'near_up':
        return {'leg_far': DOWN_B, 'arm_far': ARM_FWD, 'leg_near': UP, 'arm_near': ARM_BACK}
    if phase == 'far_up':
        return {'leg_far': UP, 'arm_far': ARM_BACK, 'leg_near': DOWN_A, 'arm_near': ARM_FWD}
    return {'leg_far': DOWN_B, 'arm_far': ARM_MID, 'leg_near': DOWN_A, 'arm_near': ARM_MID}

MOVES = {
    'jumping-jack': {
        'dur': 1.0,
        'poses': [jack(False), jack(True), jack(False)],
        'times': [0, 0.5, 1],
        'bob': ([0, -10, 0, -10, 0], [0, 0.25, 0.5, 0.75, 1]),
        'spine': [(240, 78), (240, 148)],
        'head': (240, 58),
        'far': [],
        'poster': 1,
    },
    'high-knees': {
        'dur': 0.8,
        'poses': [knees('near_up'), knees('mid'), knees('far_up'), knees('mid'), knees('near_up')],
        'times': [0, 0.25, 0.5, 0.75, 1],
        'bob': ([-4, 0, -4, 0, -4], [0, 0.25, 0.5, 0.75, 1]),
        'spine': [(241, 78), (238, 148)],
        'head': (243, 58),
        'far': ['leg_far', 'arm_far'],
        'poster': 0,
    },
}


def pts(points):
    return ' '.join(f'{x},{y}' for x, y in points)


def svg(move):
    poses, times = move['poses'], move['times']
    dur = f"{move['dur']}s"
    ease = ';'.join(['0.45 0 0.55 1'] * (len(times) - 1))
    key_times = ';'.join(str(t) for t in times)

    def limb(part, colour):
        values = ';'.join(pts(p[part]) for p in poses)
        return (
            f'<polyline points="{pts(poses[0][part])}" stroke="{colour}" stroke-width="{LIMB}">'
            f'<animate attributeName="points" dur="{dur}" repeatCount="indefinite" values="{values}" '
            f'keyTimes="{key_times}" calcMode="spline" keySplines="{ease}"/></polyline>'
        )

    far = [limb(p, FAR) for p in move['far']]
    near = [limb(p, NEAR) for p in poses[0] if p not in move['far']]
    bob, bob_times = move['bob']
    bob_ease = ';'.join(['0.45 0 0.55 1'] * (len(bob_times) - 1))
    (hx, hy) = move['head']
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">'
        f'<rect width="{W}" height="{H}" fill="{BG}"/>'
        f'<line x1="150" y1="240" x2="330" y2="240" stroke="{GROUND}" stroke-width="4" stroke-linecap="round"/>'
        f'<g fill="none" stroke-linecap="round" stroke-linejoin="round">'
        f'<animateTransform attributeName="transform" type="translate" dur="{dur}" repeatCount="indefinite" '
        f'values="{";".join(f"0 {b}" for b in bob)}" keyTimes="{";".join(str(t) for t in bob_times)}" '
        f'calcMode="spline" keySplines="{bob_ease}"/>'
        + ''.join(far)
        + f'<polyline points="{pts(move["spine"])}" stroke="{NEAR}" stroke-width="{TORSO}"/>'
        + ''.join(near)
        + f'<circle cx="{hx}" cy="{hy}" r="{HEAD_R}" fill="{NEAR}" stroke="none"/>'
        + '</g></svg>\n'
    )


def poster(move, path):
    s = 4  # draw large, then shrink, for smooth edges
    img = Image.new('RGB', (W * s, H * s), BG)
    d = ImageDraw.Draw(img)

    def line(points, colour, width):
        p = [(x * s, y * s) for x, y in points]
        d.line(p, fill=colour, width=width * s)
        r = width * s / 2
        for x, y in p:
            d.ellipse((x - r, y - r, x + r, y + r), fill=colour)

    pose = move['poses'][move['poster']]
    dy = move['bob'][0][0] if move['poster'] == 0 else 0
    shift = lambda pts_: [(x, y + dy) for x, y in pts_]
    line([(150, 240), (330, 240)], GROUND, 4)
    for part in move['far']:
        line(shift(pose[part]), FAR, LIMB)
    line(shift(move['spine']), NEAR, TORSO)
    for part in pose:
        if part not in move['far']:
            line(shift(pose[part]), NEAR, LIMB)
    hx, hy = move['head']
    hy += dy
    d.ellipse(((hx - HEAD_R) * s, (hy - HEAD_R) * s, (hx + HEAD_R) * s, (hy + HEAD_R) * s), fill=NEAR)
    img.resize((W, H), Image.LANCZOS).save(path, quality=85)


root = sys.argv[1]
fig_dir = os.path.join(root, 'public/demos/figures')
poster_dir = os.path.join(root, 'public/demos/posters')
os.makedirs(fig_dir, exist_ok=True)
for ex_id, move in MOVES.items():
    with open(os.path.join(fig_dir, f'{ex_id}.svg'), 'w') as f:
        f.write(svg(move))
    poster(move, os.path.join(poster_dir, f'{ex_id}.jpg'))
print('figures', ', '.join(MOVES))
