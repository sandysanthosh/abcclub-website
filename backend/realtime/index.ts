const ALLOWED = new Set(["https://sandysanthosh.github.io", "https://www.abcclub.in", "https://abcclub.in", "https://appassets.androidplatform.net"]);
const CONSENT = "abc-starwalt-v1";
function reply(req: Request, status: number, body: unknown) {
  const origin = req.headers.get("Origin") || "";
  const headers = new Headers({"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store", "Vary":"Origin"});
  if (ALLOWED.has(origin)) {
    headers.set("Access-Control-Allow-Origin",origin);
    headers.set("Access-Control-Allow-Headers","authorization, apikey, content-type");
    headers.set("Access-Control-Allow-Methods","POST, OPTIONS");
  }
  return new Response(JSON.stringify(body), {status,headers});
}
function text(v:unknown, min:number,max:number):string {
  if(typeof v!=="string")throw new Error("invalid");
  const s=v.trim();
  if(s.length<min||s.length>max||/[\u0000-\u001f\u007f]/.test(s))throw new Error("invalid");
  return s;
}
Deno.serve(async req => {
  if (!ALLOWED.has(req.headers.get("Origin") || "")) return reply(req,403,{error:"Origin not permitted"});
  if(req.method==="OPTIONS")return reply(req,200,{ok:true});
  if(req.method!=="POST")return reply(req,405,{error:"Method not permitted"});
  try {
    if(Number(req.headers.get("Content-Length")||0)>8192)return reply(req,413,{error:"Payload too large"});
    const raw=await req.text();
    if(raw.length>8192)return reply(req,413,{error:"Payload too large"});
    const x=JSON.parse(raw);
    if(!x||Array.isArray(x)||typeof x!=="object"||x.consent!==true||x.consentVersion!==CONSENT||x.website)return reply(req,400,{error:"Consent and valid details are required"});
    if(typeof x.id!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x.id))return reply(req,400,{error:"Invalid request"});
    const age=Number(x.age);
    const mobile=text(x.mobile,10,20).replace(/\D/g,"").replace(/^91(?=\d{10}$)/,"");
    const email=text(x.email,3,254).toLowerCase();
    const industry=text(x.industry,1,30), years=text(x.years,1,10);
    if(!Number.isInteger(age)||age<18||age>=35||! /^[6-9]\d{9}$/.test(mobile)||! /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)||!["tech","retail","finance","health","manufacturing","services"].includes(industry)||!["0-1","1-3","3-5","5+"].includes(years))return reply(req,400,{error:"Please check the required fields and eligible age (18–34)."});
    const p={id:x.id,full_name:text(x.fullName,2,120),age,mobile,email,city:text(x.city,1,100),profession:text(x.profession,1,150),company:text(x.company??"",0,150),industry,years_in_business:years,consent_version:CONSENT};
    const url=Deno.env.get("SUPABASE_URL"), key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if(!url||!key)return reply(req,503,{error:"Submission service unavailable"});
    const res=await fetch(url+"/rest/v1/rpc/abcclub_accept_submission_v1",{method:"POST",headers:{"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({p})});
    const data=await res.json();
    if(!res.ok) {
      if(data?.message==="RATE_LIMIT")return reply(req,429,{error:"Too many requests; please try again later."});
      return reply(req,503,{error:"Submission could not be saved; please try again."});
    }
    if(data?.accepted!==true)return reply(req,503,{error:"Submission could not be saved"});
    if (typeof EdgeRuntime !== "undefined" && typeof EdgeRuntime.waitUntil === "function") EdgeRuntime.waitUntil(sendRealtimeMail(data.id,url,key));
    else await sendRealtimeMail(data.id,url,key);
    return reply(req,200,{accepted:true,id:data.id});
  } catch { return reply(req,400,{error:"Please enter valid details and try again."}); }
});
declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };
async function sendRealtimeMail(id: string, url: string, serviceKey: string): Promise<void> {
  const headers = {"apikey":serviceKey,"Authorization":"Bearer "+serviceKey,"Content-Type":"application/json"};
  try {
    const claim = await fetch(url+"/rest/v1/rpc/abcclub_claim_realtime_mail_v1",{
      method:"POST",headers,body:JSON.stringify({p_id:id}),signal:AbortSignal.timeout(5000)
    });
    if(!claim.ok)return;
    const config=await claim.json();
    if(!config||config.record?.id!==id||!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(config.relay_url)||! /^[a-f0-9]{64}$/.test(config.signing_key))return;
    const timestamp=Math.floor(Date.now()/1000);
    const payload=JSON.stringify(config.record);
    const enc=new TextEncoder();
    const key=await crypto.subtle.importKey("raw",enc.encode(config.signing_key),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
    const digest=await crypto.subtle.sign("HMAC",key,enc.encode(timestamp+"."+payload));
    const signature=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("");
    const delivery=await fetch(config.relay_url,{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({timestamp,payload,signature}),
      signal:AbortSignal.timeout(20000),redirect:"follow"
    });
    if(!delivery.ok)return;
    const result=await delivery.json();
    if(result?.ok!==true||result.id!==id)return;
    // Only the same server-owned row is marked after the relay confirms sending.
    await fetch(url+"/rest/v1/abcclub_membership_submissions?id=eq."+encodeURIComponent(id)+"&email_notified_at=is.null",{
      method:"PATCH",headers,body:JSON.stringify({email_notified_at:new Date().toISOString(),email_delivery_method:"apps-script",email_attempt_started_at:null}),signal:AbortSignal.timeout(5000)
    });
  } catch {
    // The database record remains pending. The existing hourly fallback retries it.
  }
}
