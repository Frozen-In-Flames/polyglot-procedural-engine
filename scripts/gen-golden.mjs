// Generate golden vectors from the TypeScript canonical math (compiled).
import {execSync} from 'node:child_process';
execSync('npx tsc src/math/determinism.ts --outDir /tmp/parity-ts --module nodenext --target es2020',{stdio:'inherit'});
const m=await import('/tmp/parity-ts/determinism.js');
const out=[];const rng=new m.Pcg32(12345);
for(let i=0;i<8;i++)out.push(['pcg',i,rng.next()]);
for(const t of [0,.25,.5,.75,1])out.push(['quintic',t,m.quinticFade(t)]);
for(const x of [0,.5,1,3,-2])out.push(['sin',x,m.sinPoly(x)]);
out.push(['sdf_sphere',m.len3(1,2,3)-2]);
out.push(['dsp',m.sinPoly(6.283185307179586*440*100/48000)]);
import {writeFileSync} from 'node:fs';
writeFileSync('parity/golden-vectors.json',JSON.stringify(out,null,1)+'\n');
console.log('wrote',out.length,'vectors');
