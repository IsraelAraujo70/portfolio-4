"""Pingo's anatomy as a signed distance field, evaluated with numpy.

x is forward, y is up, z is his left. The same field that gives the surface
also gives every point its bones, colour, hair length and hair direction.
"""
import numpy as np

clamp = lambda v, a=0.0, b=1.0: np.clip(v, a, b)
def smooth(a, b, v):
    t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t)
def length(*v): return np.sqrt(sum(c * c for c in v))

def ellipsoid(p, c, r):
    q = [p[i] - c[i] for i in range(3)]
    k0 = length(*[q[i] / r[i] for i in range(3)]); k1 = length(*[q[i] / r[i] ** 2 for i in range(3)])
    return np.where(k1 < 1e-6, -min(r), k0 * (k0 - 1) / np.maximum(k1, 1e-6))
def capsule(p, a, b, ra, rb):
    d = [b[i] - a[i] for i in range(3)]; q = [p[i] - a[i] for i in range(3)]
    t = clamp(sum(q[i] * d[i] for i in range(3)) / sum(c * c for c in d))
    return length(*[q[i] - d[i] * t for i in range(3)]) - (ra + (rb - ra) * t)
def box(p, c, h, r):
    q = [np.abs(p[i] - c[i]) - h[i] + r for i in range(3)]
    return length(*[np.maximum(v, 0) for v in q]) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
def join(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * 0.25
def carve(a, b, k): return -join(-a, b, k)

def torso(p):
    d = ellipsoid(p, (-0.64, 0.80, 0), (0.55, 0.505, 0.43))          # rump, the highest point
    d = join(d, ellipsoid(p, (-0.10, 0.765, 0), (0.80, 0.475, 0.445)), 0.24)  # barrel
    d = join(d, ellipsoid(p, (-0.12, 0.60, 0), (0.62, 0.335, 0.39)), 0.2)     # belly
    d = join(d, ellipsoid(p, (0.42, 0.80, 0), (0.44, 0.45, 0.365)), 0.26)     # chest
    return join(d, ellipsoid(p, (0.10, 1.05, 0), (0.62, 0.19, 0.24)), 0.25)   # withers: no saddle
def neck(p): return capsule((p[0], p[1], p[2] * 1.03), (0.42, 0.93, 0), (0.90, 1.14, 0), 0.355, 0.265)
def head(p):
    x, y, z = p
    taper = 1 + smooth(1.02, 1.5, x) * 0.13
    d = ellipsoid(p, (0.93, 1.225, 0), (0.335, 0.25, 0.225))
    # The muzzle is a tall blunt brick; that brick is what says capybara.
    d = join(d, box((x, y, z * taper), (1.275, 1.155, 0), (0.325, 0.205, 0.172), 0.125), 0.17)
    d = join(d, ellipsoid(p, (1.02, 1.085, 0.095), (0.27, 0.20, 0.135)), 0.13)     # jaw muscle
    d = join(d, box(p, (1.50, 1.235, 0), (0.105, 0.112, 0.133), 0.08), 0.08)      # nose
    d = join(d, ellipsoid(p, (1.475, 1.085, 0.066), (0.135, 0.105, 0.092)), 0.07) # upper lip
    d = join(d, ellipsoid(p, (1.36, 0.97, 0), (0.185, 0.062, 0.095)), 0.08)       # chin
    d = join(d, ellipsoid(p, (1.015, 1.415, 0.158), (0.12, 0.04, 0.056)), 0.1)     # brow
    d = join(d, ellipsoid(p, (1.075, 1.30, 0.195), (0.10, 0.035, 0.035)), 0.06)    # under the eye
    d = carve(d, ellipsoid(p, (1.068, 1.358, 0.242), (0.056, 0.036, 0.04)), 0.035)
    # Nostrils: comma slits, wide apart, on the front corners.
    s = ellipsoid((x, y + (z - 0.085) * 0.55, z), (1.607, 1.262, 0.082), (0.034, 0.019, 0.034))
    d = carve(d, s, 0.022)
    # Mouth and philtrum, pressed in.
    lip = 1.05 + 0.03 * smooth(1.34, 1.18, x) - 0.02 * smooth(1.48, 1.6, x)
    groove = np.maximum(np.abs(y - lip) - 0.004, 1.2 - x) + 0.0
    d = d + 0.013 * np.exp(-(np.maximum(groove, 0) / 0.013) ** 2) * smooth(1.16, 1.26, x)
    phil = np.exp(-(z / 0.010) ** 2) * smooth(1.52, 1.57, x) * smooth(1.05, 1.07, y) * smooth(1.215, 1.19, y)
    return d + 0.006 * phil
def ear(p):
    d = ellipsoid(p, (0.745, 1.482, 0.178), (0.05, 0.088, 0.078))
    return carve(d, ellipsoid(p, (0.80, 1.493, 0.195), (0.036, 0.057, 0.047)), 0.02)
def toes(p, d, cx, cz, n, spread, reach):
    for i in range(n):
        s = i - (n - 1) / 2
        d = join(d, capsule(p, (cx, 0.045, cz + s * spread), (cx + reach - abs(s) * 0.018, 0.028, cz + s * spread * 1.32), 0.035, 0.022), 0.016)
    return d
def foreleg(p):
    d = ellipsoid(p, (0.41, 0.62, 0.21), (0.20, 0.31, 0.16))
    d = join(d, capsule(p, (0.41, 0.46, 0.235), (0.40, 0.12, 0.235), 0.128, 0.08), 0.1)
    d = join(d, ellipsoid(p, (0.45, 0.058, 0.235), (0.115, 0.06, 0.09)), 0.05)
    return toes(p, d, 0.505, 0.235, 4, 0.04, 0.075)
def hindleg(p):
    d = ellipsoid(p, (-0.68, 0.58, 0.22), (0.31, 0.35, 0.21))
    d = join(d, capsule(p, (-0.72, 0.38, 0.25), (-0.83, 0.16, 0.25), 0.135, 0.077), 0.1)
    d = join(d, ellipsoid(p, (-0.74, 0.055, 0.25), (0.175, 0.058, 0.088)), 0.07)
    return toes(p, d, -0.64, 0.25, 3, 0.05, 0.09)
def trunk(p): return join(join(torso(p), neck(p), 0.24), head(p), 0.12)
def field(p):
    p = (p[0], p[1], np.abs(p[2]))
    d = join(trunk(p), ear(p), 0.03)
    return join(join(d, foreleg(p), 0.12), hindleg(p), 0.13)

LO, HI = np.array([-1.32, -0.05, -0.62]), np.array([1.76, 1.68, 0.62])

def grid(cell):
    axes = [np.arange(LO[i], HI[i] + cell, cell, dtype=np.float32) for i in range(3)]
    out = np.empty([len(a) for a in axes], np.float32)
    for i in range(0, len(axes[0]), 24):  # slabs keep memory flat
        out[i:i + 24] = field(np.meshgrid(axes[0][i:i + 24], axes[1], axes[2], indexing="ij"))
    return out
def normals(P, e=0.003):
    g = []
    for i in range(3):
        a, b = P.copy(), P.copy(); a[:, i] += e; b[:, i] -= e
        g.append(field(a.T) - field(b.T))
    n = np.stack(g, 1); return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
def settle(P, steps=3, most=0.02):
    for _ in range(steps): P = P - normals(P) * clamp(field(P.T), -most, most)[:, None]
    return P

BONES = ["body", "neck", "head", "foreL", "foreR", "hindL", "hindR", "foreL2", "foreR2", "hindL2", "hindR2", "earL", "earR"]
PARENT = dict(neck="body", head="neck", foreL="body", foreR="body", hindL="body", hindR="body", foreL2="foreL", foreR2="foreR", hindL2="hindL", hindR2="hindR", earL="head", earR="head")
JOINTS = dict(body=(-0.1, 0.8, 0), neck=(0.5, 0.97, 0), head=(0.85, 1.14, 0),
    foreL=(0.41, 0.7, 0.21), foreR=(0.41, 0.7, -0.21), hindL=(-0.67, 0.66, 0.22), hindR=(-0.67, 0.66, -0.22),
    foreL2=(0.4, 0.31, 0.235), foreR2=(0.4, 0.31, -0.235), hindL2=(-0.78, 0.27, 0.25), hindR2=(-0.78, 0.27, -0.25),
    earL=(0.745, 1.41, 0.172), earR=(0.745, 1.41, -0.172))

mix = lambda a, b, t: a + (b - a) * t[:, None]
C = {k: np.array(v) for k, v in dict(  # linear light
    coat=(0.235, 0.098, 0.040), back=(0.125, 0.052, 0.024), belly=(0.36, 0.19, 0.088), mask=(0.115, 0.056, 0.031), nose=(0.062, 0.043, 0.039)).items()}

def groom(P, N):
    """tint, hair direction, hair length and bone weights for points P with normals N."""
    x, y, z = P.T; az = np.abs(z); p = (x, y, az); ny = N[:, 1]
    along = (x - 0.44) * 0.89 + (y - 0.94) * 0.45
    w_head = smooth(0.32, 0.58, along); w_neck = smooth(-0.04, 0.36, along) * (1 - w_head)
    d_trunk, d_fore, d_hind = trunk(p), foreleg(p), hindleg(p); fore = d_fore < d_hind
    w_leg = smooth(0.72, 0.42, y) * smooth(-0.05, 0.1, d_trunk - np.minimum(d_fore, d_hind) + smooth(0.4, 0.16, y) * 0.3) * (y < 0.9)
    knee = np.where(fore, 0.31, 0.27); w_low = w_leg * smooth(knee + 0.08, knee - 0.08, y)
    w_ear = smooth(0.02, -0.01, ear(p)) * smooth(1.385, 1.435, y)
    W = np.zeros((len(P), len(BONES))); right = (z < 0).astype(int); r = np.arange(len(P)); top = (y > 0.88) | (along > 0.12)
    W[:, 0] = np.where(top, 1 - w_head - w_neck, (1 - w_leg) * (1 - w_neck)); W[:, 1] = np.where(top, w_neck, (1 - w_leg) * w_neck)
    W[:, 2] = np.where(top, w_head * (1 - w_ear), 0)
    W[r, 11 + right] += np.where(top, w_head * w_ear, 0)
    W[r, np.where(fore, 3, 5) + right] += np.where(top, 0, w_leg - w_low); W[r, np.where(fore, 7, 9) + right] += np.where(top, 0, w_low)

    on_head = smooth(0.3, 0.6, along); snout = smooth(1.14, 1.6, x) * on_head
    feet = smooth(0.34, 0.05, y)
    # Bare nose: a low wide T around the nostrils, not a black plate.
    tip = smooth(1.545, 1.585, x) * smooth(1.185, 1.225, y + az * 0.25) * smooth(1.335, 1.30, y)
    inside = smooth(0.012, -0.004, ellipsoid((x, y + (az - 0.085) * 0.55, az), (1.607, 1.262, 0.082), (0.04, 0.024, 0.04)))
    socket = smooth(0.085, 0.045, length(x - 1.068, (y - 1.357) * 1.2, az - 0.21))
    c = mix(np.tile(C["coat"], (len(P), 1)), C["back"], smooth(0.1, 0.95, ny) * 0.6)
    c = mix(c, C["belly"], smooth(0.15, -0.85, ny) * 0.7 * (1 - snout))
    c = mix(c, C["mask"], np.clip(snout * 0.95 + on_head * smooth(0.3, 0.9, ny) * 0.25, 0, 1))
    c = mix(c, C["nose"], np.maximum.reduce([tip, feet * 0.72, w_ear * 0.75, socket * 0.8]))
    c = c * (1 - 0.85 * np.maximum(inside, 0))[:, None]
    hair = (0.034 + 0.034 * smooth(0.55, -0.55, x) + 0.012 * smooth(0.2, 0.6, along)) * (1 - tip) * (1 - 0.62 * snout) * (1 - inside) * (1 - 0.8 * feet) * (1 - 0.68 * w_ear) * (1 - 0.96 * socket)

    f = np.stack([-np.ones(len(P)), -0.2 - 0.55 * smooth(0.1, 0.42, az) * (1 - on_head) + on_head * 0.12, np.zeros(len(P))], 1)
    f[:, 0] *= 1 - w_leg; f[:, 1] -= w_leg * 1.6
    f -= (f * N).sum(1, keepdims=True) * N; f /= np.maximum(np.linalg.norm(f, axis=1, keepdims=True), 1e-6)
    return c, f, hair, W
