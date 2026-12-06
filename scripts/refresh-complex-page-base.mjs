// lineestate's 단지 화면 자료 미리 정리: select app.refresh_complex_page_base() (~1.5 min, lineestate request 2026-12-06).
// Run after the recommend step and before revalidate (scripts/daily/run.mjs). The function belongs to lineestate's
// app schema; this only calls it with the secret key. Its own statement_timeout (5 min) is set in the function;
// the API gateway still cuts a call at about 150 s (2026-12-05 recommend), so it must stay under that.
import {createClient} from '@supabase/supabase-js';
process.loadEnvFile('.env.local');
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const started=Date.now();
const {data,error}=await db.schema('app').rpc('refresh_complex_page_base');
const seconds=Math.round((Date.now()-started)/1000);
if(error){console.error(error.message);console.log(JSON.stringify({error:`${error.code??''} ${error.message}`.trim().slice(0,200),seconds}));process.exit(1);}
console.log(JSON.stringify({result:data??null,seconds}));
