-- 2026-12-05 매물화 신호 표에 단지 칸을 같이 저장하고 (score desc, place_id) 목차를 단다 (lineestate 요청 ①).
--
-- 왜: 신호 화면이 market_places!inner 묶음 + score desc 정렬로 5건만 가져와도 약 18,000쪽을 읽었다.
-- 단지 칸이 신호 표에 있으면 화면이 묶지 않고 이 표만 읽을 수 있다(화면은 lineestate가 나중에 바꾼다).
-- 더하기만 한다: 지금 칸·목차·권한은 그대로. 공장(scripts/signals/sale-signals.mjs)이 매일 이 칸을 같이 채운다.
-- 되돌리기: 아래 칸과 목차를 drop.

alter table public.sale_signals
  add column if not exists kind text, add column if not exists name text, add column if not exists sido text,
  add column if not exists sigungu text, add column if not exists umd text, add column if not exists jibun text,
  add column if not exists kapt_code text, add column if not exists build_year integer;
alter table public.sale_signal_summary
  add column if not exists kind text, add column if not exists name text, add column if not exists sido text,
  add column if not exists sigungu text, add column if not exists umd text, add column if not exists jibun text,
  add column if not exists kapt_code text, add column if not exists build_year integer;

update public.sale_signals s set kind = p.kind, name = p.name, sido = p.sido, sigungu = p.sigungu, umd = p.umd,
  jibun = p.jibun, kapt_code = p.kapt_code, build_year = p.build_year
from public.market_places p where p.id = s.place_id;
update public.sale_signal_summary s set kind = p.kind, name = p.name, sido = p.sido, sigungu = p.sigungu, umd = p.umd,
  jibun = p.jibun, kapt_code = p.kapt_code, build_year = p.build_year
from public.market_places p where p.id = s.place_id;

create index if not exists sale_signals_score_place_idx on public.sale_signals (score desc, place_id);
create index if not exists sale_signal_summary_score_place_idx on public.sale_signal_summary (score desc, place_id);
analyze public.sale_signals;
analyze public.sale_signal_summary;
