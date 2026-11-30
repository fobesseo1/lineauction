// Parsing and school matching for scripts/schools/schoolinfo-career.mjs (no network, tested).

// The 합계 row's cells carry their column as title="…" (e.g. "진학자 특수목적고 과학고").
const MIDDLE={
 '졸업자':'graduates','진학자 일반고':'general_hs','진학자 특성화고':'vocational_hs',
 '진학자 특수목적고 과학고':'science_hs','진학자 특수목적고 외고국제고':'foreign_intl_hs','진학자 특수목적고 예고체고':'arts_sports_hs',
 '진학자 특수목적고 마이스터고':'meister_hs','진학자 특수목적고 소계':'special_purpose_hs',
 '진학자 자율고 자율형사립고':'autonomous_private_hs','진학자 자율고 자율형공립고':'autonomous_public_hs','진학자 자율고 소계':'autonomous_hs',
 '진학자 기타':'other_hs','진학자 진학자계':'advanced','취업자':'employed','대안교육기관진학(학력미인정)':'alternative_school','무직 및 미상':'other',
};
const HIGH={
 '졸업자':'graduates','진학자 전문대학':'college','진학자 대학교':'university','진학자 국외진학 전문대학':'abroad_college',
 '진학자 국외진학 대학교':'abroad_university','진학자 국외진학 소계':'abroad','진학자 계':'advanced','취업자':'employed','기타':'other',
};
const num=s=>{const t=String(s).replace(/[,\s]/g,'');return /^\d+$/.test(t)?Number(t):null;};
const clean=s=>s.replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();

export function parseCareer(html,{year,level}){
 const sel=html.match(/<option value="(\d{5})"\s*selected/)?.[1];
 if(sel&&sel!==`${year}4`)return {ok:false,reason:`no ${year} disclosure (page shows ${sel})`};
 const row=[...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(m=>m[1]).find(r=>/<th[^>]*>\s*합\s*(&nbsp;)*\s*계\s*<\/th>/.test(r));
 if(!row)return {ok:false,reason:'no 합계 row'};
 const raw={};for(const m of row.matchAll(/<td[^>]*title="([^"]*)"[^>]*>([\s\S]*?)<\/td>/g))raw[clean(m[1])]=clean(m[2]);
 if(!Object.keys(raw).length)return {ok:false,reason:'no cells'};
 const map=level==='middle'?MIDDLE:HIGH,values={},unknown=[];
 for(const [title,v] of Object.entries(raw)){const k=map[title];if(k)values[k]=num(v);else unknown.push(title);}
 if(values.graduates==null)return {ok:false,reason:'no 졸업자'};
 const parts=level==='middle'?[values.advanced,values.employed,values.alternative_school??0,values.other]:[values.advanced,values.employed,values.other];
 const sumMismatch=parts.every(x=>x!=null)&&parts.reduce((a,b)=>a+b,0)!==values.graduates;
 return {ok:true,values,raw,unknown,sumMismatch};
}

const norm=s=>String(s??'').replace(/\s+/g,'').replace(/\(.*?\)/g,'');
// 학교알리미 SHL_CD and our school_code (나이스) share the last 7 digits; the office prefix differs.
const PREFIX={B10:'S01',E10:'S04',J10:'S09'};
export function linkSchool(s,schools){
 const kind=s.level;
 const code=s.SHL_CD&&PREFIX[s.SHL_CD.slice(0,3)]?PREFIX[s.SHL_CD.slice(0,3)]+s.SHL_CD.slice(3):null;
 const byCode=code&&schools.find(x=>x.school_code===code);
 if(byCode&&norm(byCode.name)===norm(s.SHL_NM))return byCode;
 const sgg=String(s.ADDR_CD_ID??'').slice(0,5),road=norm(s.SHL_ROAD_NM_ADDR);
 const same=schools.filter(x=>x.kind===kind&&norm(x.name)===norm(s.SHL_NM));
 const pick=same.filter(x=>String(x.region_code??'').slice(0,5)===sgg||(road&&norm(x.address)===road));
 if(pick.length===1)return pick[0];
 if(byCode&&road&&norm(byCode.address)===road)return byCode;   // renamed school, same building
 return null;
}
