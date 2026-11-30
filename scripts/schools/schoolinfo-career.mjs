// 학교알리미 13-다 '졸업생의 진로 현황' → public.school_career_paths (2026-11-30, asked by the 선아파트 session
// for the recommend 학군 score: 특목고·자사고 진학 from middle schools, 대학 진학 from high schools).
//   node scripts/schools/schoolinfo-career.mjs [--sido=11,41,28] [--years=2025,2024,2023] [--levels=middle,high] [--limit=N] [--dry]
// One request a second at most; raw pages are kept under data/schoolinfo/career so a rerun only fetches what is
// missing. 교과별 학업성취 (항목 44) sits behind a captcha and is not touched. Keep clear of 07:00–10:00 (daily jobs).
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {createClient} from '@supabase/supabase-js';
import {parseCareer,linkSchool} from './schoolinfo-career-core.mjs';
process.loadEnvFile('.env.local');

const arg=(k,d)=>process.argv.find(a=>a.startsWith(`--${k}=`))?.slice(k.length+3)??d;
const sidos=arg('sido','11,41,28').split(','),years=arg('years','2025,2024,2023').split(',').map(Number);
const levels=arg('levels','middle,high').split(','),limit=Number(arg('limit','0'))||Infinity,dry=process.argv.includes('--dry');
const B='https://www.schoolinfo.go.kr',root='data/schoolinfo/career';await mkdir(root,{recursive:true});
const JONGRYU={middle:'03',high:'04'};
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const check=({data,error})=>{if(error)throw Error(error.message);return data;};

let cookie='',last=0;
async function session(){const r=await fetch(B+'/ei/ss/pneiss_a05_s1.do',{signal:AbortSignal.timeout(30000)});cookie=(r.headers.getSetCookie?.()??[]).map(c=>c.split(';')[0]).join('; ');await r.text();last=Date.now();}
async function post(path,body,{euckr=false}={}){
 for(let attempt=1;;attempt++){
  await new Promise(r=>setTimeout(r,Math.max(0,1100-(Date.now()-last))));last=Date.now();
  try{
   const r=await fetch(B+path,{method:'POST',signal:AbortSignal.timeout(30000),headers:{'Content-Type':'application/x-www-form-urlencoded','X-Requested-With':'XMLHttpRequest',Cookie:cookie,Referer:B+'/ei/ss/pneiss_a05_s1.do'},body:new URLSearchParams(body).toString()});
   if(!r.ok)throw Error(`HTTP ${r.status}`);
   return new TextDecoder(euckr?'euc-kr':'utf-8').decode(await r.arrayBuffer());
  }catch(e){if(attempt>=3)throw e;console.error(path,e.message,'retry');await new Promise(r=>setTimeout(r,5000*attempt));await session();}
 }
}

await session();
// Schools as listed today (PNF_YR 2026); past years are read from the same school pages.
const listed=[];
for(const sido of sidos)for(const level of levels){
 const file=`${root}/list-${sido}-${level}.json`;let list;
 if(existsSync(file))list=JSON.parse(await readFile(file,'utf8'));
 else{
  const t=await post('/ei/ss/pneiss_a05_s0/selectSchoolListLocation.do',[['HG_JONGRYU_GB',JONGRYU[level]],['SIDO_CODE',`${sido}00000000`],['SIGUNGU_CODE',''],['SULRIP_GB','1'],['SULRIP_GB','2'],['SULRIP_GB','3'],['GS_HANGMOK_CD','06'],['PNF_YR','2026'],['JG_HANGMOK_CD','52']]);
  list=JSON.parse(t).schoolList;if(!list?.length)throw Error(`no ${level} list for ${sido}`);await writeFile(file,JSON.stringify(list));
 }
 console.log('list',sido,level,list.length);
 for(const s of list)listed.push({...s,level});
}

const schools=[];
for(let from=0;;from+=1000){const rows=check(await db.from('schools').select('school_code,name,kind,region_code,address').in('kind',levels).range(from,from+999));schools.push(...rows);if(rows.length<1000)break;}

const rows=[],missing=[],unknown=new Set(),mismatch=[];let fetched=0;
for(const s of listed.slice(0,limit)){
 for(const year of years){
  const file=`${root}/${s.SHL_IDF_CD}-${year}.html`;let html;
  if(existsSync(file))html=await readFile(file,'utf8');
  else{
   html=await post('/ei/pp/Pneipp_b06_s0p.do',{GS_HANGMOK_CD:'06',GS_HANGMOK_NO:'13-다',GS_BURYU_CD:'JG040',JG_BURYU_CD:'JG130',JG_HANGMOK_CD:'52',JG_GUBUN:'1',SHL_IDF_CD:s.SHL_IDF_CD,GS_TYPE:'Y',JG_YEAR:String(year),JG_CHASU:'4',PRE_JG_YEAR:String(year),LOAD_TYPE:'single'},{euckr:true});
   await writeFile(file,html);fetched++;
   if(fetched%100===0)console.log('fetched',fetched,new Date().toLocaleTimeString('ko-KR'));
  }
  const p=parseCareer(html,{year,level:s.level});
  if(!p.ok){missing.push({id:s.SHL_IDF_CD,name:s.SHL_NM,year,reason:p.reason});continue;}
  for(const t of p.unknown)unknown.add(t);
  if(p.sumMismatch)mismatch.push({name:s.SHL_NM,year});
  rows.push({schoolinfo_id:s.SHL_IDF_CD,disclosed_year:year,level:s.level,school_code:linkSchool(s,schools)?.school_code??null,schoolinfo_code:s.SHL_CD??null,name:s.SHL_NM,address:s.SHL_ROAD_NM_ADDR??null,region_code:s.ADDR_CD_ID??null,founding:s.FNDN_SC_CD??null,...p.values,raw:p.raw,collected_at:new Date().toISOString()});
 }
}

const unlinked=[...new Map(rows.filter(r=>!r.school_code).map(r=>[r.schoolinfo_id,{schoolinfo_id:r.schoolinfo_id,schoolinfo_code:r.schoolinfo_code,level:r.level,name:r.name,address:r.address}])).values()];
await writeFile('data/schoolinfo/career-unlinked.json',JSON.stringify(unlinked,null,1));
if(!dry)for(let i=0;i<rows.length;i+=200)check(await db.from('school_career_paths').upsert(rows.slice(i,i+200)));
const count={};for(const r of rows){const k=`${r.level} ${r.disclosed_year}`;count[k]=(count[k]??0)+1;}
console.log(JSON.stringify({schools:Math.min(listed.length,limit),fetched,rows:rows.length,count,unlinked:unlinked.length,missing:missing.length,missingByReason:missing.reduce((a,m)=>(a[m.reason]=(a[m.reason]??0)+1,a),{}),sumMismatch:mismatch.length,unknownCells:[...unknown],dry}));
