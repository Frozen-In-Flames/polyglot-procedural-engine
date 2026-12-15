import{v as C}from"./rig-jscI9EBp.js";import{A as $,B as I,D as K,E as J,F as k,G as Q,H as Z}from"./index-CGzNdFGx.js";class vt{constructor(o="node"){this.position=C(),this.rotation=$(),this.scale=C(1,1,1),this.parent=null,this.children=[],this.components=[],this.visible=!0,this.localMatrix=I(),this.worldMatrix=I(),this.rotMat=new Float32Array(16),this.dirty=!0,this.name=o}addChild(o){var i;return(i=o.parent)==null||i.removeChild(o),o.parent=this,this.children.push(o),o.markDirty(),o}removeChild(o){const i=this.children.indexOf(o);i>=0&&(this.children.splice(i,1),o.parent=null,o.markDirty())}addComponent(o){return o.node=this,this.components.push(o),o}markDirty(){if(!this.dirty){this.dirty=!0;for(const o of this.children)o.markDirty()}}setPosition(o,i,r){return this.position[0]=o,this.position[1]=i,this.position[2]=r,this.markDirty(),this}updateWorldMatrix(o=null){this.dirty&&(K(this.rotation,this.rotMat),J(this.position,this.rotMat,this.scale,this.localMatrix),this.dirty=!1),o?k(o,this.localMatrix,this.worldMatrix):this.worldMatrix.set(this.localMatrix);for(const i of this.children)i.updateWorldMatrix(this.worldMatrix)}update(o,i){var r;for(const s of this.components)(r=s.update)==null||r.call(s,o,i);for(const s of this.children)s.update(o,i)}traverse(o){o(this);for(const i of this.children)i.traverse(o)}}class tt{constructor(o,i){this.geometry=o,this.material=i,this.node=null}}class it{constructor(o="directional"){this.kind=o,this.node=null,this.color=C(1,1,1),this.intensity=1}}class G{constructor(o=16/9){this.aspect=o,this.node=null,this.fovY=60*Math.PI/180,this.near=.05,this.far=1e3}}class pt{constructor(){this.node=null}start(){}}function V(){return{positions:[],normals:[],uvs:[],indices:[]}}function j(c,o){return{positions:new Float32Array(c.positions),normals:new Float32Array(c.normals),uvs:new Float32Array(c.uvs),indices:new Uint32Array(c.indices),generatedBy:o}}function H(c,o){const{nu:i,nv:r}=o,s=V(),t=.001,e=(n,a)=>c(n,a);for(let n=0;n<=r;n++)for(let a=0;a<=i;a++){const h=a/i,f=n/r,l=e(h,f);s.positions.push(l[0],l[1],l[2]),s.uvs.push(h,f);const p=e(Math.min(1,h+t),f),m=e(Math.max(0,h-t),f),u=e(h,Math.min(1,f+t)),d=e(h,Math.max(0,f-t)),v=[p[0]-m[0],p[1]-m[1],p[2]-m[2]],x=[u[0]-d[0],u[1]-d[1],u[2]-d[2]];let g=v[1]*x[2]-v[2]*x[1],A=v[2]*x[0]-v[0]*x[2],y=v[0]*x[1]-v[1]*x[0];const T=Math.sqrt(g*g+A*A+y*y)||1;g/=T,A/=T,y/=T,s.normals.push(g,A,y)}for(let n=0;n<r;n++)for(let a=0;a<i;a++){const h=n*(i+1)+a,f=h+1,l=h+i+1,p=l+1;s.indices.push(h,l,f,f,l,p)}return j(s,o.generatedBy??"TypeScript")}function ot(c=1,o=24,i=16,r="TypeScript"){const s=H((e,n)=>{const a=e*Math.PI*2,h=n*Math.PI;return[c*Math.sin(h)*Math.cos(a),c*Math.cos(h),c*Math.sin(h)*Math.sin(a)]},{nu:o,nv:i,generatedBy:r}),t=s.indices;for(let e=0;e<t.length;e+=3){const n=t[e+1];t[e+1]=t[e+2],t[e+2]=n}return s}function dt(c=1,o=.3,i=32,r=16,s="TypeScript"){const t=H((n,a)=>{const h=n*Math.PI*2,f=a*Math.PI*2;return[(c+o*Math.cos(f))*Math.cos(h),o*Math.sin(f),(c+o*Math.cos(f))*Math.sin(h)]},{nu:i,nv:r,generatedBy:s}),e=t.normals;for(let n=0;n<e.length;n++)e[n]=-e[n];return t}function gt(c=1,o=1,i=1,r="TypeScript"){const s=c/2,t=o/2,e=i/2,n=[{n:[1,0,0],c:[[s,-t,e],[s,-t,-e],[s,t,-e],[s,t,e]]},{n:[-1,0,0],c:[[-s,-t,-e],[-s,-t,e],[-s,t,e],[-s,t,-e]]},{n:[0,1,0],c:[[-s,t,e],[s,t,e],[s,t,-e],[-s,t,-e]]},{n:[0,-1,0],c:[[-s,-t,-e],[s,-t,-e],[s,-t,e],[-s,-t,e]]},{n:[0,0,1],c:[[-s,-t,e],[s,-t,e],[s,t,e],[-s,t,e]]},{n:[0,0,-1],c:[[s,-t,-e],[-s,-t,-e],[-s,t,-e],[s,t,-e]]}],a=V();return n.forEach((h,f)=>{for(const p of h.c)a.positions.push(p[0],p[1],p[2]),a.normals.push(h.n[0],h.n[1],h.n[2]);a.uvs.push(0,0,1,0,1,1,0,1);const l=f*4;a.indices.push(l,l+1,l+2,l,l+2,l+3)}),j(a,r)}function xt(c=600,o="TypeScript"){const i=ot(c,40,20,o),r=i.indices;for(let s=0;s<r.length;s+=3){const t=r[s+1];r[s+1]=r[s+2],r[s+2]=t}for(let s=0;s<i.normals.length;s++)i.normals[s]=-i.normals[s];return i}function et(c){let o=c>>>0;return()=>{o|=0,o=o+1831565813|0;let i=Math.imul(o^o>>>15,1|o);return i=i+Math.imul(i^i>>>7,61|i)^i,((i^i>>>14)>>>0)/4294967296}}class yt{constructor(o,i){this.count=0,this.max=i.max,this.gravity=i.gravity??-9.8,this.drag=i.drag??0,this.restitution=i.restitution??.4,this.friction=i.friction??.7,this.pos=new Float32Array(i.max*3),this.vel=new Float32Array(i.max*3),this.life=new Float32Array(i.max),this.maxLife=new Float32Array(i.max),this.rng=et(o)}spawn(o,i,r,s,t,e,n){if(this.count>=this.max)return!1;const a=this.count++;return this.pos[a*3]=o,this.pos[a*3+1]=i,this.pos[a*3+2]=r,this.vel[a*3]=s,this.vel[a*3+1]=t,this.vel[a*3+2]=e,this.life[a]=n,this.maxLife[a]=n,!0}burst(o,i,r,s,t,e,n,a,h){for(let f=0;f<h;f++){const l=this.rng()*Math.PI*2,p=this.rng()*s;this.spawn(o+Math.cos(l)*p,i+(this.rng()-.5)*s,r+Math.sin(l)*p,Math.cos(l)*t*this.rng(),e*(.5+this.rng()),Math.sin(l)*t*this.rng(),n*(1-a/2+this.rng()*a))}}step(o,i){const r=this.drag>0?Math.max(0,1-this.drag*o):1;let s=0;for(;s<this.count;){if(this.life[s]-=o,this.life[s]<=0){this.kill(s);continue}const t=s*3;if(this.vel[t+1]+=this.gravity*o,this.vel[t]*=r,this.vel[t+1]*=r,this.vel[t+2]*=r,this.pos[t]+=this.vel[t]*o,this.pos[t+1]+=this.vel[t+1]*o,this.pos[t+2]+=this.vel[t+2]*o,i){const e=i.heightAt(this.pos[t],this.pos[t+2]);this.pos[t+1]<e&&(this.pos[t+1]=e,this.vel[t+1]<0&&(this.vel[t+1]=-this.vel[t+1]*this.restitution,this.vel[t]*=this.friction,this.vel[t+2]*=this.friction,Math.abs(this.vel[t+1])<.35&&(this.vel[t+1]=0)))}s++}}kill(o){const i=--this.count;if(o!==i){for(let r=0;r<3;r++)this.pos[o*3+r]=this.pos[i*3+r],this.vel[o*3+r]=this.vel[i*3+r];this.life[o]=this.life[i],this.maxLife[o]=this.maxLife[i]}}lifeFrac(o){return this.maxLife[o]>0?this.life[o]/this.maxLife[o]:0}}const _=[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]],rt=[[0,1,2],[0,3,1],[0,2,3],[1,3,2]],N=12,st=-1e4;function wt(c,o="TypeScript"){const i=c*N;return{positions:new Float32Array(i*3),normals:new Float32Array(i*3),uvs:new Float32Array(i*2),indices:Uint32Array.from({length:i},(r,s)=>s),generatedBy:o,dynamic:!0,version:0,noCull:!0}}function At(c,o,i){const r=c.positions,s=c.normals;for(let t=0;t<o.max;t++){const e=t*N*3;if(t<o.count){const n=o.pos[t*3],a=o.pos[t*3+1],h=o.pos[t*3+2],f=i*(.25+.75*o.lifeFrac(t));let l=0;for(const[p,m,u]of rt){const d=_[p][0],v=_[p][1],x=_[p][2],g=_[m][0],A=_[m][1],y=_[m][2],T=_[u][0],F=_[u][1],b=_[u][2],L=g-d,w=A-v,R=y-x,S=T-d,D=F-v,E=b-x;let M=w*E-R*D,P=R*S-L*E,U=L*D-w*S;const B=Math.hypot(M,P,U)||1;M/=B,P/=B,U/=B;const W=[[d,v,x],[g,A,y],[T,F,b]];for(const[q,Y,X]of W)r[e+l*3]=n+q*f,r[e+l*3+1]=a+Y*f,r[e+l*3+2]=h+X*f,s[e+l*3]=M,s[e+l*3+1]=P,s[e+l*3+2]=U,l++}}else for(let n=0;n<N;n++)r[e+n*3]=0,r[e+n*3+1]=st,r[e+n*3+2]=0,s[e+n*3]=0,s[e+n*3+1]=1,s[e+n*3+2]=0}}const z=`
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
`;function Et(c){const o=c.generatedBy??"TypeScript",[i,r,s]=c.baseColor;let t="",e=`  vec3 albedo = vec3(${i.toFixed(3)}, ${r.toFixed(3)}, ${s.toFixed(3)});
`;const n={};for(const a of c.effects)switch(a){case"noise":t+=z,e+=`  albedo *= 0.75 + 0.5 * xg_noise(vUv * 24.0 + uTime * 0.05);
`;break;case"fresnel":e+=`  float fr = pow(1.0 - abs(dot(N, V)), 2.5);
`,e+=`  albedo += fr * vec3(0.35, 0.75, 1.0);
`;break;case"grid":e+=`  vec2 gp = abs(fract(vUv * 32.0) - 0.5);
`,e+=`  float gl = smoothstep(0.48, 0.5, max(gp.x, gp.y));
`,e+=`  albedo = mix(albedo, vec3(0.1, 0.9, 1.0), gl * 0.85);
`;break;case"heightRamp":e+=`  float hh = clamp(vWorldPos.y * 0.12 + 0.5, 0.0, 1.0);
`,e+=`  albedo = mix(albedo * 0.45, albedo * 1.25 + vec3(0.06, 0.05, 0.02), hh);
`;break;case"pulse":n.uTime=0,e+=`  albedo *= 0.85 + 0.15 * sin(uTime * 2.0 + vWorldPos.x * 0.8 + vWorldPos.z * 0.6);
`;break;case"distill":t+=nt,n.uDistillSeed=[0,0],n.uDistillScale=24,n.uDistillW=[0,0,0,0,0,0],n.uDistillBias=1,n.uDistillOctaves=4,e+=`  albedo *= xg_distill(vUv);
`;break;case"sky":{t+=z,e+=`  vec3 sd = normalize(vWorldPos - uCamPos);
`,e+=`  float sh = clamp(sd.y, -1.0, 1.0);
`,e+=`  albedo = mix(vec3(0.10, 0.15, 0.26), vec3(0.012, 0.035, 0.09), smoothstep(-0.08, 0.6, sh));
`,e+=`  albedo += vec3(0.10, 0.07, 0.10) * pow(1.0 - abs(sh), 6.0);
`,e+=`  vec2 sp = sd.xz / (abs(sd.y) + 0.4);
`,e+=`  vec2 cell = floor(sp * 160.0);
`,e+=`  float hstar = xg_hash(cell);
`,e+=`  float star = step(0.997, hstar);
`,e+=`  float tw = 0.55 + 0.45 * sin(uTime * 2.5 + hstar * 43.0);
`,e+=`  albedo += star * tw * smoothstep(0.03, 0.35, sh) * vec3(0.85, 0.92, 1.0);
`;break}}return{name:`proc-${c.unlit?"unlit-":""}${c.effects.join("+")||"flat"}`,helpers:t,body:e,uniforms:n,generatedBy:o,unlit:c.unlit??!1}}const at=(c,o,i=!1)=>`
precision mediump float;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec2 vUv;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform vec3 uCamPos;
uniform float uTime;
${c}
void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
${o}
${i?"  gl_FragColor = vec4(albedo, 1.0);":`  float diff = max(dot(N, -uLightDir), 0.0);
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
`,lt=`#version 300 es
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
`,ht=`#version 300 es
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
`;function O(c,o,i){const r=c.createShader(o);if(c.shaderSource(r,i),c.compileShader(r),!c.getShaderParameter(r,c.COMPILE_STATUS))throw new Error("Shader compile failed: "+c.getShaderInfoLog(r));return r}class Mt{constructor(o){this.canvas=o,this.programs=new Map,this.geometries=new WeakMap,this.viewProj=new Float32Array(16);const i=o.getContext("webgl2",{antialias:!0});if(!i)throw new Error("WebGL2 not available");this.gl=i,i.enable(i.DEPTH_TEST),i.enable(i.CULL_FACE)}resize(o,i){const r=Math.min(window.devicePixelRatio||1,2);this.canvas.width=Math.floor(o*r),this.canvas.height=Math.floor(i*r)}getProgram(o){let i=this.programs.get(o.name);if(i)return i;const r=this.gl,s=r.createProgram();if(r.attachShader(s,O(r,r.VERTEX_SHADER,ct)),r.attachShader(s,O(r,r.FRAGMENT_SHADER,at(o.helpers,o.body,o.unlit??!1))),r.bindAttribLocation(s,0,"aPos"),r.bindAttribLocation(s,1,"aNormal"),r.bindAttribLocation(s,2,"aUv"),r.linkProgram(s),!r.getProgramParameter(s,r.LINK_STATUS))throw new Error("Program link failed: "+r.getProgramInfoLog(s));const t=e=>r.getUniformLocation(s,e);return i={program:s,attribs:{pos:r.getAttribLocation(s,"aPos"),normal:r.getAttribLocation(s,"aNormal"),uv:r.getAttribLocation(s,"aUv")},uniforms:{uModel:t("uModel"),uView:t("uView"),uProj:t("uProj"),uLightDir:t("uLightDir"),uLightColor:t("uLightColor"),uCamPos:t("uCamPos"),uTime:t("uTime")}},this.programs.set(o.name,i),i}getGeometry(o){let i=this.geometries.get(o);if(i)return i;const r=this.gl,s=r.createVertexArray();r.bindVertexArray(s);const t=o.dynamic?r.DYNAMIC_DRAW:r.STATIC_DRAW,e=(v,x,g)=>{const A=r.createBuffer();return r.bindBuffer(r.ARRAY_BUFFER,A),r.bufferData(r.ARRAY_BUFFER,v,t),r.enableVertexAttribArray(x),r.vertexAttribPointer(x,g,r.FLOAT,!1,0,0),A},n=e(o.positions,0,3),a=e(o.normals,1,3),h=e(o.uvs,2,2),f=r.createBuffer();r.bindBuffer(r.ELEMENT_ARRAY_BUFFER,f),r.bufferData(r.ELEMENT_ARRAY_BUFFER,o.indices,r.STATIC_DRAW),r.bindVertexArray(null);let l=0,p=0,m=0;const u=o.positions.length/3;for(let v=0;v<u;v++)l+=o.positions[v*3],p+=o.positions[v*3+1],m+=o.positions[v*3+2];l/=u,p/=u,m/=u;let d=0;for(let v=0;v<u;v++){const x=o.positions[v*3]-l,g=o.positions[v*3+1]-p,A=o.positions[v*3+2]-m,y=Math.sqrt(x*x+g*g+A*A);y>d&&(d=y)}return i={vao:s,indexCount:o.indices.length,boundRadius:d,boundCenter:[l,p,m]},o.dynamic&&(i.dynamic={posBuf:n,normBuf:a,uvBuf:h,version:o.version??0}),this.geometries.set(o,i),i}syncDynamic(o,i){const r=i.dynamic;if(!r||!o.dynamic)return;const s=o.version??0;if(s===r.version)return;const t=this.gl;t.bindBuffer(t.ARRAY_BUFFER,r.posBuf),t.bufferSubData(t.ARRAY_BUFFER,0,o.positions),t.bindBuffer(t.ARRAY_BUFFER,r.normBuf),t.bufferSubData(t.ARRAY_BUFFER,0,o.normals),t.bindBuffer(t.ARRAY_BUFFER,r.uvBuf),t.bufferSubData(t.ARRAY_BUFFER,0,o.uvs),r.version=s}collect(o){const i=[],r=[],s=[];return o.traverse(t=>{if(t.visible)for(const e of t.components)e instanceof tt?i.push(e):e instanceof it?r.push(e):e instanceof G&&s.push(e)}),{meshes:i,lights:r,cameras:s}}render(o,i,r,s,t){const e=this.gl,{meshes:n,lights:a}=this.collect(o),{dir:h,color:f}=this.lighting(a),[l,p,m]=h,u=[r.worldMatrix[12],r.worldMatrix[13],r.worldMatrix[14]];e.clearColor(.02,.03,.06,1),e.enable(e.SCISSOR_TEST);for(const d of s){const[v,x,g,A]=d.viewport;e.viewport(v,x,g,A),e.scissor(v,x,g,A),e.clear(e.COLOR_BUFFER_BIT|e.DEPTH_BUFFER_BIT),k(d.proj,d.view,this.viewProj);for(const y of n){const T=this.getProgram(y.material),F=this.getGeometry(y.geometry);if(this.syncDynamic(y.geometry,F),!y.geometry.noCull&&!this.sphereInFrustum(F,y.node.worldMatrix,u))continue;e.useProgram(T.program),e.bindVertexArray(F.vao);const b=T.uniforms;e.uniformMatrix4fv(b.uModel,!1,y.node.worldMatrix),e.uniformMatrix4fv(b.uView,!1,d.view),e.uniformMatrix4fv(b.uProj,!1,d.proj),e.uniform3f(b.uLightDir,l,p,m),e.uniform3f(b.uLightColor,f[0],f[1],f[2]),e.uniform3f(b.uCamPos,u[0],u[1],u[2]),e.uniform1f(b.uTime,t);for(const[L,w]of Object.entries(y.material.uniforms)){const R=e.getUniformLocation(T.program,L);R&&(typeof w=="number"?e.uniform1f(R,w):Array.isArray(w)&&(w.length===2?e.uniform2f(R,w[0],w[1]):w.length===3?e.uniform3f(R,w[0],w[1],w[2]):w.length===4?e.uniform4f(R,w[0],w[1],w[2],w[3]):e.uniform1fv(R,w)))}e.drawElements(e.TRIANGLES,F.indexCount,e.UNSIGNED_INT,0)}}e.bindVertexArray(null)}lighting(o){const i=o.find(n=>n.kind==="directional");let r=-.4,s=-1,t=-.25,e=[1,1,1];if(i&&i.node){const n=i.node.worldMatrix;r=n[8],s=n[9],t=n[10];const a=1/(Math.sqrt(r*r+s*s+t*t)||1);r*=a,s*=a,t*=a,e=[i.color[0]*i.intensity,i.color[1]*i.intensity,i.color[2]*i.intensity]}return{dir:[r,s,t],color:e}}captureGBuffer(o,i,r,s){const t=this.gl;if(!t.getExtension("EXT_color_buffer_float"))throw new Error("captureGBuffer requires EXT_color_buffer_float");const e=this.canvas.width,n=this.canvas.height,{meshes:a,lights:h}=this.collect(o),{dir:f,color:l}=this.lighting(h),p=[r.worldMatrix[12],r.worldMatrix[13],r.worldMatrix[14]],m=t.createProgram(),u=(E,M)=>{const P=t.createShader(E);if(t.shaderSource(P,M),t.compileShader(P),!t.getShaderParameter(P,t.COMPILE_STATUS))throw new Error("G-buffer shader compile failed: "+t.getShaderInfoLog(P));t.attachShader(m,P)};if(u(t.VERTEX_SHADER,lt),u(t.FRAGMENT_SHADER,ht),t.linkProgram(m),!t.getProgramParameter(m,t.LINK_STATUS))throw new Error("G-buffer program link failed: "+t.getProgramInfoLog(m));const d=E=>t.getUniformLocation(m,E),v=d("uModel"),x=d("uView"),g=d("uProj"),A=d("uLightDir"),y=d("uLightColor"),T=d("uCamPos"),F=d("uUnlit"),b=t.createFramebuffer();t.bindFramebuffer(t.FRAMEBUFFER,b);const L=[];for(let E=0;E<3;E++){const M=t.createTexture();t.bindTexture(t.TEXTURE_2D,M),t.texImage2D(t.TEXTURE_2D,0,t.RGBA32F,e,n,0,t.RGBA,t.FLOAT,null),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0+E,t.TEXTURE_2D,M,0),L.push(M)}if(t.drawBuffers([t.COLOR_ATTACHMENT0,t.COLOR_ATTACHMENT1,t.COLOR_ATTACHMENT2]),t.checkFramebufferStatus(t.FRAMEBUFFER)!==t.FRAMEBUFFER_COMPLETE)throw new Error("G-buffer framebuffer incomplete");t.viewport(0,0,e,n),t.clearColor(0,0,0,0),t.clear(t.COLOR_BUFFER_BIT|t.DEPTH_BUFFER_BIT),t.useProgram(m),t.uniformMatrix4fv(x,!1,s.view),t.uniformMatrix4fv(g,!1,s.proj),t.uniform3f(A,f[0],f[1],f[2]),t.uniform3f(y,l[0],l[1],l[2]),t.uniform3f(T,p[0],p[1],p[2]);for(const E of a){const M=this.getGeometry(E.geometry);this.syncDynamic(E.geometry,M),t.bindVertexArray(M.vao),t.uniformMatrix4fv(v,!1,E.node.worldMatrix),t.uniform1f(F,E.material.unlit?1:0),t.drawElements(t.TRIANGLES,M.indexCount,t.UNSIGNED_INT,0)}const w=E=>{const M=new Float32Array(e*n*4);return t.readBuffer(E),t.readPixels(0,0,e,n,t.RGBA,t.FLOAT,M),M},R=w(t.COLOR_ATTACHMENT0),S=w(t.COLOR_ATTACHMENT1),D=w(t.COLOR_ATTACHMENT2);t.bindFramebuffer(t.FRAMEBUFFER,null),t.deleteFramebuffer(b);for(const E of L)t.deleteTexture(E);return t.deleteProgram(m),{width:e,height:n,uvDepth:R,normal:S,shading:D}}sphereInFrustum(o,i,r){const[s,t,e]=o.boundCenter,n=i[0]*s+i[4]*t+i[8]*e+i[12],a=i[1]*s+i[5]*t+i[9]*e+i[13],h=i[2]*s+i[6]*t+i[10]*e+i[14],f=Math.sqrt(i[0]*i[0]+i[1]*i[1]+i[2]*i[2]),l=Math.sqrt(i[4]*i[4]+i[5]*i[5]+i[6]*i[6]),p=Math.sqrt(i[8]*i[8]+i[9]*i[9]+i[10]*i[10]),m=o.boundRadius*Math.max(f,l,p),u=this.viewProj,d=u[0]*n+u[4]*a+u[8]*h+u[12],v=u[1]*n+u[5]*a+u[9]*h+u[13],x=u[2]*n+u[6]*a+u[10]*h+u[14],g=u[3]*n+u[7]*a+u[11]*h+u[15];if(g<=.001){const A=n-r[0],y=a-r[1],T=h-r[2];return A*A+y*y+T*T<=m*m}return d>-g-m&&d<g+m&&v>-g-m&&v<g+m&&x>-g-m&&x<g+m}}class ut{constructor(o,i,r){this.canvas=o,this.camNode=i,this.camera=r,this.mode="inline",this.raf=0,this.running=!1,this.view=new Float32Array(16),this.proj=new Float32Array(16)}onFrame(o){if(this.running)return;this.running=!0;const i=r=>{if(!this.running)return;this.raf=requestAnimationFrame(i);const s=this.canvas.width,t=this.canvas.height;this.camera.aspect=s/Math.max(1,t),Q(this.camera.fovY,this.camera.aspect,this.camera.near,this.camera.far,this.proj);const e=this.camNode.worldMatrix,n=e[12],a=e[13],h=e[14],f=-e[8],l=-e[9],p=-e[10];Z([n,a,h],[n+f,a+l,h+p],C(0,1,0),this.view);const m=[{view:this.view,proj:this.proj,viewport:[0,0,s,t]}];o(m,r/1e3)};this.raf=requestAnimationFrame(i)}async end(){this.running=!1,cancelAnimationFrame(this.raf)}}class Tt{constructor(o,i){if(this.camNode=o,this.camera=i,this.languageTag="TypeScript (inline)",this.supportedModes=["inline"],!(i instanceof G))throw new Error("InlineProvider needs a Camera")}async requestSession(o,i){return new ut(i,this.camNode,this.camera)}}export{G as C,Tt as I,it as L,tt as M,yt as P,Mt as R,vt as S,Et as a,gt as b,ot as c,H as d,pt as e,wt as p,xt as s,dt as t,At as w};
