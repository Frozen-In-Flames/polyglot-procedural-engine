import{v as U}from"./rig-jscI9EBp.js";import{A as K,B as z,D as Q,E as J,F as O,G as Z,H as tt}from"./index-CGzNdFGx.js";class pt{constructor(i="node"){this.position=U(),this.rotation=K(),this.scale=U(1,1,1),this.parent=null,this.children=[],this.components=[],this.visible=!0,this.localMatrix=z(),this.worldMatrix=z(),this.rotMat=new Float32Array(16),this.dirty=!0,this.name=i}addChild(i){var e;return(e=i.parent)==null||e.removeChild(i),i.parent=this,this.children.push(i),i.markDirty(),i}removeChild(i){const e=this.children.indexOf(i);e>=0&&(this.children.splice(e,1),i.parent=null,i.markDirty())}addComponent(i){return i.node=this,this.components.push(i),i}markDirty(){if(!this.dirty){this.dirty=!0;for(const i of this.children)i.markDirty()}}setPosition(i,e,o){return this.position[0]=i,this.position[1]=e,this.position[2]=o,this.markDirty(),this}updateWorldMatrix(i=null){this.dirty&&(Q(this.rotation,this.rotMat),J(this.position,this.rotMat,this.scale,this.localMatrix),this.dirty=!1),i?O(i,this.localMatrix,this.worldMatrix):this.worldMatrix.set(this.localMatrix);for(const e of this.children)e.updateWorldMatrix(this.worldMatrix)}update(i,e){var o;for(const s of this.components)(o=s.update)==null||o.call(s,i,e);for(const s of this.children)s.update(i,e)}traverse(i){i(this);for(const e of this.children)e.traverse(i)}}class et{constructor(i,e){this.geometry=i,this.material=e,this.node=null}}class it{constructor(i="directional"){this.kind=i,this.node=null,this.color=U(1,1,1),this.intensity=1}}class V{constructor(i=16/9){this.aspect=i,this.node=null,this.fovY=60*Math.PI/180,this.near=.05,this.far=1e3}}class gt{constructor(){this.node=null}start(){}}function W(){return{positions:[],normals:[],uvs:[],indices:[]}}function H(n,i){return{positions:new Float32Array(n.positions),normals:new Float32Array(n.normals),uvs:new Float32Array(n.uvs),indices:new Uint32Array(n.indices),generatedBy:i}}function j(n,i){const{nu:e,nv:o}=i,s=W(),t=.001,r=(a,l)=>n(a,l);for(let a=0;a<=o;a++)for(let l=0;l<=e;l++){const c=l/e,u=a/o,h=r(c,u);s.positions.push(h[0],h[1],h[2]),s.uvs.push(c,u);const v=r(Math.min(1,c+t),u),m=r(Math.max(0,c-t),u),f=r(c,Math.min(1,u+t)),p=r(c,Math.max(0,u-t)),d=[v[0]-m[0],v[1]-m[1],v[2]-m[2]],x=[f[0]-p[0],f[1]-p[1],f[2]-p[2]];let g=d[1]*x[2]-d[2]*x[1],M=d[2]*x[0]-d[0]*x[2],y=d[0]*x[1]-d[1]*x[0];const E=Math.sqrt(g*g+M*M+y*y)||1;g/=E,M/=E,y/=E,s.normals.push(g,M,y)}for(let a=0;a<o;a++)for(let l=0;l<e;l++){const c=a*(e+1)+l,u=c+1,h=c+e+1,v=h+1;s.indices.push(c,h,u,u,h,v)}return H(s,i.generatedBy??"TypeScript")}function rt(n=1,i=24,e=16,o="TypeScript"){const s=j((r,a)=>{const l=r*Math.PI*2,c=a*Math.PI;return[n*Math.sin(c)*Math.cos(l),n*Math.cos(c),n*Math.sin(c)*Math.sin(l)]},{nu:i,nv:e,generatedBy:o}),t=s.indices;for(let r=0;r<t.length;r+=3){const a=t[r+1];t[r+1]=t[r+2],t[r+2]=a}return s}function xt(n=1,i=.3,e=32,o=16,s="TypeScript"){const t=j((a,l)=>{const c=a*Math.PI*2,u=l*Math.PI*2;return[(n+i*Math.cos(u))*Math.cos(c),i*Math.sin(u),(n+i*Math.cos(u))*Math.sin(c)]},{nu:e,nv:o,generatedBy:s}),r=t.normals;for(let a=0;a<r.length;a++)r[a]=-r[a];return t}function yt(n=1,i=1,e=1,o="TypeScript"){const s=n/2,t=i/2,r=e/2,a=[{n:[1,0,0],c:[[s,-t,r],[s,-t,-r],[s,t,-r],[s,t,r]]},{n:[-1,0,0],c:[[-s,-t,-r],[-s,-t,r],[-s,t,r],[-s,t,-r]]},{n:[0,1,0],c:[[-s,t,r],[s,t,r],[s,t,-r],[-s,t,-r]]},{n:[0,-1,0],c:[[-s,-t,-r],[s,-t,-r],[s,-t,r],[-s,-t,r]]},{n:[0,0,1],c:[[-s,-t,r],[s,-t,r],[s,t,r],[-s,t,r]]},{n:[0,0,-1],c:[[s,-t,-r],[-s,-t,-r],[-s,t,-r],[s,t,-r]]}],l=W();return a.forEach((c,u)=>{for(const v of c.c)l.positions.push(v[0],v[1],v[2]),l.normals.push(c.n[0],c.n[1],c.n[2]);l.uvs.push(0,0,1,0,1,1,0,1);const h=u*4;l.indices.push(h,h+1,h+2,h,h+2,h+3)}),H(l,o)}function wt(n=600,i="TypeScript"){const e=rt(n,40,20,i),o=e.indices;for(let s=0;s<o.length;s+=3){const t=o[s+1];o[s+1]=o[s+2],o[s+2]=t}for(let s=0;s<e.normals.length;s++)e.normals[s]=-e.normals[s];return e}function ot(n){let i=n>>>0;return()=>{i|=0,i=i+1831565813|0;let e=Math.imul(i^i>>>15,1|i);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}class Mt{constructor(i,e){this.count=0,this.max=e.max,this.gravity=e.gravity??-9.8,this.drag=e.drag??0,this.restitution=e.restitution??.4,this.friction=e.friction??.7,this.pos=new Float32Array(e.max*3),this.vel=new Float32Array(e.max*3),this.life=new Float32Array(e.max),this.maxLife=new Float32Array(e.max),this.rng=ot(i)}spawn(i,e,o,s,t,r,a){if(this.count>=this.max)return!1;const l=this.count++;return this.pos[l*3]=i,this.pos[l*3+1]=e,this.pos[l*3+2]=o,this.vel[l*3]=s,this.vel[l*3+1]=t,this.vel[l*3+2]=r,this.life[l]=a,this.maxLife[l]=a,!0}burst(i,e,o,s,t,r,a,l,c){for(let u=0;u<c;u++){const h=this.rng()*Math.PI*2,v=this.rng()*s;this.spawn(i+Math.cos(h)*v,e+(this.rng()-.5)*s,o+Math.sin(h)*v,Math.cos(h)*t*this.rng(),r*(.5+this.rng()),Math.sin(h)*t*this.rng(),a*(1-l/2+this.rng()*l))}}step(i,e){const o=this.drag>0?Math.max(0,1-this.drag*i):1;let s=0;for(;s<this.count;){if(this.life[s]-=i,this.life[s]<=0){this.kill(s);continue}const t=s*3;if(this.vel[t+1]+=this.gravity*i,this.vel[t]*=o,this.vel[t+1]*=o,this.vel[t+2]*=o,this.pos[t]+=this.vel[t]*i,this.pos[t+1]+=this.vel[t+1]*i,this.pos[t+2]+=this.vel[t+2]*i,e){const r=e.heightAt(this.pos[t],this.pos[t+2]);this.pos[t+1]<r&&(this.pos[t+1]=r,this.vel[t+1]<0&&(this.vel[t+1]=-this.vel[t+1]*this.restitution,this.vel[t]*=this.friction,this.vel[t+2]*=this.friction,Math.abs(this.vel[t+1])<.35&&(this.vel[t+1]=0)))}s++}}kill(i){const e=--this.count;if(i!==e){for(let o=0;o<3;o++)this.pos[i*3+o]=this.pos[e*3+o],this.vel[i*3+o]=this.vel[e*3+o];this.life[i]=this.life[e],this.maxLife[i]=this.maxLife[e]}}lifeFrac(i){return this.maxLife[i]>0?this.life[i]/this.maxLife[i]:0}}const _=[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]],st=[[0,1,2],[0,3,1],[0,2,3],[1,3,2]],I=12,at=-1e4;function Tt(n,i="TypeScript"){const e=n*I;return{positions:new Float32Array(e*3),normals:new Float32Array(e*3),uvs:new Float32Array(e*2),indices:Uint32Array.from({length:e},(o,s)=>s),generatedBy:i,dynamic:!0,version:0,noCull:!0}}function bt(n,i,e){const o=n.positions,s=n.normals;for(let t=0;t<i.max;t++){const r=t*I*3;if(t<i.count){const a=i.pos[t*3],l=i.pos[t*3+1],c=i.pos[t*3+2],u=e*(.25+.75*i.lifeFrac(t));let h=0;for(const[v,m,f]of st){const p=_[v][0],d=_[v][1],x=_[v][2],g=_[m][0],M=_[m][1],y=_[m][2],E=_[f][0],F=_[f][1],A=_[f][2],D=g-p,w=M-d,R=y-x,C=E-p,L=F-d,T=A-x;let b=w*T-R*L,P=R*C-D*T,B=D*L-w*C;const N=Math.hypot(b,P,B)||1;b/=N,P/=N,B/=N;const q=[[p,d,x],[g,M,y],[E,F,A]];for(const[Y,X,$]of q)o[r+h*3]=a+Y*u,o[r+h*3+1]=l+X*u,o[r+h*3+2]=c+$*u,s[r+h*3]=b,s[r+h*3+1]=P,s[r+h*3+2]=B,h++}}else for(let a=0;a<I;a++)o[r+a*3]=0,o[r+a*3+1]=at,o[r+a*3+2]=0,s[r+a*3]=0,s[r+a*3+1]=1,s[r+a*3+2]=0}}const k=`
// hash + value noise (generated snippet)
float xg_hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float xg_noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(xg_hash(i), xg_hash(i + vec2(1,0)), u.x),
             mix(xg_hash(i + vec2(0,1)), xg_hash(i + vec2(1,1)), u.x), u.y);
}
`,nt=`
uniform highp vec2 uDistillSeed;
uniform highp float uDistillScale;
uniform highp float uDistillW[6];
uniform highp float uDistillBias;
uniform highp float uDistillOctaves;
// Polynomial cell hash (Hoskins-style): no transcendental functions, so the
// float64 Python reference and the TS reference agree bit-exactly and the
// float32 GPU evaluation stays close. Do not swap in a sin-hash here.
float xg_hhash(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float xg_dnoise(vec2 p){
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = xg_hhash(i);
  float b = xg_hhash(i + vec2(1.0, 0.0));
  float c = xg_hhash(i + vec2(0.0, 1.0));
  float d = xg_hhash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float xg_distill(vec2 uv){
  highp vec2 p = uv * uDistillScale + uDistillSeed;
  highp float total = 0.0;
  highp float freq = 1.0;
  for (int o = 0; o < 6; o++) {
    highp float on = step(float(o), uDistillOctaves - 1.0);
    total += on * uDistillW[o] * xg_dnoise(p * freq);
    freq *= 2.03;
  }
  return uDistillBias + total;
}
`;function Et(n){const i=n.generatedBy??"TypeScript",[e,o,s]=n.baseColor;let t="",r=`  vec3 albedo = vec3(${e.toFixed(3)}, ${o.toFixed(3)}, ${s.toFixed(3)});
`;const a={};for(const l of n.effects)switch(l){case"noise":t+=k,r+=`  albedo *= 0.75 + 0.5 * xg_noise(vUv * 24.0 + uTime * 0.05);
`;break;case"fresnel":r+=`  float fr = pow(1.0 - abs(dot(N, V)), 2.5);
`,r+=`  albedo += fr * vec3(0.35, 0.75, 1.0);
`;break;case"grid":r+=`  vec2 gp = abs(fract(vUv * 32.0) - 0.5);
`,r+=`  float gl = smoothstep(0.48, 0.5, max(gp.x, gp.y));
`,r+=`  albedo = mix(albedo, vec3(0.1, 0.9, 1.0), gl * 0.85);
`;break;case"heightRamp":r+=`  float hh = clamp(vWorldPos.y * 0.12 + 0.5, 0.0, 1.0);
`,r+=`  albedo = mix(albedo * 0.45, albedo * 1.25 + vec3(0.06, 0.05, 0.02), hh);
`;break;case"pulse":a.uTime=0,r+=`  albedo *= 0.85 + 0.15 * sin(uTime * 2.0 + vWorldPos.x * 0.8 + vWorldPos.z * 0.6);
`;break;case"distill":t+=nt,a.uDistillSeed=[0,0],a.uDistillScale=24,a.uDistillW=[0,0,0,0,0,0],a.uDistillBias=1,a.uDistillOctaves=4,r+=`  albedo *= xg_distill(vUv);
`;break;case"sky":{t+=k,r+=`  vec3 sd = normalize(vWorldPos - uCamPos);
`,r+=`  float sh = clamp(sd.y, -1.0, 1.0);
`,r+=`  albedo = mix(vec3(0.10, 0.15, 0.26), vec3(0.012, 0.035, 0.09), smoothstep(-0.08, 0.6, sh));
`,r+=`  albedo += vec3(0.10, 0.07, 0.10) * pow(1.0 - abs(sh), 6.0);
`,r+=`  vec2 sp = sd.xz / (abs(sd.y) + 0.4);
`,r+=`  vec2 cell = floor(sp * 160.0);
`,r+=`  float hstar = xg_hash(cell);
`,r+=`  float star = step(0.997, hstar);
`,r+=`  float tw = 0.55 + 0.45 * sin(uTime * 2.5 + hstar * 43.0);
`,r+=`  albedo += star * tw * smoothstep(0.03, 0.35, sh) * vec3(0.85, 0.92, 1.0);
`;break}}return{name:`proc-${n.unlit?"unlit-":""}${n.effects.join("+")||"flat"}`,helpers:t,body:r,uniforms:a,generatedBy:i,unlit:n.unlit??!1}}const lt=(n,i,e=!1)=>`
precision mediump float;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec2 vUv;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform vec3 uCamPos;
uniform float uTime;
${n}
void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
${i}
${e?"  gl_FragColor = vec4(albedo, 1.0);":`  float diff = max(dot(N, -uLightDir), 0.0);
  vec3 H = normalize(-uLightDir + V);
  float spec = pow(max(dot(N, H), 0.0), 42.0) * 0.35;
  vec3 col = albedo * (0.28 + 0.85 * diff) * uLightColor + spec * uLightColor;
  gl_FragColor = vec4(col, 1.0);`}
}
`,ct=`
precision mediump float;
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec2 aUv;
uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProj;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec2 vUv;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNormal = mat3(uModel) * aNormal;
  vUv = aUv;
  gl_Position = uProj * uView * wp;
}
`,ht=`#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProj;
out vec3 vNormal;
out vec3 vWorldPos;
out vec2 vUv;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNormal = mat3(uModel) * aNormal;
  vUv = aUv;
  gl_Position = uProj * uView * wp;
}
`,ut=`#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vWorldPos;
in vec2 vUv;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform vec3 uCamPos;
uniform float uUnlit;
layout(location = 0) out vec4 gUvDepth;
layout(location = 1) out vec4 gNormal;
layout(location = 2) out vec4 gShading;
void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  float viewDepth = length(vWorldPos - uCamPos);
  gUvDepth = vec4(vUv, viewDepth, 1.0);
  gNormal = vec4(N * 0.5 + 0.5, 1.0);
  float diff = max(dot(N, -uLightDir), 0.0);
  vec3 H = normalize(-uLightDir + V);
  float spec = pow(max(dot(N, H), 0.0), 42.0) * 0.35;
  vec3 shade = (0.28 + 0.85 * diff) * uLightColor + spec * uLightColor;
  gShading = vec4(mix(shade, vec3(1.0), uUnlit), 1.0);
}
`,S={rk3588:{id:"rk3588",label:"RK3588 ARM64 (Mali-G610) baseline",targetFps:60,frameBudgetMs:1e3/60,maxInternalWidth:1280,maxInternalHeight:720,maxDpr:1,scale:{min:.5,start:.85,max:1},maxDrawCalls:300,maxTriangles:35e4,maxParticles:2e3,shadowMapSize:512,anisotropy:2,aoSamples:2},"ryzen-mini":{id:"ryzen-mini",label:"Ryzen mini-PC class (Radeon 860M)",targetFps:60,frameBudgetMs:1e3/60,maxInternalWidth:1920,maxInternalHeight:1080,maxDpr:1.5,scale:{min:.6,start:1,max:1.25},maxDrawCalls:1e3,maxTriangles:2e6,maxParticles:12e3,shadowMapSize:2048,anisotropy:8,aoSamples:16}};function At(n={}){const i=String(n.gpuRenderer||"").toLowerCase(),e=String(n.platform||"").toLowerCase(),o=n.override;return o&&S[o]?{tier:S[o],reason:"manual override"}:/mali|rk3588|adreno|powervr|immortalis/.test(i)?{tier:S.rk3588,reason:"mobile/ARM GPU: "+n.gpuRenderer}:/radeon|ryzen|geforce|apple m|intel.*arc|rtx|gtx/.test(i)?{tier:S["ryzen-mini"],reason:"desktop-class GPU: "+n.gpuRenderer}:/arm|aarch64|android|iphone|ipad/.test(e)?{tier:S.rk3588,reason:"ARM platform: "+n.platform}:(n.cores||0)>=8&&/win|mac|linux|x86/.test(e)?{tier:S["ryzen-mini"],reason:"x86 desktop, "+n.cores+" cores"}:{tier:S.rk3588,reason:"unknown hardware: RK3588 floor by default"}}function ft(n,i,e,o,s=1){const t=Math.max(e.scale.min,Math.min(e.scale.max,o)),r=Math.min(s||1,e.maxDpr),a=Math.max(1,n)*r,l=Math.max(1,i)*r,c=Math.min(1,e.maxInternalWidth/a,e.maxInternalHeight/l),u=Math.max(160,Math.round(a*c*t)),h=Math.max(90,Math.round(l*c*t));return{width:u,height:h,scale:t,pixelRatio:u/Math.max(1,n)}}class Rt{constructor(i){this.frames=0,this.cooldown=0,this.tier=i,this.scale=i.scale.start,this.emaMs=i.frameBudgetMs}update(i){if(!Number.isFinite(i)||i<0)throw new RangeError("frameMs must be finite >= 0");const e=this.tier.frameBudgetMs,o=Math.min(i,2*e);this.emaMs+=.05*(o-this.emaMs),this.frames++,this.cooldown>0&&this.cooldown--;let s=!1;return this.frames>30&&this.cooldown===0&&(this.emaMs>e*1.08&&this.scale>this.tier.scale.min?(this.scale=Math.max(this.tier.scale.min,+(this.scale-.1).toFixed(2)),s=!0):this.emaMs<e*.72&&this.scale<this.tier.scale.max&&(this.scale=Math.min(this.tier.scale.max,+(this.scale+.05).toFixed(2)),s=!0),s&&(this.cooldown=45)),{scale:this.scale,changed:s,emaMs:this.emaMs,fps:1e3/Math.max(this.emaMs,.01)}}}function Ft(n,i={}){const e=[],o=(s,t,r)=>{t!=null&&t>r&&e.push(s+" "+t+" > budget "+r)};return o("drawCalls",i.drawCalls,n.maxDrawCalls),o("triangles",i.triangles,n.maxTriangles),o("particles",i.particles,n.maxParticles),i.fps!=null&&i.fps<n.targetFps*.9&&e.push("fps "+Math.round(i.fps)+" < 90% of target "+n.targetFps),{ok:e.length===0,violations:e}}function Pt(n){const i={override:n,cores:0,platform:"",gpuRenderer:""},e=globalThis.navigator;if(e){i.cores=e.hardwareConcurrency||0;const o=e.userAgentData;i.platform=o&&o.platform||e.platform||e.userAgent||""}try{const o=globalThis.document;if(o){const s=o.createElement("canvas"),t=s.getContext("webgl2")||s.getContext("webgl"),r=t&&t.getExtension("WEBGL_debug_renderer_info");t&&r&&(i.gpuRenderer=String(t.getParameter(r.UNMASKED_RENDERER_WEBGL)||""))}}catch{}return i}function G(n,i,e){const o=n.createShader(i);if(n.shaderSource(o,e),n.compileShader(o),!n.getShaderParameter(o,n.COMPILE_STATUS))throw new Error("Shader compile failed: "+n.getShaderInfoLog(o));return o}class _t{constructor(i){this.canvas=i,this.qualityTier=S.rk3588,this.qualityScale=S.rk3588.scale.start,this.lastDrawCalls=0,this.lastTriangles=0,this.programs=new Map,this.geometries=new WeakMap,this.viewProj=new Float32Array(16);const e=i.getContext("webgl2",{antialias:!0});if(!e)throw new Error("WebGL2 not available");this.gl=e,e.enable(e.DEPTH_TEST),e.enable(e.CULL_FACE)}setQualityBaseline(i,e,o,s){this.qualityTier=i,this.qualityScale=e,o&&s&&this.resize(o,s)}resize(i,e){const o=typeof window<"u"&&window.devicePixelRatio||1,s=ft(i,e,this.qualityTier,this.qualityScale,o);this.canvas.width=s.width,this.canvas.height=s.height}getProgram(i){let e=this.programs.get(i.name);if(e)return e;const o=this.gl,s=o.createProgram();if(o.attachShader(s,G(o,o.VERTEX_SHADER,ct)),o.attachShader(s,G(o,o.FRAGMENT_SHADER,lt(i.helpers,i.body,i.unlit??!1))),o.bindAttribLocation(s,0,"aPos"),o.bindAttribLocation(s,1,"aNormal"),o.bindAttribLocation(s,2,"aUv"),o.linkProgram(s),!o.getProgramParameter(s,o.LINK_STATUS))throw new Error("Program link failed: "+o.getProgramInfoLog(s));const t=r=>o.getUniformLocation(s,r);return e={program:s,attribs:{pos:o.getAttribLocation(s,"aPos"),normal:o.getAttribLocation(s,"aNormal"),uv:o.getAttribLocation(s,"aUv")},uniforms:{uModel:t("uModel"),uView:t("uView"),uProj:t("uProj"),uLightDir:t("uLightDir"),uLightColor:t("uLightColor"),uCamPos:t("uCamPos"),uTime:t("uTime")}},this.programs.set(i.name,e),e}getGeometry(i){let e=this.geometries.get(i);if(e)return e;const o=this.gl,s=o.createVertexArray();o.bindVertexArray(s);const t=i.dynamic?o.DYNAMIC_DRAW:o.STATIC_DRAW,r=(d,x,g)=>{const M=o.createBuffer();return o.bindBuffer(o.ARRAY_BUFFER,M),o.bufferData(o.ARRAY_BUFFER,d,t),o.enableVertexAttribArray(x),o.vertexAttribPointer(x,g,o.FLOAT,!1,0,0),M},a=r(i.positions,0,3),l=r(i.normals,1,3),c=r(i.uvs,2,2),u=o.createBuffer();o.bindBuffer(o.ELEMENT_ARRAY_BUFFER,u),o.bufferData(o.ELEMENT_ARRAY_BUFFER,i.indices,o.STATIC_DRAW),o.bindVertexArray(null);let h=0,v=0,m=0;const f=i.positions.length/3;for(let d=0;d<f;d++)h+=i.positions[d*3],v+=i.positions[d*3+1],m+=i.positions[d*3+2];h/=f,v/=f,m/=f;let p=0;for(let d=0;d<f;d++){const x=i.positions[d*3]-h,g=i.positions[d*3+1]-v,M=i.positions[d*3+2]-m,y=Math.sqrt(x*x+g*g+M*M);y>p&&(p=y)}return e={vao:s,indexCount:i.indices.length,boundRadius:p,boundCenter:[h,v,m]},i.dynamic&&(e.dynamic={posBuf:a,normBuf:l,uvBuf:c,version:i.version??0}),this.geometries.set(i,e),e}syncDynamic(i,e){const o=e.dynamic;if(!o||!i.dynamic)return;const s=i.version??0;if(s===o.version)return;const t=this.gl;t.bindBuffer(t.ARRAY_BUFFER,o.posBuf),t.bufferSubData(t.ARRAY_BUFFER,0,i.positions),t.bindBuffer(t.ARRAY_BUFFER,o.normBuf),t.bufferSubData(t.ARRAY_BUFFER,0,i.normals),t.bindBuffer(t.ARRAY_BUFFER,o.uvBuf),t.bufferSubData(t.ARRAY_BUFFER,0,i.uvs),o.version=s}collect(i){const e=[],o=[],s=[];return i.traverse(t=>{if(t.visible)for(const r of t.components)r instanceof et?e.push(r):r instanceof it?o.push(r):r instanceof V&&s.push(r)}),{meshes:e,lights:o,cameras:s}}render(i,e,o,s,t){const r=this.gl,{meshes:a,lights:l}=this.collect(i),{dir:c,color:u}=this.lighting(l),[h,v,m]=c,f=[o.worldMatrix[12],o.worldMatrix[13],o.worldMatrix[14]];this.lastDrawCalls=0,this.lastTriangles=0,r.clearColor(.02,.03,.06,1),r.enable(r.SCISSOR_TEST);for(const p of s){const[d,x,g,M]=p.viewport;r.viewport(d,x,g,M),r.scissor(d,x,g,M),r.clear(r.COLOR_BUFFER_BIT|r.DEPTH_BUFFER_BIT),O(p.proj,p.view,this.viewProj);for(const y of a){const E=this.getProgram(y.material),F=this.getGeometry(y.geometry);if(this.syncDynamic(y.geometry,F),!y.geometry.noCull&&!this.sphereInFrustum(F,y.node.worldMatrix,f))continue;r.useProgram(E.program),r.bindVertexArray(F.vao);const A=E.uniforms;r.uniformMatrix4fv(A.uModel,!1,y.node.worldMatrix),r.uniformMatrix4fv(A.uView,!1,p.view),r.uniformMatrix4fv(A.uProj,!1,p.proj),r.uniform3f(A.uLightDir,h,v,m),r.uniform3f(A.uLightColor,u[0],u[1],u[2]),r.uniform3f(A.uCamPos,f[0],f[1],f[2]),r.uniform1f(A.uTime,t);for(const[D,w]of Object.entries(y.material.uniforms)){const R=r.getUniformLocation(E.program,D);R&&(typeof w=="number"?r.uniform1f(R,w):Array.isArray(w)&&(w.length===2?r.uniform2f(R,w[0],w[1]):w.length===3?r.uniform3f(R,w[0],w[1],w[2]):w.length===4?r.uniform4f(R,w[0],w[1],w[2],w[3]):r.uniform1fv(R,w)))}r.drawElements(r.TRIANGLES,F.indexCount,r.UNSIGNED_INT,0),this.lastDrawCalls++,this.lastTriangles+=F.indexCount/3}}r.bindVertexArray(null)}lighting(i){const e=i.find(a=>a.kind==="directional");let o=-.4,s=-1,t=-.25,r=[1,1,1];if(e&&e.node){const a=e.node.worldMatrix;o=a[8],s=a[9],t=a[10];const l=1/(Math.sqrt(o*o+s*s+t*t)||1);o*=l,s*=l,t*=l,r=[e.color[0]*e.intensity,e.color[1]*e.intensity,e.color[2]*e.intensity]}return{dir:[o,s,t],color:r}}captureGBuffer(i,e,o,s){const t=this.gl;if(!t.getExtension("EXT_color_buffer_float"))throw new Error("captureGBuffer requires EXT_color_buffer_float");const r=this.canvas.width,a=this.canvas.height,{meshes:l,lights:c}=this.collect(i),{dir:u,color:h}=this.lighting(c),v=[o.worldMatrix[12],o.worldMatrix[13],o.worldMatrix[14]],m=t.createProgram(),f=(T,b)=>{const P=t.createShader(T);if(t.shaderSource(P,b),t.compileShader(P),!t.getShaderParameter(P,t.COMPILE_STATUS))throw new Error("G-buffer shader compile failed: "+t.getShaderInfoLog(P));t.attachShader(m,P)};if(f(t.VERTEX_SHADER,ht),f(t.FRAGMENT_SHADER,ut),t.linkProgram(m),!t.getProgramParameter(m,t.LINK_STATUS))throw new Error("G-buffer program link failed: "+t.getProgramInfoLog(m));const p=T=>t.getUniformLocation(m,T),d=p("uModel"),x=p("uView"),g=p("uProj"),M=p("uLightDir"),y=p("uLightColor"),E=p("uCamPos"),F=p("uUnlit"),A=t.createFramebuffer();t.bindFramebuffer(t.FRAMEBUFFER,A);const D=[];for(let T=0;T<3;T++){const b=t.createTexture();t.bindTexture(t.TEXTURE_2D,b),t.texImage2D(t.TEXTURE_2D,0,t.RGBA32F,r,a,0,t.RGBA,t.FLOAT,null),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0+T,t.TEXTURE_2D,b,0),D.push(b)}if(t.drawBuffers([t.COLOR_ATTACHMENT0,t.COLOR_ATTACHMENT1,t.COLOR_ATTACHMENT2]),t.checkFramebufferStatus(t.FRAMEBUFFER)!==t.FRAMEBUFFER_COMPLETE)throw new Error("G-buffer framebuffer incomplete");t.viewport(0,0,r,a),t.clearColor(0,0,0,0),t.clear(t.COLOR_BUFFER_BIT|t.DEPTH_BUFFER_BIT),t.useProgram(m),t.uniformMatrix4fv(x,!1,s.view),t.uniformMatrix4fv(g,!1,s.proj),t.uniform3f(M,u[0],u[1],u[2]),t.uniform3f(y,h[0],h[1],h[2]),t.uniform3f(E,v[0],v[1],v[2]);for(const T of l){const b=this.getGeometry(T.geometry);this.syncDynamic(T.geometry,b),t.bindVertexArray(b.vao),t.uniformMatrix4fv(d,!1,T.node.worldMatrix),t.uniform1f(F,T.material.unlit?1:0),t.drawElements(t.TRIANGLES,b.indexCount,t.UNSIGNED_INT,0)}const w=T=>{const b=new Float32Array(r*a*4);return t.readBuffer(T),t.readPixels(0,0,r,a,t.RGBA,t.FLOAT,b),b},R=w(t.COLOR_ATTACHMENT0),C=w(t.COLOR_ATTACHMENT1),L=w(t.COLOR_ATTACHMENT2);t.bindFramebuffer(t.FRAMEBUFFER,null),t.deleteFramebuffer(A);for(const T of D)t.deleteTexture(T);return t.deleteProgram(m),{width:r,height:a,uvDepth:R,normal:C,shading:L}}sphereInFrustum(i,e,o){const[s,t,r]=i.boundCenter,a=e[0]*s+e[4]*t+e[8]*r+e[12],l=e[1]*s+e[5]*t+e[9]*r+e[13],c=e[2]*s+e[6]*t+e[10]*r+e[14],u=Math.sqrt(e[0]*e[0]+e[1]*e[1]+e[2]*e[2]),h=Math.sqrt(e[4]*e[4]+e[5]*e[5]+e[6]*e[6]),v=Math.sqrt(e[8]*e[8]+e[9]*e[9]+e[10]*e[10]),m=i.boundRadius*Math.max(u,h,v),f=this.viewProj,p=f[0]*a+f[4]*l+f[8]*c+f[12],d=f[1]*a+f[5]*l+f[9]*c+f[13],x=f[2]*a+f[6]*l+f[10]*c+f[14],g=f[3]*a+f[7]*l+f[11]*c+f[15];if(g<=.001){const M=a-o[0],y=l-o[1],E=c-o[2];return M*M+y*y+E*E<=m*m}return p>-g-m&&p<g+m&&d>-g-m&&d<g+m&&x>-g-m&&x<g+m}}class mt{constructor(i,e,o){this.canvas=i,this.camNode=e,this.camera=o,this.mode="inline",this.raf=0,this.running=!1,this.view=new Float32Array(16),this.proj=new Float32Array(16)}onFrame(i){if(this.running)return;this.running=!0;const e=o=>{if(!this.running)return;this.raf=requestAnimationFrame(e);const s=this.canvas.width,t=this.canvas.height;this.camera.aspect=s/Math.max(1,t),Z(this.camera.fovY,this.camera.aspect,this.camera.near,this.camera.far,this.proj);const r=this.camNode.worldMatrix,a=r[12],l=r[13],c=r[14],u=-r[8],h=-r[9],v=-r[10];tt([a,l,c],[a+u,l+h,c+v],U(0,1,0),this.view);const m=[{view:this.view,proj:this.proj,viewport:[0,0,s,t]}];i(m,o/1e3)};this.raf=requestAnimationFrame(e)}async end(){this.running=!1,cancelAnimationFrame(this.raf)}}class St{constructor(i,e){if(this.camNode=i,this.camera=e,this.languageTag="TypeScript (inline)",this.supportedModes=["inline"],!(e instanceof V))throw new Error("InlineProvider needs a Camera")}async requestSession(i,e){return new mt(e,this.camNode,this.camera)}}export{V as C,St as I,it as L,et as M,Mt as P,_t as R,pt as S,Et as a,yt as b,rt as c,j as d,At as e,Pt as f,Rt as g,gt as h,Ft as i,Tt as p,wt as s,xt as t,bt as w};
