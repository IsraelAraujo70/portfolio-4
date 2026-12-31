import { AmbientLight, BackSide, BasicShadowMap, BoxGeometry, BufferGeometry, Color, DirectionalLight, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, NeutralToneMapping, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, Vector3, WebGLRenderer } from "three";
import { contactMaterial, floorMaterial, light, type Pad } from "./light";

const REACH = 8.5; // half the width the shadow map covers
export class Stage {
  renderer: WebGLRenderer;
  scene = new Scene();
  camera = new PerspectiveCamera(26, 1, 0.5, 80);
  sun = new DirectionalLight();
  floor: Mesh<BufferGeometry>;
  private pads: InstancedMesh; private padData = new InstancedBufferAttribute(new Float32Array(64 * 4), 4); private padCount = 0;

  software: boolean;
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    const r = this.renderer;
    const gl = r.getContext(), info = gl.getExtension("WEBGL_debug_renderer_info");
    this.software = /swiftshader|llvmpipe|software|basic render/i.test(info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "");
    r.setClearColor(0, 0); r.toneMapping = NeutralToneMapping; r.toneMappingExposure = 1.02;
    r.shadowMap.enabled = true; r.shadowMap.type = BasicShadowMap;
    const { scene, sun } = this;
    scene.environment = this.studio(); scene.environmentIntensity = 0.7;
    sun.color.setRGB(1, 0.94, 0.84); sun.intensity = 2.5; sun.castShadow = true;
    sun.shadow.mapSize.setScalar(this.software ? 1024 : 2048); sun.shadow.bias = -0.0011; sun.shadow.normalBias = 0.012;
    Object.assign(sun.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH, near: 1, far: 31 });
    scene.add(sun, sun.target, new AmbientLight(0xffffff, 0.12));
    this.floor = new Mesh(new PlaneGeometry(200, 60).rotateX(-Math.PI / 2), floorMaterial());
    this.floor.renderOrder = -2; scene.add(this.floor);
    const quad = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2); quad.setAttribute("pad", this.padData);
    this.pads = new InstancedMesh(quad, contactMaterial(), 64); this.pads.count = 0; this.pads.frustumCulled = false; this.pads.renderOrder = -1; this.pads.position.y = 0.003;
    scene.add(this.pads);
    light.shadowMatrix.value = sun.shadow.matrix;
  }
  /** Gathered shade under one object. Returns a setter so it can follow. */
  pad(...pad: Pad) {
    const i = this.padCount++, m = new Matrix4(); this.pads.count = this.padCount; this.padData.setXYZW(i, ...pad);
    return (x: number, z: number, turn = 0, strength = pad[3], y = 0) => {
      m.makeRotationY(turn).setPosition(x, y, z); this.pads.setMatrixAt(i, m); this.pads.instanceMatrix.needsUpdate = true;
      this.padData.setW(i, strength); this.padData.needsUpdate = true;
    };
  }
  /** What shiny things reflect: one big window, one soft fill, a green room. */
  private studio() {
    const room = new Scene(), box = new BoxGeometry(), gen = new PMREMGenerator(this.renderer);
    const add = (c: string, k: number, s: [number, number, number], p: [number, number, number], side?: typeof BackSide) => {
      const m = new Mesh(box, new MeshBasicMaterial({ color: new Color(c).multiplyScalar(k), ...(side ? { side } : {}) })); m.scale.set(...s); m.position.set(...p); room.add(m);
    };
    add("#a9c6ba", 0.75, [20, 12, 20], [0, 4, 0], BackSide); add("#7fa595", 0.8, [20, 0.1, 20], [0, -1.9, 0]);
    add("#fff4e2", 9, [0.2, 5, 7], [-8.5, 5.5, 1]); add("#fffaf0", 3.4, [7, 0.2, 6], [1, 9.6, 0]); add("#e9fff6", 1.6, [0.2, 3, 5], [9, 3.5, 4]);
    const t = gen.fromScene(room, 0.03).texture; gen.dispose(); return t;
  }
  aim(focus: Vector3) {
    // Snap to whole texels so soft edges don't crawl while the camera travels.
    const s = (REACH * 2) / 2048 * 16, x = Math.round(focus.x / s) * s, z = Math.round(focus.z / s) * s;
    this.sun.target.position.set(x, 0, z); this.sun.position.copy(light.sunDir.value).multiplyScalar(15).add(this.sun.target.position);
    this.floor.position.x = x;
  }
  draw() {
    this.renderer.render(this.scene, this.camera);
    const map = this.sun.shadow.map?.depthTexture ?? null;
    if (map && light.shadowMap.value !== map) { light.shadowMap.value = map; this.renderer.render(this.scene, this.camera); }
  }
}
