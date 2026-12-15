import {test} from 'node:test';import assert from 'node:assert/strict';
import {bandPower,channelFeatures,parseBiosignalCsv,controlSignals,syntheticBiosignals,datasetRecord} from '../src/biosignals/index.js';
test('alpha sine concentrates in alpha band',()=>{const s=new Float32Array(1024);for(let i=0;i<s.length;i++)s[i]=20*Math.sin(2*Math.PI*10*i/256);const b=bandPower(s,256);assert.ok(b.relative.alpha>0.8)});
test('EMG features and contraction trigger',()=>{const rec=syntheticBiosignals();const emg=channelFeatures(rec.channels[2],256);assert.ok(emg.rmsUv>20);assert.ok(controlSignals(rec,20).trigger)});
test('CSV ingest and dataset record',()=>{const rec=parseBiosignalCsv('TP9,AF7\n1,2\n3,4\n',256,'eeg');assert.equal(rec.channels.length,2);assert.equal(datasetRecord(syntheticBiosignals()).channels.length,3)});
