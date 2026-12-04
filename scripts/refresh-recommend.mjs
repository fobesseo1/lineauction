// Rebuild lineestate's recommendation tables (app.recommend_base_all and six more materialized views, refreshed
// concurrently, so pages keep reading them) after the complex, station, commute and school passes.
// One call per view through app.refresh_recommend_part, in app.refresh_recommend_base's order: the single call
// grew to 154 s and the API gateway cut it ("upstream request timeout", 2026-12-05); the slowest view alone is ~51 s.
// The functions belong to lineestate's app schema; this only calls them. Stops at the first failed part, since
// later views read earlier ones.
import {createClient} from '@supabase/supabase-js';
process.loadEnvFile('.env.local');
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
export const PARTS=['rent_conversion_region','recommend_base_all','recommend_wolse_deps','area_type_facility','complex_pyeong','station_sido','search_names','cleanup'];
const started=Date.now(),parts={};
for(const part of PARTS){
 const t=Date.now();
 const {error}=await db.schema('app').rpc('refresh_recommend_part',{p_part:part});
 parts[part]=Math.round((Date.now()-t)/1000);
 if(error){console.error(`${part}: ${error.message}`);console.log(JSON.stringify({failed:part,error:error.message,parts,seconds:Math.round((Date.now()-started)/1000)}));process.exit(1);}
}
console.log(JSON.stringify({result:'ok',parts,seconds:Math.round((Date.now()-started)/1000)}));
