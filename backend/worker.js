const corsHeaders = origin => ({ "Access-Control-Allow-Origin": origin || "null", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "Content-Type, X-Telegram-Init-Data", "Vary": "Origin" });
function json(data,status=200,headers={}) { return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...headers}}); }
function hex(buffer) { return Array.from(new Uint8Array(buffer),byte=>byte.toString(16).padStart(2,"0")).join(""); }
function constantTimeEqual(a,b) { if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0; }
async function readLimitedText(request,limitBytes) {
 const reader=request.body?.getReader();
 if(!reader)return {text:"",tooLarge:false};
 const chunks=[];let total=0;
 while(true) {
  const part=await reader.read();
  if(part.done)break;
  total+=part.value.byteLength;
  if(total>limitBytes) {
   try{await reader.cancel();}catch{}
   return {text:"",tooLarge:true};
  }
  chunks.push(part.value);
 }
 const merged=new Uint8Array(total);let offset=0;
 for(const chunk of chunks){merged.set(chunk,offset);offset+=chunk.byteLength;}
 return {text:new TextDecoder().decode(merged),tooLarge:false};
}
async function verifyTelegramInitData(initData,botToken,nowSeconds=Math.floor(Date.now()/1000)) {
 if(typeof initData!=="string"||!initData||initData.length>4096||!botToken)return null;
 let params;try{params=new URLSearchParams(initData);}catch{return null;}
 const supplied=params.get("hash"),authDate=Number(params.get("auth_date"));
 if(!supplied||!/^[a-f0-9]{64}$/i.test(supplied)||!Number.isInteger(authDate)||authDate>nowSeconds+30||nowSeconds-authDate>86400)return null;
 const check=Array.from(params.entries()).filter(([key])=>key!=="hash").sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+"="+v).join("\n");
 const enc=new TextEncoder();
 const first=await crypto.subtle.importKey("raw",enc.encode("WebAppData"),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const secret=await crypto.subtle.sign("HMAC",first,enc.encode(botToken));
 const second=await crypto.subtle.importKey("raw",secret,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const expected=hex(await crypto.subtle.sign("HMAC",second,enc.encode(check)));
 if(!constantTimeEqual(expected,supplied.toLowerCase()))return null;
 let user;try{user=JSON.parse(params.get("user")||"null");}catch{return null;}
 if(!user||!Number.isSafeInteger(user.id)||user.id<=0)return null;
 return Object.freeze({userId:String(user.id),authDate});
}
export default {
 async fetch(request,env) {
  const url=new URL(request.url),origin=request.headers.get("Origin")||"";
  const origins=String(env.ALLOWED_ORIGINS||"").split(",").map(x=>x.trim()).filter(Boolean);
  const allowed=Boolean(origin&&(origins.includes(origin)||origin===url.origin)),cors=corsHeaders(allowed?origin:"");
  if(request.method==="OPTIONS")return allowed?new Response(null,{status:204,headers:cors}):new Response(null,{status:403,headers:cors});
  if(origin&&!allowed)return json({ok:false,error:"Origin not allowed"},403,cors);
  if(url.pathname==="/health"&&request.method==="GET")return json({ok:true,service:"SUPER_ONE_X Telegram alert worker",telegramConfigured:Boolean(env.TELEGRAM_BOT_TOKEN&&env.TELEGRAM_CHAT_ID&&env.ALLOWED_TELEGRAM_USER_IDS),telegramAuth:"Telegram Mini App initData HMAC",timestamp:new Date().toISOString()},200,cors);
  if(url.pathname.startsWith("/broker-feed/")) {
   if(request.method!=="GET")return json({ok:false,error:"Broker feed proxy accepts GET only"},405,{...cors,"Allow":"GET, OPTIONS"});
   if(!allowed)return json({ok:false,error:"A configured Mini App origin is required"},403,cors);
   if(!env.TELEGRAM_BOT_TOKEN||!env.ALLOWED_TELEGRAM_USER_IDS)return json({ok:false,error:"Telegram access control is not configured"},503,cors);
   const identity=await verifyTelegramInitData(request.headers.get("X-Telegram-Init-Data")||"",env.TELEGRAM_BOT_TOKEN);
   if(!identity)return json({ok:false,error:"Invalid or expired Telegram Mini App authentication"},401,cors);
   const users=String(env.ALLOWED_TELEGRAM_USER_IDS).split(",").map(x=>x.trim()).filter(Boolean);
   if(!users.includes(identity.userId))return json({ok:false,error:"Telegram user is not authorized"},403,cors);
   const path=url.pathname.slice("/broker-feed/".length);
   const safe=/^v1\/providers$/.test(path)||/^v1\/catalogue\/(quotex|pocket_option)\/(regular|otc)$/.test(path)||/^v1\/candles\/(quotex|pocket_option)\/(regular|otc)\/[A-Za-z0-9._-]{1,64}$/.test(path);
   if(!safe)return json({ok:false,error:"Unsupported broker feed route"},404,cors);
   const brokerMatch=path.match(/^v1\\/(?:catalogue|candles)\\/(quotex|pocket_option)\\//);
   const broker=brokerMatch?.[1]||"";
   const gatewayUrl=broker==="quotex"
    ? (env.QUOTEX_FEED_GATEWAY_URL||env.BROKER_FEED_GATEWAY_URL)
    : broker==="pocket_option"
     ? (env.POCKET_OPTION_FEED_GATEWAY_URL||env.BROKER_FEED_GATEWAY_URL)
     : env.BROKER_FEED_GATEWAY_URL;
   const gatewayKey=broker==="quotex"
    ? (env.QUOTEX_FEED_API_KEY||env.BROKER_FEED_API_KEY)
    : broker==="pocket_option"
     ? (env.POCKET_OPTION_FEED_API_KEY||env.BROKER_FEED_API_KEY)
     : env.BROKER_FEED_API_KEY;
   if(!gatewayUrl||!gatewayKey)return json({ok:false,error:"Broker feed gateway is not configured for this provider"},503,cors);
   const query=new URLSearchParams();
   if(url.searchParams.has("timeframe"))query.set("timeframe",url.searchParams.get("timeframe"));
   if(url.searchParams.has("limit"))query.set("limit",url.searchParams.get("limit"));
   const upstreamBase=String(gatewayUrl).replace(/\\/+$/,"");
   let upstream;
   try {
    upstream=await fetch(upstreamBase+"/"+path+(query.size?"?"+query.toString():""),{
     method:"GET",headers:{"X-Broker-Feed-Key":gatewayKey,"Accept":"application/json"},
     signal:AbortSignal.timeout(20000)
    });
   } catch {return json({ok:false,error:"Broker feed gateway unavailable"},502,cors);}
   const body=await upstream.text();
   if(body.length>2_000_000)return json({ok:false,error:"Broker feed response too large"},502,cors);
   let parsed;try{parsed=JSON.parse(body);}catch{return json({ok:false,error:"Broker feed returned invalid JSON"},502,cors);}
   return json(parsed,upstream.status,cors);
  }
  if(url.pathname==="/telegram-alert"&&request.method==="POST") {
   if(!allowed)return json({ok:false,error:"A configured Mini App origin is required"},403,cors);
   if(!env.TELEGRAM_BOT_TOKEN||!env.TELEGRAM_CHAT_ID||!env.ALLOWED_TELEGRAM_USER_IDS)return json({ok:false,error:"Telegram worker is not fully configured"},503,cors);
   const identity=await verifyTelegramInitData(request.headers.get("X-Telegram-Init-Data")||"",env.TELEGRAM_BOT_TOKEN);
   if(!identity)return json({ok:false,error:"Invalid or expired Telegram Mini App authentication"},401,cors);
   const users=String(env.ALLOWED_TELEGRAM_USER_IDS).split(",").map(x=>x.trim()).filter(Boolean);
   if(!users.includes(identity.userId))return json({ok:false,error:"Telegram user is not authorized"},403,cors);
   if(Number(request.headers.get("Content-Length")||0)>2048)return json({ok:false,error:"Alert payload is too large"},413,cors);
   let raw;try{raw=await readLimitedText(request,2048);}catch{return json({ok:false,error:"Unable to read alert payload"},400,cors);}
   if(raw.tooLarge)return json({ok:false,error:"Alert payload is too large"},413,cors);
   let body;try{body=JSON.parse(raw.text);}catch{return json({ok:false,error:"Invalid JSON"},400,cors);}
   const direction=body?.direction,symbol=String(body?.symbol||""),timeframe=String(body?.timeframe||""),score=Number(body?.score),expiry=Number(body?.expirySeconds);
   if(!["CALL","PUT"].includes(direction)||!/^[A-Z0-9._-]{2,24}$/.test(symbol)||!/^(1m|2m|3m|5m|10m|15m|30m|1h|2h|4h|1d)$/.test(timeframe)||![60,120,180,300,600].includes(expiry)||!Number.isFinite(score)||score<0||score>100)return json({ok:false,error:"Invalid alert payload"},400,cors);
   const message=["SUPER ONE X · "+direction,"Instrument: "+symbol,"Timeframe: "+timeframe,"Expiry: "+expiry/60+"m","Model score: "+score+"/100","Research estimate only. Confirm broker feed independently."].join("\n");
   let sent;try{sent=await fetch("https://api.telegram.org/bot"+env.TELEGRAM_BOT_TOKEN+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:env.TELEGRAM_CHAT_ID,text:message,disable_web_page_preview:true})});}catch{return json({ok:false,error:"Telegram transport unavailable"},502,cors);}
   if(!sent.ok)return json({ok:false,error:"Telegram delivery failed"},502,cors);
   let result;try{result=await sent.json();}catch{return json({ok:false,error:"Telegram returned an invalid response"},502,cors);}
   if(!result||result.ok!==true||!result.result||!Number.isSafeInteger(result.result.message_id))return json({ok:false,error:"Telegram rejected the message or returned an invalid delivery receipt"},502,cors);
   return json({ok:true,sent:true,messageId:result.result.message_id},200,cors);
  }
  if (env.ASSETS && typeof env.ASSETS.fetch === "function") return env.ASSETS.fetch(request);
  return json({ok:false,error:"Not found"},404,cors);
 }
};
export { verifyTelegramInitData };
