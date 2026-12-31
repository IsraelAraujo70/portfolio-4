// node bloodshot/pack.mjs pingo.glb set.glb assets/world.bin
// Quantises both models and packs them with meshopt into the one file the page loads.
import { readFileSync, writeFileSync } from "node:fs";
import { MeshoptEncoder } from "meshoptimizer/encoder";
await MeshoptEncoder.ready;
const [pingo, set, out] = process.argv.slice(2);
const read = (path) => {
  const d = readFileSync(path), n = d.readUInt32LE(12), doc = JSON.parse(d.subarray(20, 20 + n)), bin = d.subarray(28 + n);
  const T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const get = (i) => {
    const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], C = T[a.componentType], row = N[a.type] * C.BYTES_PER_ELEMENT, stride = v.byteStride ?? row, from = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), flat = new Uint8Array(a.count * row);
    for (let k = 0; k < a.count; k++) flat.set(bin.subarray(from + k * stride, from + k * stride + row), k * row);
    return new C(flat.buffer);
  };
  return { doc, get };
};
const blobs = [], head = { meshes: [], parts: [] }; let offset = 0;
const push = (b) => { const at = offset; blobs.push(b); offset += b.length; return [at, b.length]; };
/** columns: extra per-vertex bytes after position and normal. */
function mesh(position, normal, index, columns = []) {
  const count = position.length / 3, extra = columns.reduce((s, c) => s + c.width, 0), stride = 12 + extra, lo = [0, 1, 2].map((k) => Infinity), hi = lo.map(() => -Infinity);
  for (let i = 0; i < position.length; i++) { lo[i % 3] = Math.min(lo[i % 3], position[i]); hi[i % 3] = Math.max(hi[i % 3], position[i]); }
  const size = Math.max(...hi.map((h, k) => h - lo[k])) || 1, data = new Uint8Array(count * stride), view = new DataView(data.buffer);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) { view.setUint16(i * stride + k * 2, Math.round(((position[i * 3 + k] - lo[k]) / size) * 65535), true); view.setInt8(i * stride + 8 + k, Math.round(normal[i * 3 + k] * 127)); }
    let o = i * stride + 12; for (const c of columns) { for (let k = 0; k < c.width; k++) view.setUint8(o + k, c.data[i * c.width + k] & 255); o += c.width; }
  }
  let ix = Uint32Array.from(index); const [remap, unique] = MeshoptEncoder.reorderMesh(ix, true, true), sorted = new Uint8Array(unique * stride);
  for (let i = 0; i < count; i++) if (remap[i] !== 0xffffffff) sorted.set(data.subarray(i * stride, (i + 1) * stride), remap[i] * stride);
  head.meshes.push({ count: unique, stride, lo: lo.map((v) => +v.toFixed(6)), size: +size.toFixed(6), v: push(MeshoptEncoder.encodeVertexBuffer(sorted, unique, stride)), indices: ix.length, i: push(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(ix.buffer), ix.length, 4)) });
  return head.meshes.length - 1;
}
{
  const { doc, get } = read(pingo), a = doc.meshes[0].primitives[0].attributes, bytes = (k) => new Uint8Array(get(a[k]).buffer);
  head.pingo = { mesh: mesh(get(a.POSITION), get(a.NORMAL), get(doc.meshes[0].primitives[0].indices), ["_TINT", "_FLOW", "JOINTS_0", "WEIGHTS_0"].map((k) => ({ width: 4, data: bytes(k) }))),
    bones: doc.nodes.slice(1).map((n, i) => ({ name: n.name, at: n.translation, up: doc.nodes.slice(1).findIndex((p) => p.children?.includes(i + 1)) })) };
}
{
  const { doc, get } = read(set), seen = new Map(), base = { till: 0, coin: 0, desk: 10, keys: 20, line: 30, fan: 40, screen: 40, bath: 50 };
  const finish = (m) => { const c = doc.materials[m].pbrMetallicRoughness, r = c.baseColorFactor[0]; return c.metallicFactor > 0.5 ? "steel" : r > 0.8 ? "yuzu" : r > 0.5 ? "bone" : r > 0.05 ? "green" : "ink"; };
  for (const n of doc.nodes) {
    if (!n.name || n.name === "floor") continue;
    const p = doc.meshes[n.mesh].primitives[0], pos = get(p.attributes.POSITION), key = Buffer.from(pos.buffer).toString("base64");
    if (!seen.has(key)) seen.set(key, mesh(pos, get(p.attributes.NORMAL), get(p.indices)));
    const at = n.matrix.map((v) => +v.toFixed(5)); at[12] = +(at[12] - base[n.name.split(".")[0]]).toFixed(5); head.parts.push([n.name, seen.get(key), finish(p.material), at]);
  }
}
const j = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - (j.length % 4)) % 4, 32), size = Buffer.alloc(4); size.writeUInt32LE(j.length + pad.length);
writeFileSync(out, Buffer.concat([size, j, pad, ...blobs.map((b) => Buffer.from(b))])); console.log(out, 4 + j.length + pad.length + offset, "bytes,", head.meshes.length, "meshes");
