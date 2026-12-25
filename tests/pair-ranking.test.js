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

test("advanced price-action score contributes only when diagnostics are ready",()=>{const rows=rank([{symbol:"A",direction:"CALL",score:60,suitability:60,quoteVolume:1000000},{symbol:"B",direction:"CALL",score:60,suitability:60,quoteVolume:1000000,advancedIntel:{ready:true,score:100}}]);assert.ok(rows.find(x=>x.symbol==="B").rankScore>rows.find(x=>x.symbol==="A").rankScore);});
