// Electroencephalography (EEG) and electromyography (EMG) ingestion.
// Canonical units: microvolts (uV), sampling rate in Hz, named channels
// (10-20 labels such as TP9 AF7 AF8 TP10, or muscle sites such as
// flexor carpi radialis). Feature extraction only: no medical
// diagnosis, no mind reading claim. Raw biosignals are sensitive user
// data and stay local unless the user exports them explicitly.
export type BiosignalKind='eeg'|'emg';
export interface BiosignalChannel{name:string;kind:BiosignalKind;samples:Float32Array}
export interface BiosignalRecording{source:string;samplingRateHz:number;channels:BiosignalChannel[]}
export interface EegBandPower{delta:number;theta:number;alpha:number;beta:number;gamma:number;relative:Record<string,number>}
export interface ChannelFeatures{name:string;kind:BiosignalKind;rmsUv:number;meanAbsoluteUv:number;peakToPeakUv:number;zeroCrossingRate:number;artifact:boolean;bands?:EegBandPower}
export interface BiosignalControl{relaxation:number;focus:number;contraction:number;trigger:boolean}
function fft(re:Float64Array,im:Float64Array){const n=re.length;for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
 for(let len=2;len<=n;len<<=1){const ang=-2*Math.PI/len;for(let i=0;i<n;i+=len)for(let k=0;k<len/2;k++){const wr=Math.cos(ang*k),wi=Math.sin(ang*k);const ur=re[i+k],ui=im[i+k];const vr=re[i+k+len/2]*wr-im[i+k+len/2]*wi,vi=re[i+k+len/2]*wi+im[i+k+len/2]*wr;re[i+k]=ur+vr;im[i+k]=ui+vi;re[i+k+len/2]=ur-vr;im[i+k+len/2]=ui-vi}}}
export function bandPower(samples:ArrayLike<number>,samplingRateHz:number):EegBandPower{
 let n=1;while(n*2<=samples.length)n*=2;const re=new Float64Array(n),im=new Float64Array(n);const mean=Array.from(samples).reduce((a,b)=>a+b,0)/samples.length;
 for(let i=0;i<n;i++)re[i]=(samples[i]-mean)*(0.5-0.5*Math.cos(2*Math.PI*i/(n-1)));fft(re,im);
 const bands={delta:[0.5,4],theta:[4,8],alpha:[8,13],beta:[13,30],gamma:[30,45]} as const;const out:any={relative:{}};let total=0;
 for(const[name,[lo,hi]]of Object.entries(bands)){let p=0;for(let k=0;k<n/2;k++){const f=k*samplingRateHz/n;if(f>=lo&&f<hi)p+=(re[k]*re[k]+im[k]*im[k])/(n*n)}out[name]=p;total+=p}
 for(const name of Object.keys(bands))out.relative[name]=total?out[name]/total:0;return out}
export function channelFeatures(channel:BiosignalChannel,samplingRateHz:number):ChannelFeatures{const s=channel.samples;let sumSq=0,sumAbs=0,min=Infinity,max=-Infinity,cross=0;
 for(let i=0;i<s.length;i++){sumSq+=s[i]*s[i];sumAbs+=Math.abs(s[i]);min=Math.min(min,s[i]);max=Math.max(max,s[i]);if(i&&Math.sign(s[i])!==Math.sign(s[i-1]))cross++}
 const rms=Math.sqrt(sumSq/s.length);return{name:channel.name,kind:channel.kind,rmsUv:rms,meanAbsoluteUv:sumAbs/s.length,peakToPeakUv:max-min,zeroCrossingRate:cross/s.length,artifact:channel.kind==='eeg'?(max-min>200||rms>100):rms>1000,bands:channel.kind==='eeg'?bandPower(s,samplingRateHz):undefined}}
export function parseBiosignalCsv(text:string,samplingRateHz:number,kind:BiosignalKind):BiosignalRecording{const lines=text.trim().split(/\r?\n/);const names=lines[0].split(',').map(x=>x.trim());const cols=names.map(()=>[] as number[]);
 for(const line of lines.slice(1)){const p=line.split(',').map(Number);p.forEach((v,i)=>{if(Number.isFinite(v))cols[i].push(v)})}
 return{source:'csv',samplingRateHz,channels:names.map((name,i)=>({name,kind,samples:new Float32Array(cols[i])}))}}
export function controlSignals(recording:BiosignalRecording,emgThresholdUv=50):BiosignalControl{const feats=recording.channels.map(c=>channelFeatures(c,recording.samplingRateHz)).filter(f=>!f.artifact);
 const eeg=feats.filter(f=>f.bands);const emg=feats.filter(f=>f.kind==='emg');
 const avg=(xs:number[])=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:0;
 const relaxation=avg(eeg.map(f=>f.bands!.relative.alpha));const focus=avg(eeg.map(f=>f.bands!.relative.beta));const contraction=Math.min(1,avg(emg.map(f=>f.rmsUv))/emgThresholdUv);
 return{relaxation,focus,contraction,trigger:contraction>=1}}
export function datasetRecord(recording:BiosignalRecording){const features=recording.channels.map(c=>channelFeatures(c,recording.samplingRateHz));
 return{source:recording.source,samplingRateHz:recording.samplingRateHz,channels:features,control:controlSignals(recording),conditioning:features.flatMap(f=>f.bands?[f.bands.relative.delta,f.bands.relative.theta,f.bands.relative.alpha,f.bands.relative.beta,f.bands.relative.gamma]:[Math.min(1,f.rmsUv/100),f.zeroCrossingRate])}}
export function syntheticBiosignals(seconds=4,samplingRateHz=256):BiosignalRecording{const n=seconds*samplingRateHz;const mk=(fn:(t:number)=>number)=>{const s=new Float32Array(n);for(let i=0;i<n;i++)s[i]=fn(i/samplingRateHz);return s};
 return{source:'synthetic',samplingRateHz,channels:[
 {name:'TP9',kind:'eeg',samples:mk(t=>18*Math.sin(2*Math.PI*10*t)+6*Math.sin(2*Math.PI*20*t))},
 {name:'AF7',kind:'eeg',samples:mk(t=>10*Math.sin(2*Math.PI*6*t)+14*Math.sin(2*Math.PI*18*t))},
 {name:'flexor-carpi-radialis',kind:'emg',samples:mk(t=>(t%1<0.3?70:8)*Math.sin(2*Math.PI*70*t))}]}}
