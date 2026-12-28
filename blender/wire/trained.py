"""Untrained and trained front of thigh, same skeleton and scale, one image each.

    WIRE_SIZES=.../leg_corrected.npz python trained.py out_a.png
    WIRE_SIZES=.../leg_lifter.npz    python trained.py out_b.png
Quad sizes: 52 untrained men v 16 men with about 4 years of heavy training, Maden-Wilkinson 2020 (PMC7191505)."""
import sys
import bp3d_path  # noqa: F401
import groups as G
import wire

S = wire.Scene(G.exists(G.LEG()), highlight=G.QUADS(), color="amber" if "lifter" in wire.geo.SIZES else "ice")
S.render(sys.argv[1], wire.Cam((-.095, -.1, .62), (-.45, -1, .06), .72), *((540, 960, 12) if "--draft" in sys.argv else (1080, 1920, 32)))
