"""python sculpt.py OUT [name yaw pitch]...

Meshes the field in shape.py (surface nets, numpy only) and writes
  pingo.glb          the skinned mesh the page loads, with groom data per vertex
  <name>.glb         a dense posed skin for the path tracer, vertex coloured
  <name>.hair        the guides of its coat, read by pingo.blood
Poses are head yaw and pitch in radians.
"""
import json, struct, sys
import numpy as np
import shape

def nets(cell):
    d = shape.grid(cell); s = d < 0; n = np.array(d.shape); cells = tuple(n - 1)
    total, hits = np.zeros((*cells, 3), np.float32), np.zeros(cells, np.uint8); corner = np.indices((2, 2, 2)).reshape(3, 8).T
    cut = lambda c: tuple(slice(c[i], n[i] - 1 + c[i]) for i in range(3))
    for a in corner:
        for ax in range(3):
            if a[ax]: continue
            b = a.copy(); b[ax] = 1; da, db = d[cut(a)], d[cut(b)]; x = s[cut(a)] != s[cut(b)]
            t = np.where(x, da / np.where(x, da - db, 1), 0)
            for i in range(3): total[..., i] += np.where(x, a[i] + (t if i == ax else 0), 0)
            hits += x
    on = hits > 0; ids = np.full(cells, -1); ids[on] = np.arange(on.sum()); where = np.argwhere(on)
    P = (where + total[on] / hits[on][:, None]) * cell + shape.LO; faces = []
    for ax in range(3):
        u, v = (ax + 1) % 3, (ax + 2) % 3; e = np.eye(3, dtype=int); hi = n - 1 + 0; hi = np.array(hi); lo = np.ones(3, int); lo[ax] = 0
        box = tuple(slice(lo[i], n[i] - 1) for i in range(3)); shifted = tuple(slice(lo[i] + e[ax][i], n[i] - 1 + e[ax][i]) for i in range(3))
        q = np.argwhere(s[box] != s[shifted]) + lo; inside = s[tuple(q.T)]
        g = lambda du, dv: ids[tuple((q - e[u] * du - e[v] * dv).T)]
        quad = np.stack([g(1, 1), g(0, 1), g(0, 0), g(1, 0)], 1); quad[~inside] = quad[~inside][:, ::-1]; faces.append(quad)
    Q = np.concatenate(faces); Q = Q[(Q >= 0).all(1)]
    return shape.settle(P), np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])

def occlusion(P, N):
    open_, w = 0, 0
    for r, k in ((0.04, 1), (0.1, 0.8), (0.24, 0.55), (0.5, 0.3)):
        q = P + N * r; near = np.minimum(shape.field(q.T), np.maximum(q[:, 1], 0) * 1.0 + 0.02); open_ = open_ + k * np.clip(near / r, 0, 1); w += k
    return 0.22 + 0.78 * open_ / w

def pose(yaw, pitch):
    """Bone matrices. The page uses the same split between neck and head."""
    def turn(ry, rz):
        cy, sy, cz, sz = np.cos(ry), np.sin(ry), np.cos(rz), np.sin(rz)
        return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    local = {"neck": turn(yaw * 0.42, pitch * 0.35), "head": turn(yaw * 0.58, pitch * 0.65)}; world = {}
    for b in shape.BONES:
        m = np.eye(4); j = np.array(shape.JOINTS[b], float); m[:3, :3] = local.get(b, np.eye(3)); m[:3, 3] = j - m[:3, :3] @ j
        world[b] = world[shape.PARENT[b]] @ m if b in shape.PARENT else m
    return np.stack([world[b] for b in shape.BONES])
def skinned(M, W, P, *dirs):
    A = np.einsum("nb,bij->nij", W, M); return [np.einsum("nij,nj->ni", A[:, :3, :3], P) + A[:, :3, 3]] + [np.einsum("nij,nj->ni", A[:, :3, :3], d) for d in dirs]

def glb(path, arrays, indices, extra=None, nodes=None):
    blob, views, acc = b"", [], []
    TYPES = {np.dtype("f4"): 5126, np.dtype("u2"): 5123, np.dtype("u4"): 5125, np.dtype("u1"): 5121, np.dtype("i1"): 5120, np.dtype("i2"): 5122}
    def add(a, kind, target=None, norm=False):
        nonlocal blob; a = np.ascontiguousarray(a); row = a.dtype.itemsize * (a.shape[1] if a.ndim > 1 else 1); assert target != 34962 or row % 4 == 0, (kind, row)
        v = dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes); v.update({"target": target} if target else {}); views.append(v); blob += a.tobytes(); blob += b"\0" * (-len(blob) % 4)
        x = dict(bufferView=len(views) - 1, componentType=TYPES[a.dtype], count=len(a), type=kind)
        if norm: x["normalized"] = True
        if target == 34962 and kind == "VEC3" and not acc: x["min"], x["max"] = a.min(0).tolist(), a.max(0).tolist()
        acc.append(x); return len(acc) - 1
    kinds = {1: "SCALAR", 2: "VEC2", 3: "VEC3", 4: "VEC4"}
    attrs = {k: add(a, kinds[a.shape[1]], 34962, norm) for k, (a, norm) in arrays.items()}
    idx = add(indices.reshape(-1).astype("u2" if indices.max() < 65535 else "u4"), "SCALAR", 34963)
    doc = dict(asset=dict(version="2.0", generator="sculpt.py"), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0, name="pingo")], meshes=[dict(primitives=[dict(attributes=attrs, indices=idx)])])
    if nodes: nodes(doc, add)
    doc.update(bufferViews=views, accessors=acc, buffers=[dict(byteLength=len(blob))]); j = json.dumps(doc, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4)
    open(path, "wb").write(struct.pack("<4sIIII", b"glTF", 2, 28 + len(j) + len(blob), len(j), 0x4E4F534A) + j + struct.pack("<II", len(blob), 0x004E4942) + blob); print(path, len(arrays["POSITION"][0]), "verts", len(indices), "tris", 28 + len(j) + len(blob), "bytes")

def web(out, cell=0.0262):
    P, F = nets(cell); N = shape.normals(P); tint, flow, hair, W = shape.groom(P, N); ao = occlusion(P, N)
    top = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, top, 1); w /= w.sum(1, keepdims=True); w8 = np.round(w * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
    pad = lambda a: np.concatenate([a, np.zeros((len(a), 1))], 1); i8 = lambda a: np.round(np.clip(a, -1, 1) * 127).astype("i1")
    col = np.concatenate([np.sqrt(np.clip(tint / 0.4, 0, 1)), ao[:, None]], 1)  # the shader squares it back
    bones = shape.BONES
    def rig(doc, add):
        for b in bones:
            up = np.array(shape.JOINTS[shape.PARENT[b]]) if b in shape.PARENT else np.zeros(3); kids = [bones.index(k) + 1 for k in bones if shape.PARENT.get(k) == b]
            doc["nodes"].append(dict(name=b, translation=(np.array(shape.JOINTS[b]) - up).tolist(), **({"children": kids} if kids else {})))
        inv = np.tile(np.eye(4, dtype="f4"), (len(bones), 1, 1)); inv[:, 3, :3] = [-np.array(shape.JOINTS[b]) for b in bones]
        doc["skins"] = [dict(joints=[i + 1 for i in range(len(bones))], inverseBindMatrices=add(inv.reshape(-1, 16), "MAT4"))]; doc["nodes"][0]["skin"] = 0; doc["scenes"][0]["nodes"] = [0, 1]
    glb(f"{out}/pingo.glb", {"POSITION": (P.astype("f4"), False), "NORMAL": (N.astype("f4"), False), "_TINT": ((col * 255).round().astype("u1"), True), "_FLOW": (i8(np.concatenate([flow, (hair / 0.09)[:, None]], 1)), True),
        "JOINTS_0": (top.astype("u1"), False), "WEIGHTS_0": (w8.astype("u1"), True)}, F, nodes=rig)

def posed(out, name, yaw, pitch, guides=90000, cell=0.0115):
    P, F = nets(cell); N = shape.normals(P); tint, _, hair, W = shape.groom(P, N); M = pose(yaw, pitch); Q, NQ = skinned(M, W, P, N)
    under = np.where(hair > 0.004, 0.6, 1.0)[:, None]
    glb(f"{out}/{name}.glb", {"POSITION": (Q.astype("f4"), False), "NORMAL": (NQ.astype("f4"), False), "COLOR_0": ((tint * under).astype("f4"), False)}, F)
    r = np.random.default_rng(3); a, b, c = (P[F[:, i]] for i in range(3)); area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    # The face is what people look at: shorter hair there, so more of it.
    area *= 1 + 2.2 * shape.smooth(0.85, 1.1, P[F[:, 0], 0]); t = r.choice(len(F), guides, p=area / area.sum()); u, v = r.random((2, guides)); flip = u + v > 1; u[flip], v[flip] = 1 - u[flip], 1 - v[flip]
    R = a[t] + (b[t] - a[t]) * u[:, None] + (c[t] - a[t]) * v[:, None]; n = shape.normals(R); tint, flow, hair, W = shape.groom(R, n); keep = hair > 0.003
    R, n, tint, flow, hair, W = R[keep], n[keep], tint[keep], flow[keep], hair[keep], W[keep]; k = len(R)
    # Neighbouring locks lean together, which is what makes a coat and not a lawn.
    lean = flow + sum(np.stack([np.sin(R @ r.normal(size=3) * f + i) for i in range(3)], 1) * g for f, g in ((24, 0.17), (55, 0.09))) + r.normal(size=(k, 3)) * 0.07
    R, n, lean = skinned(M, W, R, n, lean); L = hair * r.uniform(0.7, 1.15, k) * 1.12
    # Pigment is per groom, so pick each lock's nearest of six dyes, dithered.
    dyes = np.array([[0.30, 0.142, 0.058], [0.185, 0.072, 0.026], [0.125, 0.048, 0.018], [0.095, 0.042, 0.022], [0.050, 0.027, 0.018], [0.46, 0.25, 0.10]])
    want = tint * np.exp(r.normal(size=k) * 0.16)[:, None]; gold = r.random(k) < 0.05 * (hair > 0.03); pick = np.argmin(((np.sqrt(want)[:, None] - np.sqrt(dyes)[None, :5]) ** 2).sum(2) + r.normal(size=(k, 5)) * 0.002, 1); pick[gold] = 5
    row = np.concatenate([pick[:, None], R, n, lean, L[:, None], np.clip(hair / 0.03, 0.55, 1)[:, None]], 1).astype("<f4"); row = row[np.argsort(pick, kind="stable")]
    open(f"{out}/{name}.hair", "wb").write(row.tobytes()); json.dump({"eye": [skinned(M, np.eye(13)[[2, 2]], np.array([[1.07, 1.35, 0.194], [1.07, 1.35, -0.194]]))[0].tolist()], "head": M[2].tolist()}, open(f"{out}/{name}.json", "w")); print(name, k, "guides", np.bincount(pick).tolist())

if __name__ == "__main__":
    out, rest = sys.argv[1], sys.argv[2:]
    if not rest: web(out)
    for i in range(0, len(rest), 3): posed(out, rest[i], float(rest[i + 1]), float(rest[i + 2]))
