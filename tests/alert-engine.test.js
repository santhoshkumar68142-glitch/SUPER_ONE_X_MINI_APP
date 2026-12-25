import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const listeners={};
const store=new Map();
class CustomEvent{constructor(type,init={}){this.type=type;this.detail=init.detail;}}
const window={SUPER_ONE_SETTINGS:{get:()=>({notifications:false,sound:false,minimumScore:60})},addEventListener:(name,fn)=>(listeners[name]??=[]).push(fn),dispatchEvent:event=>(listeners[event.type]||[]).forEach(fn=>fn(event))};
const context={window,localStorage:{getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,value)},CustomEvent};
vm.runInNewContext(fs.readFileSync("frontend/alert-engine.js","utf8"),context);
const alerts=window.SUPER_ONE_ALERTS;
const base={direction:"CALL",phase:"ENTRY_WINDOW",symbol:"BTCUSDT",timeframe:"1m",score:80,feedStatus:"LIVE",candleTime:12345};
test("alert engine records only qualifying live signals",()=>{
 assert.equal(alerts.process({...base,feedStatus:"SNAPSHOT"}),false);
 assert.equal(alerts.process(base),true);
 assert.equal(alerts.history().length,1);
});
test("alert engine de-duplicates the same candle signal",()=>{
 assert.equal(alerts.process(base),false);
 assert.equal(alerts.history().length,1);
});
test("alert engine rejects malformed and out-of-range alert data",()=>{
 assert.equal(alerts.process({...base,candleTime:null}),false);
 assert.equal(alerts.process({...base,score:120}),false);
});
