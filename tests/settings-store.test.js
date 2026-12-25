import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
test("settings store clamps invalid values and persists safe defaults",()=>{
 const values=new Map();const listeners={};
 const window={dispatchEvent(){},addEventListener(){},CustomEvent:class{constructor(type,init){this.type=type;this.detail=init.detail;}}};
 const context={window,localStorage:{getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)},CustomEvent:window.CustomEvent};
 vm.runInNewContext(fs.readFileSync("frontend/settings-store.js","utf8"),context);
 const api=window.SUPER_ONE_SETTINGS;
 const result=api.save({provider:"unknown",timeframe:"9m",notifications:true,minimumScore:12});
 assert.equal(result.provider,"binance");assert.equal(result.timeframe,"1m");assert.equal(result.notifications,true);assert.equal(result.minimumScore,60);
 assert.equal(api.get().notifications,true);
});
