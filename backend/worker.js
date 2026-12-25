const corsHeaders = origin => ({ "Access-Control-Allow-Origin": origin || "null", "Access-Control-Allow-Methods":"GET,POST,OPTIONS", "Access-Control-Allow-Headers":"Content-Type, Authorization", "Vary":"Origin" });
function json(data,status=200,headers={}) { return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...headers}}); }
export default {
 async fetch(request,env) {
  const url=new URL(request.url),origin=request.headers.get("Origin")||"";
  const allowed=(env.ALLOWED_ORIGINS||"").split(",").map(v=>v.trim()).filter(Boolean);
  const cors=corsHeaders(!origin||allowed.includes(origin)?origin:"null");
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(origin&&!allowed.includes(origin))return json({ok:false,error:"Origin not allowed"},403,cors);
  if(url.pathname==="/health"&&request.method==="GET")return json({ok:true,service:"SUPER_ONE_X alert worker",telegramConfigured:Boolean(env.TELEGRAM_BOT_TOKEN&&env.TELEGRAM_CHAT_ID&&env.ALERT_API_KEY),timestamp:new Date().toISOString()},200,cors);
  if(url.pathname==="/telegram-alert"&&request.method==="POST"){
   if(!env.ALERT_API_KEY||!env.TELEGRAM_BOT_TOKEN||!env.TELEGRAM_CHAT_ID)return json({ok:false,error:"Telegram service is not configured"},503,cors);
   if(request.headers.get("Authorization")!=="Bearer "+env.ALERT_API_KEY)return json({ok:false,error:"Unauthorized"},401,cors);
   let body;try{body=await request.json();}catch{return json({ok:false,error:"Invalid JSON"},400,cors);}
   const direction=body?.direction,symbol=String(body?.symbol||""),timeframe=String(body?.timeframe||""),score=Number(body?.score);
   if(!["CALL","PUT"].includes(direction)||!/^[A-Z0-9._-]{2,24}$/.test(symbol)||!/^(1m|2m|3m|5m|10m|15m|30m|1h|4h|1d)$/.test(timeframe)||!Number.isFinite(score)||score<0||score>100)return json({ok:false,error:"Invalid alert payload"},400,cors);
   const message="SUPER ONE X · "+direction+"\nInstrument: "+symbol+"\nTimeframe: "+timeframe+"\nModel score: "+score+"/100\nResearch estimate only. Confirm broker feed independently.";
   const sent=await fetch("https://api.telegram.org/bot"+env.TELEGRAM_BOT_TOKEN+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:env.TELEGRAM_CHAT_ID,text:message,disable_web_page_preview:true})});
   if(!sent.ok)return json({ok:false,error:"Telegram delivery failed"},502,cors);
   return json({ok:true,sent:true},200,cors);
  }
  return json({ok:false,error:"Not found"},404,cors);
 }
};