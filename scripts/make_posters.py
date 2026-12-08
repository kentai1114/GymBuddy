"""Make public/demos/posters/<exercise id>.jpg from each exercise's demo clip.
Usage: python3 make_posters.py <GymBuddy folder>"""
import os, re, subprocess, sys
root = sys.argv[1]
src = open(os.path.join(root, 'src/lib/demo-videos.ts')).read()
head, tail = src.split('const STILL_SLUG')
pairs = re.findall(r"^\s+'?([\w-]+)'?: '([\w-]+)',", head, re.M)
clips = {k: f'public/demos/{v}.mp4' for k, v in pairs}
clips.update({k: f'public/demos/stills/{v}.mp4' for k, v in re.findall(r"^\s+'?([\w-]+)'?: '([\w-]+)',", tail, re.M)})
out = os.path.join(root, 'public/demos/posters'); os.makedirs(out, exist_ok=True)
made, missing = 0, []
for ex_id, rel in clips.items():
    clip = os.path.join(root, rel)
    if not os.path.exists(clip):
        missing.append(ex_id); continue
    t = '0' if '/stills/' in rel else '0.6'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', t, '-i', clip, '-frames:v', '1',
                    '-vf', 'scale=480:-2', '-q:v', '5', os.path.join(out, f'{ex_id}.jpg')], check=True)
    made += 1
print('posters', made, 'missing clips', missing)
