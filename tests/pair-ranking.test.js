import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const context={window:{}};vm.runInNewContext(fs.readFileSync("frontend/pair-ranking.js","utf8"),context);
const rank=context.window.SUPER_ONE_PAIR_RANKING.rank;
test("pair ranking sorts by transparent suitability score",()=>{
 const rows=rank([{symbol:"LOW",direction:"CALL",score:55,suitability:40,quoteVolume:100000},{symbol:"HIGH",direction:"CALL",score:70,suitability:90,quoteVolume:1000000000}]);
 assert.equal(rows[0].symbol,"HIGH");assert.ok(rows[0].rankScore>rows[1].rankScore);
});
test("unavailable pair remains unavailable and unranked",()=>assert.equal(rank([{symbol:"X",direction:"UNAVAILABLE"}])[0].rankLabel,"UNAVAILABLE"));
test("pair ranking rejects non-array input",()=>assert.throws(()=>rank(null),/array/));

test("advanced price-action score contributes only when diagnostics are ready",()=>{const rows=rank([{symbol:"A",direction:"CALL",score:60,suitability:60,quoteVolume:1000000},{symbol:"B",direction:"CALL",score:60,suitability:60,quoteVolume:1000000,advancedIntel:{ready:true,score:100,direction:"CALL"}}]);assert.ok(rows.find(x=>x.symbol==="B").rankScore>rows.find(x=>x.symbol==="A").rankScore);});

test("opposing advanced direction penalizes a pair instead of boosting it",()=>{const base={symbol:"A",direction:"CALL",score:60,suitability:60,quoteVolume:1000000};const plain=rank([base])[0];const opposed=rank([{...base,advancedIntel:{ready:true,score:100,direction:"PUT"}}])[0];assert.ok(opposed.rankScore<plain.rankScore);});
test("aligned advanced direction contributes a ranking bonus",()=>{const base={symbol:"A",direction:"CALL",score:60,suitability:60,quoteVolume:1000000};const plain=rank([base])[0];const aligned=rank([{...base,advancedIntel:{ready:true,score:100,direction:"CALL"}}])[0];assert.ok(aligned.rankScore>plain.rankScore);});
test("WAIT pairs always remain below actionable directional research rows",()=>{const rows=rank([{symbol:"WAIT",direction:"WAIT",score:0,suitability:0,quoteVolume:9e9,atrPercent:.5},{symbol:"CALL",direction:"CALL",score:50,suitability:50,quoteVolume:1000000}]);assert.equal(rows.at(-1).symbol,"WAIT");assert.equal(rows.at(-1).rankScore,0);});

test("missing or null ATR does not receive a volatility suitability bonus",()=>{
 const missing=rank([{symbol:"M",direction:"CALL",score:60,suitability:60,quoteVolume:1e6}])[0];
 const explicitNull=rank([{symbol:"N",direction:"CALL",score:60,suitability:60,quoteVolume:1e6,atrPercent:null}])[0];
 const known=rank([{symbol:"K",direction:"CALL",score:60,suitability:60,quoteVolume:1e6,atrPercent:.5}])[0];
 assert.equal(missing.volatilityScore,0);assert.equal(explicitNull.volatilityScore,0);assert.equal(known.volatilityScore,100);
});
test("pair ranking clamps malformed and out-of-range scores",()=>{
 const row=rank([{symbol:"X",direction:"CALL",score:200,suitability:-20,quoteVolume:0,atrPercent:-1}])[0];
 assert.equal(row.rankScore,20);assert.equal(row.volatilityScore,0);
});
