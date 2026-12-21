import {clientError,enforceApiThrottle,getDb,json,serverError} from "../_lib/recipes-api.js";
import {nickname,RUN_TTL_MS,validateRun} from "../_lib/cone-of-duty.js";
const MAX_BODY = 128 * 1024;
async function readBody(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") || "") ||
      !request.body || Number(request.headers.get("content-length")) > MAX_BODY) return null;
  const reader=request.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let bytes=0,body="";
  try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_BODY){await reader.cancel();return null}body+=decoder.decode(value,{stream:true})}return JSON.parse(body+decoder.decode())}catch{return null}
}
export async function onRequestGet({env}) {
  const db=getDb(env);if(!db)return clientError("Leaderboard unavailable.",503);
  try{
    const {results}=await db.prepare("SELECT nickname,score,duration_ms FROM cone_duty_scores ORDER BY score DESC, duration_ms DESC, posted_ms ASC, run_id ASC LIMIT 20").all();
    const response=json({scores:results});response.headers.set("X-Content-Type-Options","nosniff");return response;
  }catch(error){console.error("Cone of Duty board read failed",error);return serverError()}
}
export async function onRequestPost(context) {
  const {env,request}=context,db=getDb(env);if(!db)return clientError("Leaderboard unavailable.",503);
  if(request.headers.get("origin")!==new URL(request.url).origin||![null,"same-origin"].includes(request.headers.get("sec-fetch-site")))return clientError("Same-origin requests only.",403);
  const body=await readBody(request);if(!body||!["start","submit"].includes(body.action))return clientError("Invalid request.");
  const now=Date.now();
  try{
    const throttled=await enforceApiThrottle(context,"cone-duty-"+body.action,24,60);if(throttled)return throttled;
    if(body.action==="start"){
      const id=crypto.randomUUID();
      await db.batch([
        db.prepare("DELETE FROM cone_duty_runs WHERE id IN (SELECT id FROM cone_duty_runs WHERE expires_ms < ? ORDER BY expires_ms LIMIT 100)").bind(now),
        db.prepare("INSERT INTO cone_duty_runs(id,started_ms,expires_ms) VALUES(?,?,?)").bind(id,now,now+RUN_TTL_MS)
      ]);
      return json({id},201);
    }
    const name=nickname(body.nickname);
    if(!name)return clientError("Use 2 to 20 letters, numbers, spaces, hyphens, or underscores.");
    if(typeof body.id!=="string"||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(body.id))return clientError("This run was not registered.");
    const score=validateRun(body.duration,body.events);
    if(score===null||score!==body.score)return clientError("This run could not be verified.",422);
    const saved=await db.prepare(`INSERT INTO cone_duty_scores(run_id,nickname,score,duration_ms,posted_ms)
      SELECT id,?,?,?,? FROM cone_duty_runs WHERE id=? AND expires_ms>=? AND started_ms<=?
      ON CONFLICT(run_id) DO NOTHING`).bind(name,score,body.duration,now,body.id,now,now-body.duration+8500).run();
    if(saved.meta.changes===1)return json({score},201);
    const existing=await db.prepare("SELECT nickname,score,duration_ms FROM cone_duty_scores WHERE run_id=?").bind(body.id).first();
    if(existing?.nickname===name&&existing.score===score&&existing.duration_ms===body.duration)return json({score});
    return clientError("This run expired, was already posted, or could not be verified.",409);
  }catch(error){console.error("Cone of Duty board write failed",error);return serverError()}
}
