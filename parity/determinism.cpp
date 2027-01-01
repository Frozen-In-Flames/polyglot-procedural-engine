#include <cstdint>
#include <cmath>
#include <cstdio>
static double sinPoly(double x){const double T=6.283185307179586;double r=x-std::round(x/T)*T;if(r>M_PI)r-=T;else if(r<-M_PI)r+=T;const double H=1.5707963267948966;if(r>H)r=M_PI-r;else if(r<-H)r=-M_PI-r;double x2=r*r;double p=1+x2*(-1.0/6+x2*(1.0/120+x2*(-1.0/5040+x2*(1.0/362880+x2*(-1.0/39916800+x2*(1.0/6227020800))))));return r*p;}
int main(){uint32_t s=12345;printf("[");bool first=true;auto sep=[&]{if(!first)printf(",");first=false;};
for(int i=0;i<8;i++){s=s*747796405u+2891336453u;uint32_t w=((s>>((s>>28)+4))^s)*277803737u;uint32_t h=(w>>22)^w;sep();printf("[\"pcg\",%d,%u]",i,h);}
double ts[]={0,.25,.5,.75,1};for(double t:ts){sep();printf("[\"quintic\",%.17g,%.17g]",t,t*t*t*(t*(6*t-15)+10));}
double xs[]={0,.5,1,3,-2};for(double x:xs){sep();printf("[\"sin\",%.17g,%.17g]",x,sinPoly(x));}
sep();printf("[\"sdf_sphere\",%.17g]",std::sqrt(1.0+4+9)-2);
sep();printf("[\"dsp\",%.17g]",sinPoly(6.283185307179586*440*100/48000));printf("]\n");}
