// One light for everything. Three's plain depth map, read with a
// contact-hardening filter: sharp where things touch, soft where they part.
import { Color, Data3DTexture, LinearFilter, LinearMipmapLinearFilter, Matrix4, RepeatWrapping, RGBAFormat, ShaderChunk, ShaderMaterial, Texture, UnsignedByteType, Vector3 } from "three";

const soft = /* glsl */ `
#ifndef TAPS
#define TAPS 14
#endif
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec2 vogel(int i,float n,float phi){float r=sqrt((float(i)+.5)/n),t=float(i)*2.399963+phi;return vec2(cos(t),sin(t))*r;}
float softShadow(sampler2D map,vec3 c,float bias){
  if(c.x<=0.||c.x>=1.||c.y<=0.||c.y>=1.||c.z>1.)return 1.;
  float z=c.z+bias,phi=ign(gl_FragCoord.xy)*6.2831853,sum=0.,n=0.;
  for(int i=0;i<12;i++){vec2 o=vogel(i,12.,phi);float d=textureLod(map,c.xy+o*(.08+.92*dot(o,o))*.028,0.).r;if(d<z){sum+=d;n++;}}
  if(n<.5)return 1.;
  float pen=clamp((z-sum/n)*.34,.0012,.034),lit=0.;
  for(int i=0;i<TAPS;i++)lit+=step(z,textureLod(map,c.xy+vogel(i,float(TAPS),phi+1.7)*pen,0.).r);
  lit/=float(TAPS);
  vec2 e=smoothstep(vec2(.5),vec2(.4),abs(c.xy-.5));
  return mix(1.,lit,e.x*e.y);
}`;
// The plain-depth-map version of getShadow is the last one three declares.
const chunk = ShaderChunk.shadowmap_pars_fragment;
const signature = "float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {";
const open = chunk.lastIndexOf(signature);
if (open < 0) throw new Error("three changed its shadow shader");
ShaderChunk.shadowmap_pars_fragment = chunk.slice(0, open) + soft + "\n" + signature + "\n return softShadow(shadowMap, shadowCoord.xyz/shadowCoord.w, shadowBias);\n" + chunk.slice(open + signature.length);

export const light = {
  sunDir: { value: new Vector3(0.42, 0.74, 0.56).normalize() },
  sun: { value: new Color(1, 0.94, 0.84).multiplyScalar(3.1) },
  sky: { value: new Color("#dfeee6").multiplyScalar(0.72) },
  bounce: { value: new Color("#8fb5a5").multiplyScalar(0.5) },
  shadowMap: { value: null as Texture | null },
  shadowMatrix: { value: new Matrix4() },
  time: { value: 0 },
};

/** The floor is only its shadows, so the page's own type and colour show through it. */
export const floorMaterial = () => new ShaderMaterial({
  transparent: true, depthWrite: false, defines: { TAPS: 26 }, uniforms: { ...light, ink: { value: new Color("#0c2c27") } },
  vertexShader: /* glsl */ `uniform mat4 shadowMatrix;varying vec3 vS;
    void main(){vec4 w=modelMatrix*vec4(position,1.);vS=(shadowMatrix*w).xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: soft + /* glsl */ `uniform sampler2D shadowMap;uniform vec3 ink;varying vec3 vS;
    void main(){float a=(1.-softShadow(shadowMap,vS,-.0006))*.5;a+=(ign(gl_FragCoord.xy)-.5)/200.;if(a<.004)discard;gl_FragColor=vec4(ink,a);
    #include <colorspace_fragment>
    }`,
});
/** Darkness that gathers under things. One instanced quad per object; a negative depth means round. */
export const contactMaterial = () => new ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { ink: { value: new Color("#08201c") } },
  vertexShader: /* glsl */ `attribute vec4 pad;varying vec2 vP;varying vec4 vPad;
    void main(){vPad=pad;vP=position.xz*(abs(pad.xy)+pad.z);vec4 w=instanceMatrix*vec4(vP.x,0.,vP.y,1.);gl_Position=projectionMatrix*viewMatrix*modelMatrix*w;}`,
  fragmentShader: /* glsl */ `uniform vec3 ink;varying vec2 vP;varying vec4 vPad;
    void main(){vec2 q=abs(vP)-vPad.xy+.08;float d=vPad.y<0.?length(vP)-vPad.x:length(max(q,0.))+min(max(q.x,q.y),0.)-.08;float a=exp(-max(d,0.)*4.2/vPad.z)*smoothstep(vPad.z,vPad.z*.3,d);gl_FragColor=vec4(ink,a*vPad.w);
    #include <colorspace_fragment>
    }`,
});


/** A tile of scattered strands: R is distance to the nearest one, G its luck, B its lock's. */
export function strandTexture(size = 64, cells = 10) {
  let seed = 11; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const pts = new Float32Array(cells ** 3 * 5), data = new Uint8Array(size ** 3 * 4), mod = (a: number) => ((a % cells) + cells) % cells;
  for (let i = 0; i < pts.length; i++) pts[i] = rnd();
  for (let z = 0, o = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++, o += 4) {
    const px = ((x + 0.5) / size) * cells, py = ((y + 0.5) / size) * cells, pz = ((z + 0.5) / size) * cells, ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
    let best = 9, who = 0;
    for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
      const k = (mod(ix + a) + cells * (mod(iy + b) + cells * mod(iz + c))) * 5, dx = ix + a + pts[k]! - px, dy = iy + b + pts[k + 1]! - py, dz = iz + c + pts[k + 2]! - pz, d = dx * dx + dy * dy + dz * dz;
      if (d < best) { best = d; who = k; }
    }
    data[o] = Math.min(255, Math.sqrt(best) * 230); data[o + 1] = pts[who + 3]! * 255; data[o + 2] = pts[who + 4]! * 255; data[o + 3] = 255;
  }
  const t = new Data3DTexture(data, size, size, size); t.format = RGBAFormat; t.type = UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

const furVertex = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
attribute vec4 tint,flow;
#ifdef SHELLS
attribute float layer;
#endif
uniform sampler2D shadowMap;
// Per vertex is enough for a coat, and keeps every hair's own pixel cheap.
float shade(vec3 c){if(c.x<=0.||c.x>=1.||c.y<=0.||c.y>=1.)return 1.;float n=0.;for(int i=0;i<7;i++){float t=float(i)*2.4;n+=step(c.z-.0014,textureLod(shadowMap,c.xy+vec2(cos(t),sin(t))*.0021*sqrt(float(i)),0.).r);}return n/7.;}
uniform mat4 shadowMatrix;uniform float time,wind,swell;uniform vec3 windDir,sunDir;
varying vec3 vRest,vN,vT,vW,vC;varying float vH,vAo,vLen,vLit;
void main(){
  mat4 m=getBoneMatrix(skinIndex.x)*skinWeight.x+getBoneMatrix(skinIndex.y)*skinWeight.y+getBoneMatrix(skinIndex.z)*skinWeight.z+getBoneMatrix(skinIndex.w)*skinWeight.w;
  m=modelMatrix*bindMatrixInverse*m*bindMatrix;
  vec3 p=(m*vec4(position,1.)).xyz,n=normalize(mat3(m)*normal),t=normalize(mat3(m)*flow.xyz);
  #ifdef SHELLS
  float h=layer;
  #else
  float h=0.;
  #endif
  float len=max(flow.w,0.)*.09;
  // Locks lean together, as in the path-traced groom.
  vec3 clump=vec3(sin(dot(position,vec3(17.,9.,-14.))),sin(dot(position,vec3(-11.,19.,8.))+1.),sin(dot(position,vec3(7.,-13.,20.))+2.))*.2+vec3(sin(dot(position,vec3(41.,-29.,23.))),sin(dot(position,vec3(-37.,31.,27.))),sin(dot(position,vec3(19.,43.,-35.))))*.11;
  float gust=wind*(.7+.35*sin(time*17.+position.x*9.+position.y*13.)+.22*sin(time*29.+position.z*21.+position.x*5.));
  vec3 lay=t*(1.-.45*min(wind,1.))+mat3(m)*clump+windDir*gust*1.5;
  lay-=n*min(0.,dot(lay,n));
  vec3 base=p;
  p+=(n*h*.6+lay*h*h*.92)*len*swell;
  vRest=position;vN=n;vT=normalize(lay+n*(.62-.35*h));vW=p;vC=tint.rgb*tint.rgb*vec3(.31,.40,.585);vH=h;vAo=tint.a;vLen=len;
  vLit=shade((shadowMatrix*vec4(base+n*.045,1.)).xyz);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const furFragment = /* glsl */ `
#include <common>
precision highp sampler3D;
uniform sampler3D strands;uniform vec3 sunDir,sun,sky,bounce;uniform float density,wet,water,spread;
varying vec3 vRest,vN,vT,vW,vC;varying float vH,vAo,vLen,vLit;
void main(){
  if(vW.y<water)discard;
  vec3 q=vec3(dot(vRest,vec3(.80,.52,-.30)),dot(vRest,vec3(-.60,.70,-.39)),dot(vRest,vec3(0.,.49,.87)))*density;
  // Seen edge-on a hair is still a hair: take detail from the finer screen axis.
  vec3 dx=dFdx(q),dy=dFdy(q);float foot=sqrt(min(dot(dx,dx),dot(dy,dy)));
  vec3 s=textureLod(strands,q,clamp(log2(foot*64.+1e-5)-.35,0.,3.)).rgb;float lock=texture(strands,q*.19+.37).g;
  float hairy=smoothstep(.0,.012,vLen);
  #ifdef SHELLS
  float tall=.4+.6*s.g,edge=mix(.80,.30,vH/tall)-s.r*1.11*spread;
  float a=clamp(edge/(foot*9.+.05)+.5,0.,1.)*step(vH,tall)*step(.003,vLen);
  if(a<.1)discard;
  float root=mix(.34,1.2,smoothstep(0.,.95,vH));
  #else
  float a=1.,root=mix(1.,.34,hairy);
  #endif
  vec3 N=normalize(vN),T=normalize(vT),V=normalize(cameraPosition-vW);
  float x=vRest.x,y=vRest.y,az=abs(vRest.z);
  vec3 base=vC*mix(1.,(.62+.8*s.b)*(.74+.5*lock),hairy)*root;
  base=mix(base,base*1.35+vec3(.040,.019,.006)*hairy,hairy*vH*vH*smoothstep(.72,.95,s.b));
  // One calm mouth, a philtrum, and two comma nostrils.
  float lip=1.05+.03*smoothstep(1.34,1.18,x)-.02*smoothstep(1.48,1.6,x);
  float mouth=smoothstep(.012,.003,abs(y-lip))*smoothstep(1.17,1.24,x);
  float phil=smoothstep(.008,.002,az)*smoothstep(1.53,1.56,x)*smoothstep(1.05,1.07,y)*smoothstep(1.215,1.19,y);
  base*=1.-.84*max(mouth,phil*.8);
  base*=mix(vec3(1.2,.86,.56),vec3(1.),hairy)*mix(1.,.42,wet);
  float lit=mix(vLit,1.,.06),nl=dot(N,sunDir),wrap=max(0.,(nl+.28)/1.28);wrap=mix(wrap*wrap,wrap,.35);
  float up=N.y*.5+.5,facing=max(0.,dot(N,V)),through=pow(1.-facing,2.4);
  vec3 col=base*(sun*lit*(wrap*.40+vec3(1.,.5,.26)*.05*smoothstep(-.45,.2,nl))+mix(bounce,sky,up)*vAo);
  // Hair shines along itself, not at a point: Kajiya and Kay.
  vec3 H=normalize(sunDir+V);float th=dot(T,H),shine=sqrt(max(0.,1.-th*th));
  col+=hairy*lit*sun*smoothstep(-.15,.35,nl)*(pow(shine,mix(28.,70.,wet))*mix(base*.42+vec3(.006,.004,.003),vec3(.09),wet)+pow(shine,160.)*vec3(.006,.005,.004))*(.35+s.b)*(.2+.9*vH);
  col+=(1.-hairy)*(pow(max(0.,dot(N,H)),46.)*lit*sun*.05+sky*through*.05);
  col+=hairy*through*(sun*(.2+.8*lit)*smoothstep(-.6,.5,nl)*.42+sky*.5)*(base*1.25+vec3(.013,.008,.004))*vAo*(.2+.8*vH);
  gl_FragColor=vec4(col,a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export type FurUniforms = { wind: { value: number }; windDir: { value: Vector3 }; wet: { value: number }; density: { value: number }; swell: { value: number }; water: { value: number }; spread: { value: number }; strands: { value: Data3DTexture } };
export function furMaterial(shells: boolean, own: FurUniforms) {
  const m = new ShaderMaterial({ uniforms: { ...light, ...own }, vertexShader: furVertex, fragmentShader: furFragment, defines: shells ? { SHELLS: "" } : {} });
  // Instances draw inside out, so plain blending composites them correctly.
  if (shells) m.transparent = true;
  return m;
}
export type Pad = [halfX: number, halfZ: number, spread: number, strength: number];
