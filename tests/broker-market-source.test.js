import test from "node:test";
import assert from "node:assert/strict";
import { normalizeBrokerCandles } from "../frontend/broker-market-source.js";
const expected={broker:"quotex",book:"regular",symbol:"EURUSD",timeframe:"1m"};
const candle={...expected,timestamp:1800000000000,received_at:1800000000100,open:1.1,high:1.2,low:1.0,close:1.15,volume:12,closed:true};
test("normalizes unverified provider candles for the main chart",()=>{const rows=normalizeBrokerCandles({...expected,status:"NOT_VERIFIED",feed_state:"UNVERIFIED",candles:[candle]},expected);assert.equal(rows.length,1);assert.equal(rows[0].time,1800000000);assert.equal(rows[0].closed,true);assert.equal(rows[0].verified,false);});
test("rejects a broker feed that claims verified LIVE status",()=>assert.throws(()=>normalizeBrokerCandles({...expected,status:"LIVE",feed_state:"LIVE",candles:[candle]},expected),/NOT_VERIFIED/));
test("rejects mismatched instrument identities",()=>assert.throws(()=>normalizeBrokerCandles({...expected,status:"NOT_VERIFIED",feed_state:"UNVERIFIED",candles:[{...candle,symbol:"GBPUSD"}]},expected),/identity mismatch/));
test("rejects malformed OHLC and duplicate timestamps",()=>{assert.throws(()=>normalizeBrokerCandles({...expected,status:"NOT_VERIFIED",feed_state:"UNVERIFIED",candles:[{...candle,high:1.05}]},expected),/OHLC/);assert.throws(()=>normalizeBrokerCandles({...expected,status:"NOT_VERIFIED",feed_state:"UNVERIFIED",candles:[candle,candle]},expected),/duplicate/);});
