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

function isForexSymbol(value) {
 const symbol=String(value||"").toUpperCase();
 const currencies=new Set("AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XOF XPF YER ZAR ZMW ZWL".split(" "));
 return /^[A-Z]{6}$/.test(symbol)&&currencies.has(symbol.slice(0,3))&&currencies.has(symbol.slice(3))&&symbol.slice(0,3)!==symbol.slice(3);
}
function isAllowedUser(userId,env) {
 return String(env.ALLOWED_TELEGRAM_USER_IDS||"").split(",").map(x=>x.trim()).filter(Boolean).includes(String(userId));
}
function base64UrlEncode(bytes) {
 let binary="";for(const byte of new Uint8Array(bytes))binary+=String.fromCharCode(byte);
 return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
function base64UrlDecode(value) {
 const normalized=String(value||"").replace(/-/g,"+").replace(/_/g,"/");
 const padded=normalized+"=".repeat((4-normalized.length%4)%4);
 const binary=atob(padded);return Uint8Array.from(binary,c=>c.charCodeAt(0));
}
async function signMarketTicket(payload,botToken) {
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(botToken),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const body=base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)));
 const signature=base64UrlEncode(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(body)));
 return body+"."+signature;
}
async function verifyMarketTicket(ticket,botToken,now=Math.floor(Date.now()/1000)) {
 try {
  const parts=String(ticket||"").split(".");if(parts.length!==2)return null;
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(botToken),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const expected=base64UrlEncode(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(parts[0])));
  if(!constantTimeEqual(expected,parts[1]))return null;
  const payload=JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[0])));
  if(!payload||!isAllowedUser(payload.u,{ALLOWED_TELEGRAM_USER_IDS:payload.allow})||!isForexSymbol(payload.s)||!Number.isInteger(payload.e)||payload.e<now||payload.e>now+90)return null;
  return payload;
 } catch { return null; }
}
async function proxySiftingStream(request,env) {
 if(!env.SIFTINGIO_API_KEY)return json({ok:false,error:"SIFTINGIO_API_KEY is not configured"},503);
 const url=new URL(request.url),ticket=await verifyMarketTicket(url.searchParams.get("ticket"),env.TELEGRAM_BOT_TOKEN);
 if(!ticket)return json({ok:false,error:"Market stream ticket is invalid or expired"},401);
 let upstreamResponse;
 try {
  const upstreamUrl="https://stream.sifting.io/ws/v1?key="+encodeURIComponent(env.SIFTINGIO_API_KEY);
  upstreamResponse=await fetch(new Request(upstreamUrl,{headers:{Upgrade:"websocket"}}));
 } catch { return json({ok:false,error:"SiftingIO stream is unreachable"},502); }
 if(!upstreamResponse.webSocket)return json({ok:false,error:"SiftingIO did not accept the WebSocket upgrade"},502);
 const upstream=upstreamResponse.webSocket,pair=new WebSocketPair(),client=pair[0],server=pair[1];
 server.accept();upstream.accept();
 let subscribed=false,closed=false;
 const closeBoth=(code=1000,reason="Stream closed")=>{
  if(closed)return;closed=true;
  try{server.close(code,reason);}catch{}
  try{upstream.close(code,reason);}catch{}
 };
 upstream.addEventListener("message",event=>{
  if(closed)return;
  let frame;try{frame=JSON.parse(event.data);}catch{return;}
  if(frame.f==="ack"&&frame.op==="auth"&&!subscribed){
   subscribed=true;
   try{upstream.send(JSON.stringify({op:"subscribe",product:"fx",symbols:[ticket.s]}));}
   catch{closeBoth(1011,"Subscribe failed");}
   return;
  }
  if(frame.f==="ack"&&frame.op==="subscribe"&&frame.product==="fx"){
   try{server.send(JSON.stringify({f:"status",status:"CONNECTED"}));}catch{closeBoth();}
   return;
  }
  if(frame.f==="tick"&&frame.class==="fx"&&String(frame.s||"").toUpperCase()===ticket.s){
   try{server.send(JSON.stringify(frame));}catch{closeBoth();}
   return;
  }
  if(frame.f==="error"){
   try{server.send(JSON.stringify(frame));}catch{}
  }
 });
 server.addEventListener("message",event=>{
  if(closed)return;
  try{const message=JSON.parse(event.data);if(message?.op==="ping")upstream.send(JSON.stringify({op:"ping"}));}catch{}
 });
 server.addEventListener("close",()=>closeBoth());
 server.addEventListener("error",()=>closeBoth(1011,"Client socket error"));
 upstream.addEventListener("close",event=>closeBoth(event.code||1000,event.reason||"Upstream closed"));
 upstream.addEventListener("error",()=>closeBoth(1011,"Upstream socket error"));
 return new Response(null,{status:101,webSocket:client});
}

export default {
 async fetch(request,env) {
  const url=new URL(request.url),origin=request.headers.get("Origin")||"";
  const origins=String(env.ALLOWED_ORIGINS||"").split(",").map(x=>x.trim()).filter(Boolean);
  const allowed=Boolean(origin&&(origins.includes(origin)||origin===url.origin)),cors=corsHeaders(allowed?origin:"");
  if(request.method==="OPTIONS")return allowed?new Response(null,{status:204,headers:cors}):new Response(null,{status:403,headers:cors});
  if(origin&&!allowed)return json({ok:false,error:"Origin not allowed"},403,cors);

  if(url.pathname==="/market-ticket"&&request.method==="POST") {
   if(!env.TELEGRAM_BOT_TOKEN||!env.ALLOWED_TELEGRAM_USER_IDS)return json({ok:false,error:"Telegram market access is not configured"},503,cors);
   const identity=await verifyTelegramInitData(request.headers.get("X-Telegram-Init-Data")||"",env.TELEGRAM_BOT_TOKEN);
   if(!identity||!isAllowedUser(identity.userId,env))return json({ok:false,error:"Telegram user is not authorized"},403,cors);
   let body;try{body=await request.json();}catch{return json({ok:false,error:"Invalid JSON"},400,cors);}
   const symbol=String(body?.symbol||"").toUpperCase();
   if(!isForexSymbol(symbol))return json({ok:false,error:"Only currency-pair Forex symbols are allowed"},400,cors);
   const ticket=await signMarketTicket({u:identity.userId,s:symbol,e:Math.floor(Date.now()/1000)+60,allow:String(env.ALLOWED_TELEGRAM_USER_IDS)},env.TELEGRAM_BOT_TOKEN);
   return json({ok:true,ticket,expiresInSeconds:60},200,cors);
  }
  if(url.pathname.startsWith("/market-data/")&&request.method==="GET") {
   if(!env.SIFTINGIO_API_KEY)return json({ok:false,error:"SIFTINGIO_API_KEY is not configured in Worker secrets"},503,cors);
   const identity=await verifyTelegramInitData(request.headers.get("X-Telegram-Init-Data")||"",env.TELEGRAM_BOT_TOKEN);
   if(!identity||!isAllowedUser(identity.userId,env))return json({ok:false,error:"Telegram user is not authorized"},403,cors);
   const upstreamPath=url.pathname.slice("/market-data".length);
   const quoteMatch=upstreamPath.match(/^\/v1\/last\/quote\/forex\/([A-Z]{6})$/);
   const barsMatch=upstreamPath.match(/^\/v1\/hist\/forex\/([A-Z]{6})\/bars$/);
   const symbol=(quoteMatch||barsMatch)?.[1]||"";
   if(!symbol||!isForexSymbol(symbol))return json({ok:false,error:"Only supported currency-pair Forex endpoints are allowed"},400,cors);
   try {
    const upstreamUrl="https://api.sifting.io"+upstreamPath+url.search;
    const upstream=await fetch(upstreamUrl,{headers:{"X-API-Key":env.SIFTINGIO_API_KEY,"Accept":"application/json","Accept-Encoding":"gzip"},cache:"no-store"});
    const headers=new Headers({"Content-Type":upstream.headers.get("Content-Type")||"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...cors});
    const body=await upstream.text();
    return new Response(body,{status:upstream.status,headers});
   } catch {return json({ok:false,error:"SiftingIO Forex REST request failed"},502,cors);}
  }
  if(url.pathname==="/market-stream"&&request.method==="GET") {
   if(request.headers.get("Upgrade")?.toLowerCase()!=="websocket")return json({ok:false,error:"WebSocket upgrade required"},426,cors);
   if(!allowed)return json({ok:false,error:"Origin not allowed"},403,cors);
   return proxySiftingStream(request,env);
  }

  if(url.pathname==="/health"&&request.method==="GET")return json({ok:true,service:"SUPER_ONE_X Telegram alert worker",telegramConfigured:Boolean(env.TELEGRAM_BOT_TOKEN&&env.TELEGRAM_CHAT_ID&&env.ALLOWED_TELEGRAM_USER_IDS),telegramAuth:"Telegram Mini App initData HMAC",timestamp:new Date().toISOString()},200,cors);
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
   const currencies=new Set("AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XOF XPF YER ZAR ZMW ZWL".split(" "));
   const forexSymbol=/^[A-Z]{6}$/.test(symbol)&&currencies.has(symbol.slice(0,3))&&currencies.has(symbol.slice(3,6))&&symbol.slice(0,3)!==symbol.slice(3,6);
   if(!["BUY","SELL"].includes(direction)||!forexSymbol||!/^(1m|2m|3m|5m|10m|15m|30m|1h|2h|4h|1d)$/.test(timeframe)||![60,120,180,300,600].includes(expiry)||!Number.isFinite(score)||score<0||score>100)return json({ok:false,error:"Invalid alert payload"},400,cors);
   const message=["SUPER ONE X · "+direction,"Forex pair: "+symbol,"Timeframe: "+timeframe,"Expiry: "+expiry/60+"m","Model score: "+score+"/100","Indicative Forex research only; prices may differ from broker quotes."].join("\n");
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
