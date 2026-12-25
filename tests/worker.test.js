import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import worker,{verifyTelegramInitData} from "../backend/worker.js";
globalThis.crypto??=webcrypto;
const TOKEN="123456:test-token",ORIGIN="https://mini.example.com";
const ENV={TELEGRAM_BOT_TOKEN:TOKEN,TELEGRAM_CHAT_ID:"-1001234567890",ALLOWED_TELEGRAM_USER_IDS:"12345",ALLOWED_ORIGINS:ORIGIN};
async function signed(userId=12345,authDate=Math.floor(Date.now()/1000)){
 const p=new URLSearchParams({auth_date:String(authDate),query_id:"AAExample",user:JSON.stringify({id:userId,first_name:"Test"})});
 const check=Array.from(p.entries()).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+"="+v).join("\n");
 const k=await crypto.subtle.importKey("raw",new TextEncoder().encode("WebAppData"),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const s=await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(TOKEN));
 const vk=await crypto.subtle.importKey("raw",s,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const h=await crypto.subtle.sign("HMAC",vk,new TextEncoder().encode(check));
 p.set("hash",Array.from(new Uint8Array(h),b=>b.toString(16).padStart(2,"0")).join(""));return p.toString();
}
function req(initData,body,origin=ORIGIN){return new Request("https://worker.example.com/telegram-alert",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json","X-Telegram-Init-Data":initData},body:JSON.stringify(body)});}
const payload={direction:"CALL",symbol:"BTCUSDT",timeframe:"1m",expirySeconds:60,score:75};
test("health reports configuration without exposing secrets",async()=>{const r=await worker.fetch(new Request("https://worker.example.com/health",{headers:{Origin:ORIGIN}}),ENV);const d=await r.json();assert.equal(r.status,200);assert.equal(d.telegramConfigured,true);assert.equal(JSON.stringify(d).includes(TOKEN),false);});
test("Telegram initData signature verifies and returns user id",async()=>{const identity=await verifyTelegramInitData(await signed(),TOKEN);assert.equal(identity.userId,"12345");});
test("invalid and expired Telegram initData are rejected",async()=>{assert.equal(await verifyTelegramInitData("auth_date=1&hash="+"a".repeat(64),TOKEN),null);assert.equal(await verifyTelegramInitData(await signed(12345,Math.floor(Date.now()/1000)-86401),TOKEN),null);});
test("alert endpoint rejects missing authentication",async()=>{const r=await worker.fetch(req("",payload),ENV);assert.equal(r.status,401);});
test("alert endpoint rejects users outside the allowlist",async()=>{const r=await worker.fetch(req(await signed(99999),payload),ENV);assert.equal(r.status,403);});
test("alert endpoint rejects unapproved origins",async()=>{const r=await worker.fetch(req(await signed(),payload,"https://evil.example"),ENV);assert.equal(r.status,403);});
test("alert endpoint validates direction and expiry payload",async()=>{const r=await worker.fetch(req(await signed(),{...payload,direction:"LONG",expirySeconds:90}),ENV);assert.equal(r.status,400);});
test("alert endpoint rejects oversized bodies even without Content-Length",async()=>{
 const initData=await signed();
 const response=await worker.fetch(req(initData,{...payload,unused:"x".repeat(3000)}),ENV);
 assert.equal(response.status,413);
});
test("alert endpoint sends an authenticated binary alert",async()=>{const original=globalThis.fetch;let sentBody;globalThis.fetch=async(url,options)=>{assert.match(String(url),/^https:\/\/api\.telegram\.org\/bot/);sentBody=JSON.parse(options.body);return new Response(JSON.stringify({ok:true,result:{message_id:1}}),{status:200});};try{const r=await worker.fetch(req(await signed(),{...payload,direction:"PUT",timeframe:"5m",expirySeconds:300,score:82}),ENV);const d=await r.json();assert.equal(r.status,200);assert.equal(d.sent,true);assert.match(sentBody.text,/PUT/);assert.match(sentBody.text,/5m/);}finally{globalThis.fetch=original;}});
test("preflight requires an allowlisted origin",async()=>{const good=await worker.fetch(new Request("https://worker.example.com/telegram-alert",{method:"OPTIONS",headers:{Origin:ORIGIN}}),ENV);const bad=await worker.fetch(new Request("https://worker.example.com/telegram-alert",{method:"OPTIONS",headers:{Origin:"https://evil.example"}}),ENV);assert.equal(good.status,204);assert.equal(bad.status,403);});

test("same-origin Worker requests are allowed without an explicit origin list", async () => {
  const initData = "";
  const env = { ...ENV, ALLOWED_ORIGINS: "" };
  const response = await worker.fetch(req(initData, payload, "https://worker.example.com"), env);
  assert.equal(response.status, 401);
});

test("unknown frontend routes fall through to the Cloudflare static asset binding", async () => {
  let requested = "";
  const env = {
    ASSETS: {
      fetch: async request => {
        requested = new URL(request.url).pathname;
        return new Response("app shell", { status: 200 });
      }
    }
  };
  const response = await worker.fetch(new Request("https://worker.example.com/"), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "app shell");
  assert.equal(requested, "/");
});

test("Telegram endpoint rejects HTTP 200 responses without a valid delivery receipt", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 });
  try {
    const response = await worker.fetch(req(await signed(), payload), ENV);
    const data = await response.json();
    assert.equal(response.status, 502);
    assert.equal(data.ok, false);
    assert.match(data.error, /invalid delivery receipt/);
  } finally {
    globalThis.fetch = original;
  }
});


test("broker feed proxy rejects requests without Telegram Mini App authentication", async () => {
 const env={...ENV,BROKER_FEED_GATEWAY_URL:"https://feed.example",BROKER_FEED_API_KEY:"server-secret"};
 const response=await worker.fetch(new Request("https://worker.example.com/broker-feed/v1/providers",{headers:{Origin:ORIGIN}}),env);
 assert.equal(response.status,401);
});

test("broker feed proxy only forwards allowlisted read-only paths and keeps API key server-side", async () => {
 const original=globalThis.fetch;let captured;
 globalThis.fetch=async(url,options)=>{
  captured={url:String(url),headers:options.headers};
  return new Response(JSON.stringify({mode:"READ_ONLY",providers:[]}),{status:200});
 };
 try {
  const env={...ENV,BROKER_FEED_GATEWAY_URL:"https://feed.example/",BROKER_FEED_API_KEY:"server-secret"};
  const response=await worker.fetch(new Request("https://worker.example.com/broker-feed/v1/catalogue/quotex/otc?timeframe=1m&limit=50&ignored=1",{headers:{Origin:ORIGIN,"X-Telegram-Init-Data":await signed()}}),env);
  assert.equal(response.status,200);
  assert.equal(captured.url,"https://feed.example/v1/catalogue/quotex/otc?timeframe=1m&limit=50");
  assert.equal(captured.headers["X-Broker-Feed-Key"],"server-secret");
  assert.equal(response.headers.get("Access-Control-Allow-Origin"),ORIGIN);
 } finally {globalThis.fetch=original;}
});

test("broker feed proxy blocks unknown routes and write methods", async () => {
 const env={...ENV,BROKER_FEED_GATEWAY_URL:"https://feed.example",BROKER_FEED_API_KEY:"server-secret"};
 const headers={Origin:ORIGIN,"X-Telegram-Init-Data":await signed()};
 const bad=await worker.fetch(new Request("https://worker.example.com/broker-feed/v1/trade",{headers}),env);
 const post=await worker.fetch(new Request("https://worker.example.com/broker-feed/v1/providers",{method:"POST",headers}),env);
 assert.equal(bad.status,404);
 assert.equal(post.status,405);
});


test("broker proxy routes each broker to its own isolated gateway and key", async () => {
 const original=globalThis.fetch;let captured;
 globalThis.fetch=async(url,options)=>{captured={url:String(url),key:options.headers["X-Broker-Feed-Key"]};return new Response(JSON.stringify({status:"NOT_VERIFIED"}),{status:200});};
 try {
  const env={...ENV,QUOTEX_FEED_GATEWAY_URL:"https://quotex-feed.example",QUOTEX_FEED_API_KEY:"qx-secret",POCKET_OPTION_FEED_GATEWAY_URL:"https://pocket-feed.example",POCKET_OPTION_FEED_API_KEY:"po-secret"};
  const headers={Origin:ORIGIN,"X-Telegram-Init-Data":await signed()};
  const q=await worker.fetch(new Request("https://worker.example.com/broker-feed/v1/catalogue/quotex/regular",{headers}),env);
  assert.equal(q.status,200);assert.equal(captured.url,"https://quotex-feed.example/v1/catalogue/quotex/regular");assert.equal(captured.key,"qx-secret");
  const p=await worker.fetch(new Request("https://worker.example.com/broker-feed/v1/catalogue/pocket_option/otc",{headers}),env);
  assert.equal(p.status,200);assert.equal(captured.url,"https://pocket-feed.example/v1/catalogue/pocket_option/otc");assert.equal(captured.key,"po-secret");
 } finally {globalThis.fetch=original;}
});
