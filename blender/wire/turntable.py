"""Slow turn plus push-in on the hamstrings. Resumes: frames already on disk are skipped.
    /opt/bvenv/bin/python turntable.py [seconds of work before stopping]"""
import os
import sys
import time
import bp3d_path  # noqa: F401
import groups as G
import stills
import wire

DIR, N, FPS, W, H = "/home/user/anat/out/wire/turn", 72, 24, 720, 1280
if __name__ == "__main__":
    os.makedirs(DIR, exist_ok=True)
    stop = time.time() + float(sys.argv[1] if len(sys.argv) > 1 else 1e9)
    kw, cam = stills.hamstrings()
    kw["names"] = G.exists([n for n in kw["names"] if n not in G.FOOT() + ["sacrum"]])
    S = wire.Scene(**kw, coarse=True)
    for i in range(N):
        path = f"{DIR}/{i:03d}.png"
        if time.time() > stop:
            sys.exit(3)
        u = i / (N - 1)
        e = u * u * (3 - 2 * u)
        c = cam.spun(-22 + 44 * u, 1.0 - 0.12 * e)
        S.near_far = (c.dist - .1, c.dist + .12)               # fixed fade range, so nothing pulses as it turns
        if i == 0 or not os.path.exists(path):
            S.render(path, c, W, H, samples=8, threads=2)
    os.system(f"ffmpeg -v error -y -framerate {FPS} -i {DIR}/%03d.png -c:v libx264 -crf 16 -preset slow -pix_fmt yuv420p -movflags +faststart {os.path.dirname(DIR)}/hamstrings_turn.mp4")
