import json,math,sys
M=0xFFFFFFFF
def pcg(s):
 s=(s*747796405+2891336453)&M; w=((s>>((s>>28)+4))^s)&M; w=(w*277803737)&M; return (w>>22)^w,s
def sin_poly(x):
 T=6.283185307179586; r=x-round(x/T)*T
 if r>math.pi: r-=T
 elif r<-math.pi: r+=T
 H=1.5707963267948966
 if r>H: r=math.pi-r
 elif r<-H: r=-math.pi-r
 x2=r*r; p=1+x2*(-1/6+x2*(1/120+x2*(-1/5040+x2*(1/362880+x2*(-1/39916800+x2*(1/6227020800)))))); return r*p
out=[];s=12345
for i in range(8):
 h,s=pcg(s); out.append(["pcg",i,h])
for t in [0,0.25,0.5,0.75,1.0]: out.append(["quintic",t,t*t*t*(t*(6*t-15)+10)])
for x in [0,0.5,1.0,3.0,-2.0]: out.append(["sin",x,sin_poly(x)])
out.append(["sdf_sphere",math.sqrt(1+4+9)-2])
out.append(["dsp",sin_poly(6.283185307179586*440*100/48000)])
print(json.dumps(out))
