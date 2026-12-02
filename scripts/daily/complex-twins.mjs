// Daily check (2026-12-02, lineestate request 20): K-APT codes that sit on the same place — same 시군구, 동,
// 세대수, 준공 연도 and coordinates to 5 decimals — and are not all judged yet in public.complex_aliases
// ('same' = one complex registered twice, 'distinct' = separate complexes sharing a lot). A new group goes to
// the operator chat once (data/daily/complex-twins-sent.json) for someone to judge and add to the table; the
// step never fails the run.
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
  .map(g=>({key:g[0].kapt_code,complexes:g.map(c=>({kapt_code:c.kapt_code,name:c.name,judged:aliasCodes.has(c.kapt_code)})),where:`${g[0].sido??''} ${g[0].sigungu??''} ${g[0].dong??''}`.trim(),households:g[0].households}));
}

export function twinsMessage(groups){
 const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]);
 return `<b>같은 곳에 단지 코드 둘 이상: 새 묶음 ${groups.length}개</b>\n`+groups.slice(0,20).map(g=>`• ${esc(g.where)} ${g.households}세대: ${g.complexes.map(c=>`${esc(c.name)} ${c.kapt_code}${c.judged?'':' (새)'}`).join(' / ')}`).join('\n')
  +(groups.length>20?`\n외 ${groups.length-20}개`:'')+'\n한 단지(same)인지 다른 단지(distinct)인지 판정해 public.complex_aliases에 넣어 주세요.';
}

if(String(process.argv[1]??'').replace(/\\/g,'/').endsWith('scripts/daily/complex-twins.mjs')){
 process.loadEnvFile('.env.local');
 const dry=process.argv.includes('--dry');
 const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
 const all=async(table,cols)=>{const out=[];for(let from=0;;from+=1000){const {data,error}=await db.from(table).select(cols).order(cols.split(',')[0]).range(from,from+999);if(error)throw Error(`${table}: ${error.message}`);out.push(...data);if(data.length<1000)return out;}};
 const complexes=(await all('complexes','kapt_code,name,sido,sigungu,dong,households,approved_on,latitude,longitude')).filter(c=>c.kapt_code);
 const aliasCodes=new Set((await all('complex_aliases','kapt_code')).map(r=>r.kapt_code));
 const groups=newGroups(complexes,aliasCodes);
 const file='data/daily/complex-twins-sent.json';
 let sent=[];try{sent=JSON.parse(await readFile(file,'utf8'));}catch{}
 const fresh=groups.filter(g=>!sent.includes(g.complexes.map(c=>c.kapt_code).join(',')));
 let telegram=null;
 if(fresh.length&&!dry&&process.env.TELEGRAM_CHAT_ID&&process.env.TELEGRAM_BOT_TOKEN){
  const r=await sendMessage(process.env.TELEGRAM_CHAT_ID,twinsMessage(fresh));
  telegram=r.ok?'sent':`failed: ${r.description}`;
  if(r.ok)await writeFile(file,JSON.stringify([...sent,...fresh.map(g=>g.complexes.map(c=>c.kapt_code).join(','))],null,1));
 }
 if(groups.length)console.error(twinsMessage(groups).replace(/<[^>]+>/g,''));
 console.log(JSON.stringify({complexes:complexes.length,judged:aliasCodes.size,unjudgedGroups:groups.length,newlySent:telegram?fresh.length:0,telegram,dry}));
}
