"""PDB entry -> smooth low-poly molecular surface, plus helical and alignment maths.

No bpy here, so it can be run and tested alone. All lengths are in NANOMETRES.

Method: heavy atoms are splatted on a grid, blurred with a Gaussian (sigma),
contoured with marching cubes, then decimated with Blender's collapse modifier in
molib.mesh_object(). sigma 0.25-0.35 nm keeps domains readable; 0.6-0.8 nm gives
blobs for whole-sarcomere shots.
"""
import os
import urllib.request

import gemmi
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

PDB_DIR = os.environ.get("KL_PDB_DIR", "/home/user/anat/pdb")
SNAPSHOT = ("https://pdbsnapshots.s3.us-west-2.amazonaws.com/20260101/"
            "pub/pdb/data/structures/divided/mmCIF/{mid}/{id}.cif.gz")


def fetch(pdb_id):
    """Local path of an mmCIF file, downloading it from the PDB's AWS bucket once."""
    pdb_id = pdb_id.lower()
    path = os.path.join(PDB_DIR, pdb_id + ".cif.gz")
    if not os.path.exists(path):
        os.makedirs(PDB_DIR, exist_ok=True)
        urllib.request.urlretrieve(SNAPSHOT.format(mid=pdb_id[1:3], id=pdb_id), path)
    return path


class Chain:
    """Heavy atoms (nm) and C-alpha positions by residue number."""

    def __init__(self, name, xyz, res, ca, seq):
        self.name, self.xyz, self.res, self.ca, self.seq = name, xyz, res, ca, seq

    def moved(self, T):
        return Chain(self.name, apply(T, self.xyz), self.res,
                     {k: apply(T, v) for k, v in self.ca.items()}, self.seq)

    def part(self, lo, hi):
        keep = (self.res >= lo) & (self.res <= hi)
        return Chain(self.name, self.xyz[keep], self.res[keep],
                     {k: v for k, v in self.ca.items() if lo <= k <= hi},
                     {k: v for k, v in self.seq.items() if lo <= k <= hi})


def load(pdb_id):
    """{chain name: Chain} for the polymers of the first model."""
    st = gemmi.read_structure(fetch(pdb_id))
    st.setup_entities()
    st.remove_hydrogens()
    out = {}
    for ch in st[0]:
        poly = ch.get_polymer()
        if len(poly) == 0:
            continue
        xyz, res, ca, seq = [], [], {}, {}
        for r in poly:
            n = r.seqid.num
            info = gemmi.find_tabulated_residue(r.name)
            seq[n] = info.one_letter_code.upper() if info else "X"
            for a in r:
                p = [a.pos.x / 10, a.pos.y / 10, a.pos.z / 10]
                xyz.append(p)
                res.append(n)
                if a.name == "CA":
                    ca[n] = np.array(p)
        if ch.name not in out:
            out[ch.name] = Chain(ch.name, np.array(xyz), np.array(res), ca, seq)
    return out


# ---------------------------------------------------------------- transforms
def apply(T, x):
    return np.asarray(x) @ T[:3, :3].T + T[:3, 3]


def rigid(R=None, t=(0, 0, 0)):
    T = np.eye(4)
    if R is not None:
        T[:3, :3] = R
    T[:3, 3] = t
    return T


def rotz(deg):
    a = np.radians(deg)
    return rigid(np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]]))


def kabsch(P, Q):
    """4x4 rigid transform taking points P onto Q, and the r.m.s.d. (nm)."""
    P, Q = np.asarray(P), np.asarray(Q)
    pc, qc = P.mean(0), Q.mean(0)
    U, _, Vt = np.linalg.svd((P - pc).T @ (Q - qc))
    D = np.diag([1, 1, np.sign(np.linalg.det(Vt.T @ U.T))])
    R = Vt.T @ D @ U.T
    T = rigid(R, qc - R @ pc)
    return T, float(np.sqrt(((apply(T, P) - Q) ** 2).sum(1).mean()))


def seq_pairs(a, b):
    """Residue-number pairs from a global alignment (for different isoforms)."""
    ka, kb = sorted(a.ca), sorted(b.ca)
    r = gemmi.align_string_sequences([a.seq[k] for k in ka], [b.seq[k] for k in kb], [],
                                     gemmi.AlignmentScoring("b"))
    out, i, j = [], 0, 0
    for n, op in ((int(x[:-1]), x[-1]) for x in _cigar(r.cigar_str())):
        if op == "M":
            out += [(ka[i + m], kb[j + m]) for m in range(n)]
        i += n if op in "MI" else 0
        j += n if op in "MD" else 0
    return out


def _cigar(s):
    num = ""
    for c in s:
        if c.isdigit():
            num += c
        else:
            yield num + c
            num = ""


def superpose(a, b, lo=None, hi=None, trim=3):
    """Transform placing chain a on chain b. lo/hi limit a's residues; pairs that
    fit badly are dropped `trim` times so flexible loops do not bias the fit."""
    pairs = [(i, j) for i, j in seq_pairs(a, b)
             if (lo is None or i >= lo) and (hi is None or i <= hi)]
    P = np.array([a.ca[i] for i, _ in pairs])
    Q = np.array([b.ca[j] for _, j in pairs])
    T, rms = kabsch(P, Q)
    for _ in range(trim):
        d = np.linalg.norm(apply(T, P) - Q, axis=1)
        keep = d < max(0.2, 2 * np.median(d))
        T, rms = kabsch(P[keep], Q[keep])
    return T, rms, int(keep.sum()) if trim else len(P)


def screw(T):
    """(axis unit vector, point on axis, angle deg, rise nm) of a rigid transform."""
    R, t = T[:3, :3], T[:3, 3]
    ang = np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1))
    w, v = np.linalg.eig(R)
    axis = np.real(v[:, np.argmin(abs(w - 1))])
    axis /= np.linalg.norm(axis)
    s = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]])
    if s @ axis < 0:
        axis = -axis
    rise = float(t @ axis)
    point = np.linalg.lstsq(np.eye(3) - R, t - rise * axis, rcond=None)[0]
    return axis, point, float(np.degrees(ang)), rise


def to_z(axis, point):
    """Transform sending the line (point, axis) to the z axis."""
    a = axis / np.linalg.norm(axis)
    x = np.cross([0, 1, 0], a)
    x = x / np.linalg.norm(x) if np.linalg.norm(x) > 1e-6 else np.array([1.0, 0, 0])
    R = np.array([x, np.cross(a, x), a])
    return rigid(R, -R @ point)


# ------------------------------------------------------------------- surfaces
def surface(xyz, sigma=0.3, voxel=None, level=None):
    """(verts nm, faces) of the Gaussian density of the atoms.

    level is a fraction of the density inside packed protein; 0.35 puts the skin
    close to the van der Waals surface whatever sigma is used."""
    voxel = voxel or max(0.12, sigma * 0.6)
    level = 0.35 if level is None else level
    pad = 3 * sigma + 2 * voxel
    lo = xyz.min(0) - pad
    n = np.ceil((xyz.max(0) + pad - lo) / voxel).astype(int) + 1
    idx = np.round((xyz - lo) / voxel).astype(int)
    grid = np.zeros(n, np.float32)
    np.add.at(grid, tuple(idx.T), 1.0)
    grid = gaussian_filter(grid, sigma / voxel) / voxel ** 3  # atoms per nm^3
    packed = 55.0                                               # typical protein interior
    v, f, _, _ = marching_cubes(grid, level * packed * _thin(sigma))
    return v * voxel + lo, f[:, ::-1]


def _thin(sigma):
    """Lower the contour for wide blurs so thin helices do not vanish."""
    return 1.0 if sigma <= 0.35 else (0.35 / sigma) ** 0.7


def contacts(a, b, cut=0.8):
    """Number of atoms of a within cut nm of b."""
    d, _ = cKDTree(b.xyz).query(a.xyz, distance_upper_bound=cut)
    return int(np.isfinite(d).sum())
