"""Put blender/ on sys.path so kl_common and bp3d import from this folder."""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import bp3d  # noqa: E402,F401
