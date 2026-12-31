// Unpacks assets/world.bin (see bloodshot/pack.mjs) into three.js geometry.
import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, Matrix4 } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import url from "./assets/world.bin?url";

export type Finish = "bone" | "ink" | "yuzu" | "steel" | "green";
type Packed = { count: number; stride: number; lo: [number, number, number]; size: number; v: [number, number]; indices: number; i: [number, number] };
type Head = { meshes: Packed[]; parts: [string, number, Finish, number[]][]; pingo: { mesh: number; bones: Joint[] } };
export type Joint = { name: string; at: [number, number, number]; up: number };
export type Part = { name: string; geometry: BufferGeometry; finish: Finish; at: Matrix4 };
export type Models = { pingo: { geometry: BufferGeometry; bones: Joint[] }; parts: Part[] };

export async function loadModels(): Promise<Models> {
  const [file] = await Promise.all([fetch(url).then((r) => { if (!r.ok) throw new Error(`models: ${r.status}`); return r.arrayBuffer(); }), MeshoptDecoder.ready]);
  const n = new DataView(file).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n))) as Head, at = (s: [number, number]) => new Uint8Array(file, 4 + n + s[0], s[1]);
  const built = head.meshes.map((m, k) => {
    const g = new BufferGeometry(), raw = new Uint8Array(m.count * m.stride), index = new Uint8Array(m.indices * 4);
    MeshoptDecoder.decodeVertexBuffer(raw, m.count, m.stride, at(m.v)); MeshoptDecoder.decodeIndexBuffer(index, m.indices, 4, at(m.i));
    const view = new DataView(raw.buffer), p = new Float32Array(m.count * 3);
    for (let i = 0; i < m.count; i++) for (let a = 0; a < 3; a++) p[i * 3 + a] = m.lo[a]! + (view.getUint16(i * m.stride + a * 2, true) / 65535) * m.size;
    g.setAttribute("position", new BufferAttribute(p, 3));
    const signed = new InterleavedBuffer(new Int8Array(raw.buffer), m.stride), plain = new InterleavedBuffer(raw, m.stride);
    g.setAttribute("normal", new InterleavedBufferAttribute(signed, 3, 8, true));
    if (k === head.pingo.mesh) {
      g.setAttribute("tint", new InterleavedBufferAttribute(plain, 4, 12, true)); g.setAttribute("flow", new InterleavedBufferAttribute(signed, 4, 16, true));
      g.setAttribute("skinIndex", new InterleavedBufferAttribute(plain, 4, 20)); g.setAttribute("skinWeight", new InterleavedBufferAttribute(plain, 4, 24, true));
    }
    g.setIndex(new BufferAttribute(m.count < 65536 ? Uint16Array.from(new Uint32Array(index.buffer)) : new Uint32Array(index.buffer), 1));
    return g;
  });
  return { pingo: { geometry: built[head.pingo.mesh]!, bones: head.pingo.bones }, parts: head.parts.map(([name, mesh, finish, m]) => ({ name, geometry: built[mesh]!, finish, at: new Matrix4().fromArray(m) })) };
}
