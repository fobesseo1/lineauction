// court-past-results 기록과 경보 판단 (2026-12-08 사용자 결정).
// 법원 사이트가 가끔 한 요청에 20초 넘게 늦어, 한 법원에서 막히면 그 뒤 법원 전부를 못 읽고 끝났다
// (12-07 고양지원·부산동부지원, 12-08 대구서부지원). 이제 막힌 법원만 건너뛰고 끝에 다시 시도한다.
// 그래도 못 읽은 법원은 날마다 past-results-history.jsonl에 남는다. 결과 목록은 매각 뒤 7일 동안 있어서
// 못 읽은 물건은 다음날 작업이 다시 찾는다. 그래서 하루 실패는 경보하지 않고, 아래 둘만 경보한다.
//   - 같은 법원이 STREAK_DAYS일 연속 못 읽힘
//   - 못 읽은 법원에 내일이면 7일 창에서 빠지는 물건이 남음(놓치면 다시 못 찾음)

export const STREAK_DAYS=3;

// history: [{day, skipped:[{court}]}...] (한 날에 여러 줄이면 그날 마지막 줄을 쓴다). today 줄은 아직 없다고 본다.
// 오늘 못 읽은 법원마다 오늘까지 며칠 연속 못 읽혔는지 센다.
export function skipStreaks(history,today,skippedToday){
 const byDay=new Map();for(const h of history)if(h.day&&h.day<today)byDay.set(h.day,h);
 const days=[...byDay.keys()].sort().reverse();
 const out={};
 for(const court of skippedToday){
  let n=1,prev=today;
  for(const d of days){
   if(d!==dayBefore(prev))break; // 하루라도 기록이 없으면(작업 안 돈 날) 연속을 끊는다
   if(!(byDay.get(d).skipped??[]).some(s=>s.court===court))break;
   n++;prev=d;
  }
  out[court]=n;
 }
 return out;
}

export function dayBefore(day){const d=new Date(`${day}T00:00:00Z`);d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10);}

// 못 읽은 법원의 대상 물건 중 매각일이 lastDay 이전(= 내일이면 창에서 빠짐)인 것.
export function lastChance(items,keys,skippedCourts,lastDay){
 const skipped=new Set(skippedCourts);
 return keys.filter(k=>{const i=items[k];return i&&skipped.has(i.court)&&i.auctionDate<=lastDay&&!(i.resultEvidence&&i.resultEvidence.auctionDate>=i.auctionDate);});
}

// 막힘이 법원 사이트의 접근 거부(차단·보안문자)면 다시 시도하지 않고 바로 멈춘다(우회 금지).
export function isAccessRefusal(message){return /Official access refused|access-control dialog/.test(String(message));}
