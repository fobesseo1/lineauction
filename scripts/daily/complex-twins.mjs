// Daily check (2026-12-02, lineestate requests 20·21): K-APT codes that sit on the same place — same 시군구, 동,
// 세대수, 준공 연도 and coordinates to 5 decimals — and are not all judged yet in public.complex_aliases.
// Each new group is judged by the rules the 23 groups were judged by by hand on 12-02 (judgeGroup; that answer
// sheet is replayed in complex-twins.test.mjs) and written to the table with reason '자동: …'. A group the rules
// cannot settle stays unjudged — lineestate then shows every code — and goes to the operator chat once
// (data/daily/complex-twins-sent.json). The step never fails the run.
//   node scripts/daily/complex-twins.mjs [--dry]
import {readFile,writeFile} from 'node:fs/promises';
import {createClient} from '@supabase/supabase-js';
import {sendMessage} from '../alerts/telegram.mjs';

const r5=v=>v==null?null:Math.round(Number(v)*1e5)/1e5;
export const placeKey=c=>c.latitude==null||c.longitude==null?null
 :[c.sigungu,c.dong,c.households,String(c.approved_on??'').slice(0,4),r5(c.latitude),r5(c.longitude)].join('|');

// Groups of two or more codes on one place with at least one code missing from the alias table.
export function newGroups(complexes,aliasCodes){
 const by=new Map();
 for(const c of complexes){const k=placeKey(c);if(k)(by.get(k)??by.set(k,[]).get(k)).push(c);}
 return [...by.values()].filter(g=>g.length>1&&g.some(c=>!aliasCodes.has(c.kapt_code)))
  .map(g=>g.sort((a,b)=>a.kapt_code.localeCompare(b.kapt_code)))
  .map(g=>({key:g[0].kapt_code,complexes:g.map(c=>({kapt_code:c.kapt_code,name:c.name,sale_type:c.sale_type??null,judged:aliasCodes.has(c.kapt_code)})),where:`${g[0].sido??''} ${g[0].sigungu??''} ${g[0].dong??''}`.trim(),households:g[0].households}));
}

// One group's evidence per code: {kapt_code, sale_type, dongs: K-APT 동 names or [], deals: MOLIT sales+rents the
// factory attached to that code's places}. Returns {relation, canonical, reason} or null when no rule settles it.
// Order matters: 분양/임대, then different 동 lists, then trades split by code, then one code holding the trades.
const normDong=d=>String(d).replace(/\s+/g,'').replace(/^제/,'').replace(/동$/,'');
export function judgeGroup(codes){
 const rental=codes.filter(c=>c.sale_type==='임대'),owned=codes.filter(c=>c.sale_type&&c.sale_type!=='임대');
 if(rental.length&&owned.length)return {relation:'distinct',reason:'자동: 분양·임대가 갈림'};
 const lists=codes.map(c=>(c.dongs??[]).filter(d=>!/상가/.test(d)).map(normDong).sort().join(','));
 if(lists.every(Boolean)&&new Set(lists).size>1)return {relation:'distinct',reason:'자동: K-APT 동 목록이 다름'};
 const withDeals=codes.filter(c=>c.deals>0);
 if(withDeals.length>1)return {relation:'distinct',reason:'자동: 국토부 실거래가 코드마다 따로 붙음(단지명·지번·동으로 나뉨)'};
 if(withDeals.length===1&&(new Set(lists.filter(Boolean)).size<=1))return {relation:'same',canonical:withDeals[0].kapt_code,reason:'자동: 국토부 실거래가 한 코드에만 붙고 동 목록이 같거나 없음'};
 return null;
}

export function twinsMessage(groups){
 const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]);
 return `<b>같은 곳에 단지 코드 둘 이상: 자동 판정 못 한 새 묶음 ${groups.length}개</b>\n`+groups.slice(0,20).map(g=>`• ${esc(g.where)} ${g.households}세대: ${g.complexes.map(c=>`${esc(c.name)} ${c.kapt_code}${c.judged?'':' (새)'}`).join(' / ')}`).join('\n')
  +(groups.length>20?`\n외 ${groups.length-20}개`:'')+'\n판정 전까지 선아파트는 코드를 모두 보여 줍니다. 한 단지(same)인지 다른 단지(distinct)인지 정해 public.complex_aliases에 넣어 주세요.';
}

// Evidence for the given codes from the site tables (also used to build the test's answer sheet).
export async function evidence(db,kaptCodes){
 const check=({data,error,count})=>{if(error)throw Error(error.message);return data??count;};
 const dongs=new Map(kaptCodes.map(k=>[k,[]])),deals=new Map(kaptCodes.map(k=>[k,0]));
 for(const b of check(await db.from('complex_buildings').select('kapt_code,dong_name').in('kapt_code',kaptCodes)))dongs.get(b.kapt_code).push(b.dong_name);
 const places=check(await db.from('market_places').select('id,kapt_code').in('kapt_code',kaptCodes));
 for(const p of places)for(const table of ['market_trades','market_rents']){
  const {count,error}=await db.from(table).select('id',{count:'exact',head:true}).eq('place_id',p.id);if(error)throw Error(error.message);
  deals.set(p.kapt_code,deals.get(p.kapt_code)+(count??0));
 }
 return kaptCodes.map(k=>({kapt_code:k,dongs:dongs.get(k),deals:deals.get(k)}));
}

if(String(process.argv[1]??'').replace(/\\/g,'/').endsWith('scripts/daily/complex-twins.mjs')){
 process.loadEnvFile('.env.local');
 const dry=process.argv.includes('--dry');
 const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
 const all=async(table,cols)=>{const out=[];for(let from=0;;from+=1000){const {data,error}=await db.from(table).select(cols).order(cols.split(',')[0]).range(from,from+999);if(error)throw Error(`${table}: ${error.message}`);out.push(...data);if(data.length<1000)return out;}};
 const complexes=(await all('complexes','kapt_code,name,sido,sigungu,dong,households,approved_on,latitude,longitude,sale_type')).filter(c=>c.kapt_code);
 const aliases=new Map((await all('complex_aliases','kapt_code,group_key')).map(r=>[r.kapt_code,r.group_key]));
 const groups=newGroups(complexes,new Set(aliases.keys()));
 const decided=[],open=[];
 for(const g of groups){
  const ev=await evidence(db,g.complexes.map(c=>c.kapt_code));
  const j=judgeGroup(g.complexes.map((c,i)=>({...c,...ev[i]})));
  if(!j){open.push(g);continue;}
  const groupKey=g.complexes.map(c=>aliases.get(c.kapt_code)).find(Boolean)??g.key;
  const rows=g.complexes.filter(c=>!c.judged).map(c=>({kapt_code:c.kapt_code,canonical_kapt_code:j.relation==='same'?j.canonical:c.kapt_code,relation:j.relation,group_key:groupKey,reason:j.reason}));
  if(!dry){const {error}=await db.from('complex_aliases').upsert(rows);if(error)throw Error(`complex_aliases: ${error.message}`);}
  decided.push({group:g.complexes.map(c=>`${c.name} ${c.kapt_code}`).join(' / '),...j});
 }
 const file='data/daily/complex-twins-sent.json';
 let sent=[];try{sent=JSON.parse(await readFile(file,'utf8'));}catch{}
 const fresh=open.filter(g=>!sent.includes(g.complexes.map(c=>c.kapt_code).join(',')));
 let telegram=null;
 if(fresh.length&&!dry&&process.env.TELEGRAM_CHAT_ID&&process.env.TELEGRAM_BOT_TOKEN){
  const r=await sendMessage(process.env.TELEGRAM_CHAT_ID,twinsMessage(fresh));
  telegram=r.ok?'sent':`failed: ${r.description}`;
  if(r.ok)await writeFile(file,JSON.stringify([...sent,...fresh.map(g=>g.complexes.map(c=>c.kapt_code).join(','))],null,1));
 }
 if(open.length)console.error(twinsMessage(open).replace(/<[^>]+>/g,''));
 console.log(JSON.stringify({complexes:complexes.length,judged:aliases.size,newGroups:groups.length,autoJudged:decided,unsettled:open.length,telegram,dry}));
}
