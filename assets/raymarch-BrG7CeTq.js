const Y=1.5*Math.sqrt(3);function g(t,a){return typeof t=="number"?t:a[t.uniform]??0}function q(t,a){return a?[t[0]-a[0],t[1]-a[1],t[2]-a[2]]:t}function p(t,a,e,s){let c=s^Math.imul(t|0,374761393)^Math.imul(a|0,668265263)^Math.imul(e|0,605014474);return c=Math.imul(c^c>>>13,1274126177),c^=c>>>16,(c>>>0)/4294967296}function H(t,a,e,s){const c=Math.floor(t),r=Math.floor(a),o=Math.floor(e),i=t-c,n=a-r,l=e-o,m=A=>A*A*(3-2*A),f=m(i),x=m(n),h=m(l),v=p(c,r,o,s),w=p(c+1,r,o,s),C=p(c,r+1,o,s),_=p(c+1,r+1,o,s),S=p(c,r,o+1,s),F=p(c+1,r,o+1,s),N=p(c,r+1,o+1,s),I=p(c+1,r+1,o+1,s),D=v+(w-v)*f,O=C+(_-C)*f,z=S+(F-S)*f,B=N+(I-N)*f,L=D+(O-D)*x,V=z+(B-z)*x;return L+(V-L)*h}function j(t,a,e,s,c=4){let r=0,o=.5,i=1,n=0;for(let l=0;l<c;l++)r+=o*H(t*i,a*i,e*i,s+l*131),n+=o,o*=.5,i*=2.03;return r/n}function k(t,a){return{d:a,mat:t.mat??0}}function G(t,a){return t.d<=a.d?t:a}function X(t,a,e){const s=Math.max(1e-6,e);return Math.min(t,a)-Math.log1p(Math.exp(-s*Math.abs(t-a)))/s}function u(t,a,e={}){switch(t.kind){case"sphere":{const s=q(a,t.c),c=Math.sqrt(s[0]*s[0]+s[1]*s[1]+s[2]*s[2])-g(t.r,e);return k(t,c)}case"box":{const s=q(a,t.c),c=t.b,r=Math.abs(s[0])-c[0],o=Math.abs(s[1])-c[1],i=Math.abs(s[2])-c[2],n=Math.max(r,0),l=Math.max(o,0),m=Math.max(i,0),f=Math.sqrt(n*n+l*l+m*m)+Math.min(Math.max(r,Math.max(o,i)),0);return k(t,f)}case"roundBox":{const s=q(a,t.c),c=t.b,r=Math.abs(s[0])-c[0],o=Math.abs(s[1])-c[1],i=Math.abs(s[2])-c[2],n=Math.max(r,0),l=Math.max(o,0),m=Math.max(i,0),f=Math.sqrt(n*n+l*l+m*m)+Math.min(Math.max(r,Math.max(o,i)),0)-g(t.r,e);return k(t,f)}case"torus":{const s=q(a,t.c),c=g(t.R,e),r=g(t.r,e),o=Math.sqrt(s[0]*s[0]+s[2]*s[2])-c,i=Math.sqrt(o*o+s[1]*s[1])-r;return k(t,i)}case"capsule":{const s=[a[0]-t.a[0],a[1]-t.a[1],a[2]-t.a[2]],c=[t.b[0]-t.a[0],t.b[1]-t.a[1],t.b[2]-t.a[2]],r=c[0]*c[0]+c[1]*c[1]+c[2]*c[2];let o=r>0?(s[0]*c[0]+s[1]*c[1]+s[2]*c[2])/r:0;o=Math.min(1,Math.max(0,o));const i=[s[0]-c[0]*o,s[1]-c[1]*o,s[2]-c[2]*o],n=Math.sqrt(i[0]*i[0]+i[1]*i[1]+i[2]*i[2])-g(t.r,e);return k(t,n)}case"plane":{const s=a[0]*t.n[0]+a[1]*t.n[1]+a[2]*t.n[2]+t.h;return k(t,s)}case"union":{let s={d:1/0,mat:0};for(const c of t.children)s=G(s,u(c,a,e));return s}case"smoothUnion":{const s=Math.max(1e-6,g(t.k,e));let c={d:1/0,mat:0};for(const r of t.children){const o=u(r,a,e);if(c.d===1/0){c=o;continue}c={d:X(c.d,o.d,s),mat:c.d<=o.d?c.mat:o.mat}}return c}case"polySmin":{const s=Math.max(1e-9,g(t.k,e)),c=u(t.children[0],a,e),r=u(t.children[1],a,e),o=Math.max(s-Math.abs(c.d-r.d),0)/s;return{d:Math.min(c.d,r.d)-s/4*o*o,mat:c.d<=r.d?c.mat:r.mat}}case"subtract":{const s=u(t.a,a,e),c=u(t.b,a,e);return{d:Math.max(s.d,-c.d),mat:s.mat}}case"intersect":{let s={d:1/0,mat:0};for(const c of t.children){const r=u(c,a,e);r.d>s.d&&(s=r)}return s.d===1/0?{d:1/0,mat:0}:s}case"repeat":{const s=[a[0],a[1],a[2]];for(let c=0;c<3;c++){const r=g(t.c[c],e);r>0&&(s[c]=((a[c]+.5*r)%r+r)%r-.5*r)}return u(t.child,s,e)}case"twist":{const s=g(t.k,e),c=Math.cos(s*a[1]),r=Math.sin(s*a[1]),o=[c*a[0]-r*a[2],a[1],r*a[0]+c*a[2]];return u(t.child,o,e)}case"displace":{const s=g(t.amp,e),c=g(t.freq,e),r=j(a[0]*c,a[1]*c,a[2]*c,t.seed),o=u(t.child,a,e);return{d:o.d+s*(r-.5)*2,mat:o.mat}}case"translate":return u(t.child,q(a,t.t),e);case"rotateY":{const s=Math.cos(t.a),c=Math.sin(t.a),r=[s*a[0]-c*a[2],a[1],c*a[0]+s*a[2]];return u(t.child,r,e)}case"scale":{const s=g(t.s,e)||1,c=u(t.child,[a[0]/s,a[1]/s,a[2]/s],e);return{d:c.d*s,mat:c.mat}}case"scale3":{const s=t.s[0]||1,c=t.s[1]||1,r=t.s[2]||1,o=Math.min(s,c,r),i=u(t.child,[a[0]/s,a[1]/c,a[2]/r],e);return{d:i.d*o,mat:i.mat}}}}function d(t,a=new Set){const e=s=>{s!==void 0&&typeof s!="number"&&a.add(s.uniform)};switch(t.kind){case"sphere":e(t.r);break;case"roundBox":e(t.r);break;case"torus":e(t.R),e(t.r);break;case"capsule":e(t.r);break;case"smoothUnion":e(t.k),t.children.forEach(s=>d(s,a));break;case"polySmin":e(t.k),d(t.children[0],a),d(t.children[1],a);break;case"twist":e(t.k),d(t.child,a);break;case"displace":e(t.amp),e(t.freq),d(t.child,a);break;case"scale":e(t.s),d(t.child,a);break;case"scale3":d(t.child,a);break;case"union":case"intersect":t.children.forEach(s=>d(s,a));break;case"subtract":d(t.a,a),d(t.b,a);break;case"repeat":t.c.forEach(e),d(t.child,a);break;case"translate":d(t.child,a);break;case"rotateY":d(t.child,a);break}return a}const K=`
float sdf_smin(float a, float b, float k){
  float kk = max(k, 1e-6);
  return min(a, b) - log(1.0 + exp(-kk * abs(a - b))) / kk;
}
float sdf_hash(vec3 p){
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float sdf_vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sdf_hash(i), sdf_hash(i + vec3(1,0,0)), u.x),
                  mix(sdf_hash(i + vec3(0,1,0)), sdf_hash(i + vec3(1,1,0)), u.x), u.y),
             mix(mix(sdf_hash(i + vec3(0,0,1)), sdf_hash(i + vec3(1,0,1)), u.x),
                  mix(sdf_hash(i + vec3(0,1,1)), sdf_hash(i + vec3(1,1,1)), u.x), u.y), u.z);
}
float sdf_fbm(vec3 p){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * sdf_vnoise(p); p *= 2.03; a *= 0.5; }
  return s;
}
vec2 sdf_min2(vec2 a, vec2 b){ return a.x <= b.x ? a : b; }
vec2 sdf_max2(vec2 a, vec2 b){ return a.x >= b.x ? a : b; }
`;function R(t){return Number.isInteger(t)?t.toFixed(1):String(t)}function $(t){return typeof t=="number"?`(${R(t)})`:t.uniform}function M(t){return`vec3(${t[0]}, ${t[1]}, ${t[2]})`}function W(t){return`vec3(${$(t[0])}, ${$(t[1])}, ${$(t[2])})`}let U=0;function b(t,a){const e=`r${U++}`,s=c=>`${c.mat??0}.0`;switch(t.kind){case"sphere":{const c=t.c?`(${a} - ${M(t.c)})`:a;return{code:`vec2 ${e} = vec2(length(${c}) - ${$(t.r)}, ${s(t)});`,out:e}}case"box":{const c=t.c?`abs(${a} - ${M(t.c)}) - ${M(t.b)}`:`abs(${a}) - ${M(t.b)}`;return{code:`vec3 ${e}q = ${c};
vec2 ${e} = vec2(length(max(${e}q, 0.0)) + min(max(${e}q.x, max(${e}q.y, ${e}q.z)), 0.0), ${s(t)});`,out:e}}case"roundBox":{const c=t.c?`abs(${a} - ${M(t.c)}) - ${M(t.b)}`:`abs(${a}) - ${M(t.b)}`;return{code:`vec3 ${e}q = ${c};
vec2 ${e} = vec2(length(max(${e}q, 0.0)) + min(max(${e}q.x, max(${e}q.y, ${e}q.z)), 0.0) - ${$(t.r)}, ${s(t)});`,out:e}}case"torus":{const c=t.c?`(${a} - ${M(t.c)})`:a;return{code:`vec2 ${e}x = vec2(length(${c}.xz) - ${$(t.R)}, ${c}.y);
vec2 ${e} = vec2(length(${e}x) - ${$(t.r)}, ${s(t)});`,out:e}}case"capsule":{const c=M(t.a),r=M(t.b);return{code:`vec3 ${e}pa = ${a} - ${c};
vec3 ${e}ba = ${r} - ${c};
float ${e}h = clamp(dot(${e}pa, ${e}ba) / max(dot(${e}ba, ${e}ba), 1e-8), 0.0, 1.0);
vec2 ${e} = vec2(length(${e}pa - ${e}ba * ${e}h) - ${$(t.r)}, ${s(t)});`,out:e}}case"plane":{const c=M(t.n);return{code:`vec2 ${e} = vec2(dot(${a}, ${c}) + (${R(t.h)}), ${s(t)});`,out:e}}case"union":{const c=t.children.map(i=>b(i,a)),r=c.map(i=>i.code).join(`
`),o=c.map(i=>i.out).reduce((i,n)=>`sdf_min2(${i}, ${n})`);return{code:`${r}
vec2 ${e} = ${o};`,out:e}}case"smoothUnion":{const c=t.children.map(n=>b(n,a)),r=c.map(n=>n.code).join(`
`),o=$(t.k);let i=c[0].out;for(let n=1;n<c.length;n++){const l=c[n].out;i=`vec2(sdf_smin(${i}.x, ${l}.x, ${o}), ${i}.x <= ${l}.x ? ${i}.y : ${l}.y)`}return{code:`${r}
vec2 ${e} = ${i};`,out:e}}case"subtract":{const c=b(t.a,a),r=b(t.b,a);return{code:`${c.code}
${r.code}
vec2 ${e} = vec2(max(${c.out}.x, -${r.out}.x), ${c.out}.y);`,out:e}}case"polySmin":{const c=b(t.children[0],a),r=b(t.children[1],a),o=$(t.k);return{code:`${c.code+`
`+r.code}
float ${e}h = max(${o} - abs(${c.out}.x - ${r.out}.x), 0.0) / ${o};
vec2 ${e} = vec2(min(${c.out}.x, ${r.out}.x) - (${o} / 4.0) * ${e}h * ${e}h, ${c.out}.x <= ${r.out}.x ? ${c.out}.y : ${r.out}.y);`,out:e}}case"intersect":{const c=t.children.map(i=>b(i,a)),r=c.map(i=>i.code).join(`
`),o=c.map(i=>i.out).reduce((i,n)=>`sdf_max2(${i}, ${n})`);return{code:`${r}
vec2 ${e} = ${o};`,out:e}}case"repeat":{const c=W(t.c),r=`${e}qp`,o=b(t.child,r);return{code:`vec3 ${r} = ${a};
${[0,1,2].map(i=>`if (${c}[${i}] > 0.0) ${r}[${i}] = mod(${r}[${i}] + 0.5 * ${c}[${i}], ${c}[${i}]) - 0.5 * ${c}[${i}];`).join(`
`)}
${o.code}
vec2 ${e} = ${o.out};`,out:e}}case"twist":{const c=`${e}qp`,r=b(t.child,c);return{code:`float ${e}c = cos(${$(t.k)} * ${a}.y);
float ${e}s = sin(${$(t.k)} * ${a}.y);
vec3 ${c} = vec3(${e}c * ${a}.x - ${e}s * ${a}.z, ${a}.y, ${e}s * ${a}.x + ${e}c * ${a}.z);
${r.code}
vec2 ${e} = ${r.out};`,out:e}}case"displace":{const c=b(t.child,a);return{code:`${c.code}
vec2 ${e} = vec2(${c.out}.x + ${$(t.amp)} * (sdf_fbm(${a} * ${$(t.freq)} + ${t.seed}.0) - 0.5) * 2.0, ${c.out}.y);`,out:e}}case"translate":{const c=b(t.child,`(${a} - ${M(t.t)})`);return{code:c.code+`
vec2 ${e} = ${c.out};`,out:e}}case"rotateY":{const c=`${e}qp`,r=b(t.child,c),o=R(t.a);return{code:`vec3 ${c} = vec3(cos(${o}) * ${a}.x - sin(${o}) * ${a}.z, ${a}.y, sin(${o}) * ${a}.x + cos(${o}) * ${a}.z);
${r.code}
vec2 ${e} = ${r.out};`,out:e}}case"scale":{const c=b(t.child,`(${a} / ${$(t.s)})`);return{code:`${c.code}
vec2 ${e} = vec2(${c.out}.x * ${$(t.s)}, ${c.out}.y);`,out:e}}case"scale3":{const c=`vec3(${t.s[0].toFixed(6)}, ${t.s[1].toFixed(6)}, ${t.s[2].toFixed(6)})`,r=Math.min(t.s[0]||1,t.s[1]||1,t.s[2]||1).toFixed(6),o=b(t.child,`(${a} / ${c})`);return{code:`${o.code}
vec2 ${e} = vec2(${o.out}.x * ${r}, ${o.out}.y);`,out:e}}}}function Z(t){U=0;const a=[...d(t)].sort(),e=a.map(r=>`uniform float ${r};`).join(`
`),s=b(t,"p");return{glsl:`${K}
${e}
vec2 map(vec3 p){
${s.code}
return ${s.out};
}`,uniforms:a}}const J=.85;function y(t,a={},e={}){const s=e.extent??8;switch(t.kind){case"sphere":case"box":case"roundBox":case"torus":case"capsule":case"plane":return 1;case"union":case"intersect":case"smoothUnion":case"polySmin":{let c=0;for(const r of t.children){const o=y(r,a,e);if(!Number.isFinite(o))return NaN;c=Math.max(c,o)}return c}case"subtract":{const c=y(t.a,a,e),r=y(t.b,a,e);return!Number.isFinite(c)||!Number.isFinite(r)?NaN:Math.max(c,r)}case"translate":return y(t.child,a,e);case"rotateY":return y(t.child,a,e);case"scale":return y(t.child,a,e);case"scale3":return y(t.child,a,e);case"repeat":return y(t.child,a,e);case"twist":{const c=y(t.child,a,e);if(!Number.isFinite(c))return NaN;const r=Math.abs(g(t.k,a));return c*(1+r*s)}case"displace":{const c=y(t.child,a,e);if(!Number.isFinite(c))return NaN;const r=Math.abs(g(t.amp,a)),o=Math.abs(g(t.freq,a)),i=1.875;let n=0;for(let l=0;l<4;l++)n+=.5**l/i*2.03**l;return c+r*2*Y*o*n}default:return NaN}}const Q=.001,E=100,tt=128;function nt(t,a,e,s={},c={}){const r=Math.hypot(e[0],e[1],e[2]);if(Math.abs(r-1)>1e-6)throw new Error(`marchRay: ray direction must be unit length, got |d| = ${r}`);const o=c.maxSteps??tt,i=c.maxDist??E,n=c.eps??Q,l=c.lipschitz??y(t,s,{extent:c.extent}),f=Number.isFinite(l)&&l>0?Math.min(1,1/l):J;let x=c.omega??c.stepScale??f;!c.allowUnsafeOmega&&x>f&&(console.warn(`[sdf] omega ${x} exceeds 1/L = ${f.toFixed(4)}; clamped (pass allowUnsafeOmega to opt in to tunneling risk)`),x=f);let h=0;for(let w=0;w<o;w++){const C=c.pixelAngle!=null?Math.max(n,h*c.pixelAngle):n,_=[a[0]+e[0]*h,a[1]+e[1]*h,a[2]+e[2]*h],S=u(t,_,s);if(S.d<C){const F=c.normals===!1?null:at(t,_,s);return{hit:!0,dist:h,mat:S.mat,pos:_,normal:F,steps:w+1}}if(h+=S.d*x,h>i)break}const v=[a[0]+e[0]*h,a[1]+e[1]*h,a[2]+e[2]*h];return{hit:!1,dist:h,mat:0,pos:v,normal:null,steps:o}}function at(t,a,e={},s=1e-4){const c=s,r=u(t,[a[0]+c,a[1],a[2]],e).d-u(t,[a[0]-c,a[1],a[2]],e).d,o=u(t,[a[0],a[1]+c,a[2]],e).d-u(t,[a[0],a[1]-c,a[2]],e).d,i=u(t,[a[0],a[1],a[2]+c],e).d-u(t,[a[0],a[1],a[2]-c],e).d,n=[r,o,i],l=Math.sqrt(n[0]*n[0]+n[1]*n[1]+n[2]*n[2])||1;return[n[0]/l,n[1]/l,n[2]/l]}const et=96,ct=.001,st=100;function rt(t){const a=[t.target[0]-t.pos[0],t.target[1]-t.pos[1],t.target[2]-t.pos[2]],e=Math.sqrt(a[0]*a[0]+a[1]*a[1]+a[2]*a[2])||1,s=[a[0]/e,a[1]/e,a[2]/e],c=[0,1,0];let r=s[1]*c[2]-s[2]*c[1],o=s[2]*c[0]-s[0]*c[2],i=s[0]*c[1]-s[1]*c[0];const n=Math.sqrt(r*r+o*o+i*i)||1,l=[r/n,o/n,i/n],m=l[1]*s[2]-l[2]*s[1],f=l[2]*s[0]-l[0]*s[2],x=l[0]*s[1]-l[1]*s[0];return{fwd:s,right:l,up:[m,f,x]}}function ot(t,a,e={}){const s=e.steps??et,c=e.maxDist??st,r=e.eps??ct,o=e.skyTop??[.12,.2,.35],i=e.skyBottom??[.02,.03,.06],n=a.filter(m=>!t.includes(`uniform float ${m};`)).map(m=>`uniform float ${m};`).join(`
`),l=m=>Number.isInteger(m)?m.toFixed(1):String(m);return`#version 300 es
precision highp float;
out vec4 outColor;
uniform vec2 uResolution;
uniform vec3 uCamPos;
uniform vec3 uCamFwd;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uTanFov;
uniform float uAspect;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform float uStepScale;
uniform float uFoveate;
uniform vec3 uMatColor[8];
uniform float uMatSpec[8];
uniform int uDebug;
${n}
${t}

vec3 sdfNormal(vec3 p){
  const float e = ${l(r)};
  float dx = map(p + vec3(e, 0.0, 0.0)).x - map(p - vec3(e, 0.0, 0.0)).x;
  float dy = map(p + vec3(0.0, e, 0.0)).x - map(p - vec3(0.0, e, 0.0)).x;
  float dz = map(p + vec3(0.0, 0.0, e)).x - map(p - vec3(0.0, 0.0, e)).x;
  return normalize(vec3(dx, dy, dz));
}

float softShadow(vec3 ro, vec3 rd, float mint, float maxt, float k){
  // Penumbra form: s = clamp(min_i (k f(p + t_i l) / t_i), 0, 1).
  // Larger k = harder edges. Smooth in the field, so finite differences
  // stay well-behaved if shadows ever enter a solve loop.
  float res = 1.0;
  float t = mint;
  for (int i = 0; i < 24; i++){
    float h = map(ro + rd * t).x;
    if (h < 0.001) return 0.0;
    res = min(res, k * h / t);
    t += h;
    if (t > maxt) break;
  }
  return clamp(res, 0.0, 1.0);
}

float ambientOcclusion(vec3 p, vec3 n){
  // AO = clamp(1 - k sum_i 2^{-i} (h_i - f(p + h_i n)), 0, 1, with k = 2.
  // Each tap compares the sample height h_i against the field value along
  // the normal; occluded taps (f < h_i) accumulate with halving weight.
  float occ = 0.0;
  float w = 1.0;
  for (int i = 0; i < 5; i++){
    float h = 0.01 + 0.14 * float(i);
    float d = map(p + n * h).x;
    occ += w * (h - d);
    w *= 0.5;
  }
  return clamp(1.0 - 2.0 * occ, 0.0, 1.0);
}

vec2 raymarch(vec3 ro, vec3 rd, int budget){
  float t = 0.0;
  float m = 0.0;
  for (int i = 0; i < ${s}; i++){
    if (i >= budget) break;
    vec3 p = ro + rd * t;
    vec2 h = map(p);
    if (h.x < ${l(r)}) return vec2(t, h.y);
    t += h.x * uStepScale;
    m = h.y;
    if (t > ${l(c)}) break;
  }
  return vec2(-1.0, m);
}

int foveaBudget(vec2 frag){
  // N_steps(e) = N_0 / (1 + e/e_2), e_2 = 2.3 deg. Full budget in the
  // fovea, fewer steps peripherally: math-side XR cost control.
  if (uFoveate < 0.5) return ${s};
  vec2 c = (frag - 0.5 * uResolution) / uResolution.y;
  float eDeg = atan(length(c) * uTanFov) * 57.29578;
  return int(float(${s}) / (1.0 + eDeg / 2.3));
}

void main(){
  vec2 uv = (gl_FragCoord.xy * 2.0 - uResolution) / uResolution.y;
  vec3 rd = normalize(uv.x * uCamRight + uv.y * uCamUp + (1.0 / uTanFov) * uCamFwd);
  vec3 ro = uCamPos;
  vec2 res = raymarch(ro, rd, foveaBudget(gl_FragCoord.xy));
  vec3 col;
  if (res.x > 0.0){
    vec3 p = ro + rd * res.x;
    vec3 n = sdfNormal(p);
    if (uDebug == 1){
      float d = clamp(res.x / 40.0, 0.0, 1.0);
      col = vec3(d);
    } else if (uDebug == 2){
      col = n * 0.5 + 0.5;
    } else {
    int mi = int(res.y + 0.5);
    vec3 albedo = uMatColor[mi];
    float specAmt = uMatSpec[mi];
    vec3 l = normalize(uLightDir);
    float dif = max(dot(n, l), 0.0);
    float sh = softShadow(p + n * 0.02, l, 0.02, 24.0, 8.0);
    float ao = ambientOcclusion(p, n);
    vec3 h = normalize(l - rd);
    float spec = pow(max(dot(n, h), 0.0), 48.0) * specAmt;
    vec3 skyAmb = mix(vec3(${i[0]}, ${i[1]}, ${i[2]}),
                      vec3(${o[0]}, ${o[1]}, ${o[2]}), n.y * 0.5 + 0.5);
    col = albedo * (skyAmb * 0.6 * ao + uLightColor * dif * sh) + uLightColor * spec * sh;
    float fog = 1.0 - exp(-0.008 * res.x);
    col = mix(col, vec3(${o[0]}, ${o[1]}, ${o[2]}) * 0.5, fog);
    }
  } else {
    float t = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
    col = mix(vec3(${i[0]}, ${i[1]}, ${i[2]}),
              vec3(${o[0]}, ${o[1]}, ${o[2]}), t);
    float sun = pow(max(dot(rd, normalize(uLightDir)), 0.0), 600.0);
    col += uLightColor * sun * 2.0;
  }
  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  outColor = vec4(col, 1.0);
}
`}const it=`#version 300 es
layout(location = 0) in vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }
`;function T(t,a,e){const s=t.createShader(a);if(t.shaderSource(s,e),t.compileShader(s),!t.getShaderParameter(s,t.COMPILE_STATUS))throw new Error("Raymarch shader compile failed: "+t.getShaderInfoLog(s));return s}const P=[{color:[.55,.5,.45],spec:.1},{color:[.45,.36,.28],spec:.15},{color:[.5,.42,.38],spec:.3},{color:[.36,.44,.5],spec:.5},{color:[.4,.4,.42],spec:.2},{color:[.55,.5,.45],spec:.1},{color:[.55,.5,.45],spec:.1},{color:[.55,.5,.45],spec:.1}];class lt{constructor(a){this.canvas=a,this.program=null,this.uniCache=new Map,this.vao=null,this.sdfUniformNames=[],this.uniforms={},this.materials=P,this.lightDir=[.5,.8,.3],this.lightColor=[1,.95,.88],this.stepScale=.85,this.omegaCap=1,this.unsafeOmega=!1,this.root=null,this.foveate=!1,this.debugMode=0;const e=a.getContext("webgl2",{antialias:!1});if(!e)throw new Error("WebGL2 not available for the raymarch renderer");this.gl=e}setScene(a,e={}){const s=this.gl,{glsl:c,uniforms:r}=Z(a);this.sdfUniformNames=r,this.stepScale=e.stepScale??.85,this.root=a,this.updateOmegaCap();const o=ot(c,r,e),i=s.createProgram();if(s.attachShader(i,T(s,s.VERTEX_SHADER,it)),s.attachShader(i,T(s,s.FRAGMENT_SHADER,o)),s.linkProgram(i),!s.getProgramParameter(i,s.LINK_STATUS))throw new Error("Raymarch program link failed: "+s.getProgramInfoLog(i));if(this.program&&s.deleteProgram(this.program),this.program=i,this.uniCache.clear(),!this.vao){this.vao=s.createVertexArray(),s.bindVertexArray(this.vao);const n=s.createBuffer();s.bindBuffer(s.ARRAY_BUFFER,n),s.bufferData(s.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),s.STATIC_DRAW),s.enableVertexAttribArray(0),s.vertexAttribPointer(0,2,s.FLOAT,!1,0,0)}}setUniforms(a){Object.assign(this.uniforms,a),this.updateOmegaCap()}setMaterials(a){this.materials=a}setLight(a,e){this.lightDir=a,this.lightColor=e}setStepScale(a){const e=this.unsafeOmega?a:Math.min(a,this.omegaCap);e!==a&&console.warn(`[raymarch] step scale ${a} exceeds 1/L = ${this.omegaCap.toFixed(4)}; clamped`),this.stepScale=Math.min(1,Math.max(.1,e))}setUnsafeOmega(a){this.unsafeOmega=a}setFoveation(a){this.foveate=a}updateOmegaCap(){if(!this.root)return;const a=y(this.root,this.uniforms);this.omegaCap=Number.isFinite(a)&&a>0?Math.min(1,1/a):.85,!this.unsafeOmega&&this.stepScale>this.omegaCap&&(this.stepScale=this.omegaCap)}setDebug(a){this.debugMode=a}uni(a){let e=this.uniCache.get(a);return e===void 0&&(e=this.gl.getUniformLocation(this.program,a),this.uniCache.set(a,e)),e??null}resize(a,e){const s=Math.min(window.devicePixelRatio||1,2);this.canvas.width=Math.floor(a*s),this.canvas.height=Math.floor(e*s)}render(a){const e=this.gl;if(!this.program)throw new Error("setScene() before render()");e.viewport(0,0,this.canvas.width,this.canvas.height),e.useProgram(this.program),e.bindVertexArray(this.vao);const{fwd:s,right:c,up:r}=rt(a),o=Math.tan(a.fovY/2),i=(h,v)=>e.uniform3f(this.uni(h),v[0],v[1],v[2]),n=(h,v)=>e.uniform1f(this.uni(h),v);e.uniform2f(this.uni("uResolution"),this.canvas.width,this.canvas.height),i("uCamPos",a.pos),i("uCamFwd",s),i("uCamRight",c),i("uCamUp",r),n("uTanFov",o),n("uAspect",a.aspect);const l=this.lightDir,m=Math.sqrt(l[0]*l[0]+l[1]*l[1]+l[2]*l[2])||1;i("uLightDir",[l[0]/m,l[1]/m,l[2]/m]),i("uLightColor",this.lightColor);const f=new Float32Array(24),x=new Float32Array(8);for(let h=0;h<8;h++){const v=this.materials[h]??P[0];f[h*3]=v.color[0],f[h*3+1]=v.color[1],f[h*3+2]=v.color[2],x[h]=v.spec}e.uniform3fv(this.uni("uMatColor"),f),e.uniform1fv(this.uni("uMatSpec"),x),e.uniform1i(this.uni("uDebug"),this.debugMode),n("uStepScale",this.stepScale),n("uFoveate",this.foveate?1:0);for(const h of this.sdfUniformNames)n(h,this.uniforms[h]??0);e.drawArrays(e.TRIANGLES,0,3)}}export{lt as R,rt as c,p as h,nt as m,H as v};
