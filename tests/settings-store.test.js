import test from "node:test";
import assert from "node:assert/strict";
globalThis.window=globalThis;
globalThis.localStorage={getItem:()=>null,setItem(){}};
globalThis.dispatchEvent=()=>{};
globalThis.CustomEvent=class{constructor(type,init){this.type=type;this.detail=init?.detail;}};
await import("../frontend/settings-store.js");
const settings=globalThis.SUPER_ONE_SETTINGS;
test("settings default to private SiftingIO Forex and strict model threshold",()=>{
 assert.deepEqual(settings.get(),{notifications:false,sound:false,provider:"siftingio",timeframe:"1m",market:"forex",expirySeconds:60,minimumScore:80});
});
test("settings reject unsupported markets, providers, timeframes and low score thresholds",()=>{
 const value=settings.save({provider:"quotex",market:"crypto",timeframe:"4h",minimumScore:60});
 assert.equal(value.provider,"siftingio");assert.equal(value.market,"forex");
 assert.equal(value.timeframe,"1m");assert.equal(value.minimumScore,80);
});
test("settings allow only documented Forex timeframes and stricter thresholds",()=>{
 const value=settings.save({timeframe:"15m",minimumScore:90,expirySeconds:300,notifications:true});
 assert.equal(value.timeframe,"15m");assert.equal(value.minimumScore,90);
 assert.equal(value.expirySeconds,300);assert.equal(value.notifications,true);
});
