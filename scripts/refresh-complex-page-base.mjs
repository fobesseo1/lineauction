// lineestate's 단지 화면 자료 미리 정리: app.refresh_complex_page_base(p_part, p_parts) (lineestate request 2026-12-06).
// Run after the recommend step and before revalidate (scripts/daily/run.mjs). The function belongs to lineestate's
// app schema; this only calls it with the secret key. 16 parts, one call at a time (each 11–21 s, ~4 min in all), so
// no call comes near the API gateway's ~150 s cut. Each call returns that part's complex count. A failed part is
// recorded and the next one still runs; exit 1 when any part failed.
import {createClient} from '@supabase/supabase-js';
process.loadEnvFile('.env.local');
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const PARTS=16;
const started=Date.now(),parts=[],failed=[];
for(let p=0;p<PARTS;p++){
 const t=Date.now();
 const {data,error}=await db.schema('app').rpc('refresh_complex_page_base',{p_part:p,p_parts:PARTS});
 const seconds=Math.round((Date.now()-t)/1000);
 if(error){console.error(`part ${p}: ${error.message}`);failed.push({part:p,error:`${error.code??''} ${error.message}`.trim().slice(0,120),seconds});parts.push({part:p,seconds,error:true});continue;}
 parts.push({part:p,seconds,complexes:data});
}
const complexes=parts.reduce((n,x)=>n+(Number(x.complexes)||0),0);
console.log(JSON.stringify({complexes,failed,parts,seconds:Math.round((Date.now()-started)/1000)}));
process.exit(failed.length?1:0);
