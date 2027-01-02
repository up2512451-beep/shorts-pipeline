# Anatomy models in Blender

Accurate body models for Kinetic Lab videos, from whole muscles down to single proteins. Everything is made by
script, in the cloud, with free tools. The scripts write stills or frames; Remotion adds words, numbers and timing.

## Set up (about 2 minutes)

```
python3 -m venv /opt/bvenv && /opt/bvenv/bin/pip install bpy numpy scipy pillow gemmi scikit-image
apt-get install -y libegl1 libgl1
git clone --depth 1 https://github.com/Kevin-Mattheus-Moerman/BodyParts3D <folder>
export BP3D_DIR=<folder>/assets/BodyParts3D_data
```

`import bpy` before `mathutils`. Use Cycles: EEVEE has no graphics card here and is about 10x slower. Output paths
default to `/home/user/anat/out`.

## Which script for which shot

| Shot | Script |
|---|---|
| Body part in the channel's wireframe look (default for videos) | `wire/wire.py`, examples in `wire/stills.py` |
| Same, drawn live in Remotion as SVG | `wire/export_json.py` then `wire/live_svg.mjs` |
| Running leg, wireframe | `motion/wire_stride.py` |
| Standing and seated calf raise, knee bend, big or deep calf muscle lit | `motion/calf_raise.py` (frame list: `motion/calf_jobs.py`) |
| Hand and forearm: wrist curl, fist, holding a bar, finger tendons, forearm muscles lit | `motion/grip.py` (frame list: `motion/grip_jobs.py`) |
| Torso and abs: 4, 6 or 8 blocks, crunch, thicker blocks, bare muscle strap | `motion/abs.py` (frame list: `motion/abs_jobs.py`) |
| Leg going up and down a step, front thigh lit (also squat and stairs) | `motion/step_up.py` |
| Squat, hip hinge, seated leg curl; hamstrings or quads and glute lit (square frames for 9:16 and 16:9) | `motion/squat.py` |
| Running leg, solid | `motion/scene.py` |
| Trained v untrained thigh, corrected muscle sizes, fibre paths | `accuracy/render.py` |
| Inside a muscle: fascicle, fibre, myofibril; tendon; fibre growth | `muscle/` |
| Myosin pulling on actin; sliding sarcomere (`--look wire` or `clay`) | `molecular/scene_cycle_anim.py`, `scene_sarcomere_anim.py` |

`gross/` was the first try and loads the Z-Anatomy atlas. **Do not use its meshes in a video**: that licence is
share-alike. Its materials and elbow method are still worth reading.

## Speed (4 CPU cores, no graphics card)

Wireframe frame: about 5 s at 720x1280, 16 s for the running leg at 1080x1920. Solid Cycles frame at 1080x1920:
60-160 s. Live SVG (`wire/live_svg.mjs`) draws a whole leg at 1080x1920 in 0.16 s a frame, so prefer it for camera
moves on a leg that is standing still. Render moving shots in wireframe, or live as SVG, and keep solid renders for stills and short clips.

## Attachments and dimensions

Sourced origins, insertions, sizes and fibre dimensions from the anatomy research are in the project folder:
`research/Muscle and tendon anatomy/3d-build-sheet.md`.

## Licences and credit

- BodyParts3D is CC BY 4.0 (https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html). The GitHub copy still shows
  the older share-alike label from before the change. Put this in the description of every video that uses it:
  > Anatomy: BodyParts3D, (c) The Database Center for Life Science, CC BY 4.0
  > (https://creativecommons.org/licenses/by/4.0/). Modified: restyled, resized and animated.
- Protein structures (Protein Data Bank) are CC0. Everything in `muscle/` is our own geometry.
- Do not register clips made from Creative Commons models with YouTube Content ID.

## How the wireframe works

Raw mesh triangles look like noise. Each muscle instead gets a smooth heat-flow field from origin to insertion:
rings follow equal values, long lines follow the flow, so the lines show how the muscle pulls. Dark fills hide the
back lines, widths are in pixels, and only one group glows.

## What is not true to life (say so, or avoid the claim)

- **Never quote a muscle size from the raw mesh.** Several are far off (gluteus maximus 40% small, biceps femoris
  over twice too big against MRI shares). `accuracy/correct.py` fixes them. Set
  `WIRE_SIZES=<leg_corrected.npz>` to draw the corrected body in wireframe (`wire/trained.py` shows how). The
  ready-made size files are in the project folder, `shorts-pipeline/anatomy-models/accuracy/`. The running leg
  still uses raw sizes.
- Fibre lengths in `accuracy/fibres.py` were tuned to published values, so they are not a check. The inner calf's
  fibre angle comes out near 32 degrees against about 10 published. Sartorius is close on length, not angle (12 v 1).
- `geo.part` cleans meshes too coarsely for thin tendons: it silently deleted most finger tendons. `cord()` in
  `motion/grip.py` rebuilds them from the source mesh. Check any thin part against the raw mesh before using it.
- The hand's joint angles and how far the forearm muscle shortens are our own round values: show, never quote.
- The abs model has no tendon cords in the source, so the cords and blocks in `motion/abs.py` are ours, placed from anatomy reviews.
  Block depth and the curl are round values, and growth is exaggerated: show, never quote.
- Muscle colour in the running leg is length change, not how hard the muscle works.
- The running leg is based on published key angles joined by a smooth curve. Biceps femoris behaves wrongly at the
  knee beyond about 110 degrees of bend. Side view only: no hip or shin rotation.
- Molecules mix species: rabbit muscle, human heart and myosin-5 structures. Motion between known states is a smooth
  path, and is slowed enormously.
- The cutaway in `muscle/` widens inner levels 2.7 to 3.6 times so they can be seen.
