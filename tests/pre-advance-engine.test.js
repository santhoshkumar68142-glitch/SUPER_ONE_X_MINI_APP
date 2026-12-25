import test from "node:test";
import assert from "node:assert/strict";
import pre from "../frontend/pre-advance-engine.js";
const candles=Array.from({length:60},(_,i)=>({open:100+i,high:102+i,low:99+i,close:101+i,volume:1000,closed:true}));
test("pre-advance engine waits for insufficient completed history",()=>assert.equal(pre.evaluate({candles:candles.slice(0,20)}).direction,"WAIT"));
test("pre-advance engine returns a transparent result for completed candles",()=>{const r=pre.evaluate({candles});assert.equal(r.ready,true);assert.ok(["CALL","PUT","WAIT"].includes(r.direction));assert.ok(r.score>=0&&r.score<=100);});
