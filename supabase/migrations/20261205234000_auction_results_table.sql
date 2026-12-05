-- 2026-12-05 public.auction_results를 보기(view)에서 수집 때 채우는 표로 바꾼다 (lineestate 요청 ③).
--
-- 왜: 보기는 읽을 때마다 property_lifecycle의 evidence(jsonb)를 풀어 properties·property_analysis와 묶는다.
-- 전국 아파트 최근 1,000건 읽기가 12,047쪽이었다(12-05 23시, explain analyze buffers).
-- 이름·칸·순서·형식과 결과는 보기와 같다(바꾸기 전후 md5 비교). 누구나 읽기(anon·authenticated)도 같다.
-- 채우기: public.refresh_auction_results()가 아래 원래 보기의 SQL로 표를 통째로 다시 채운다(한 트랜잭션이라 읽는 쪽은
-- 끝날 때까지 이전 내용을 본다). 공장 scripts/refresh-current.mjs가 법원·공매 수집 뒤 refresh_current_rounds 다음에 부른다.
-- 안전장치: 새 결과가 지금 표보다 10% 넘게 적으면 바꾸지 않고 오류를 낸다(p_force => true로 통과).
-- 되돌리기: drop table public.auction_results; drop function public.refresh_auction_results(boolean);
--          그리고 20261012170000_court_sale_date_results.sql의 보기를 다시 만든다.

create table public.auction_results_new as select * from public.auction_results with no data;
drop view public.auction_results;
alter table public.auction_results_new rename to auction_results;
alter table public.auction_results add primary key (property_id);

create or replace function public.refresh_auction_results(p_force boolean default false)
 returns integer
 language plpgsql
 security definer
 set search_path to ''
 set statement_timeout to '120s'
as $function$
declare
  v_old integer;
  v_new integer;
begin
  create temp table _ar on commit drop as
  SELECT l.property_id,
    p.sido,
    p.sigungu,
    p.dong,
    p.address,
    p.section,
    p.usage_type,
    COALESCE(p.exclusive_area, p.building_area) AS area,
    p.latitude,
    p.longitude,
    ((l.evidence ->> 'auctionDate'::text))::date AS sale_date,
    (NULLIF(regexp_replace(split_part(((l.evidence -> 'resultRow'::text) ->> 2), '매각'::text, 2), '[^0-9]'::text, ''::text, 'g'::text), ''::text))::bigint AS sale_price,
    (NULLIF(regexp_replace(((l.evidence -> 'identityRow'::text) ->> 5), '[^0-9]'::text, ''::text, 'g'::text), ''::text))::bigint AS appraisal_price,
    (NULLIF(regexp_replace(((l.evidence -> 'resultRow'::text) ->> 1), '[^0-9]'::text, ''::text, 'g'::text), ''::text))::bigint AS minimum_bid_price,
    p.failed_bid_count,
    a.place_id,
    a.area_type,
    a.market_price
  FROM ((public.property_lifecycle l
    JOIN public.properties p ON ((p.id = l.property_id)))
    LEFT JOIN public.property_analysis a ON ((a.property_id = l.property_id)))
  WHERE ((l.state = 'closed'::text) AND ((l.evidence ->> 'result'::text) = '매각'::text) AND (l.evidence ? 'resultRow'::text));

  select count(*) into v_old from public.auction_results;
  select count(*) into v_new from _ar;
  if not p_force and v_old > 100 and v_new < v_old * 0.9 then
    raise exception 'refresh_auction_results: 낙찰 결과가 % → %건으로 10%% 넘게 줄어 바꾸지 않음 (p_force => true로 통과)', v_old, v_new;
  end if;

  delete from public.auction_results where true; -- API 경로(pg-safeupdate)는 조건 없는 delete를 막는다
  insert into public.auction_results select * from _ar;
  return v_new;
end;
$function$;

revoke all on function public.refresh_auction_results(boolean) from public, anon, authenticated;
grant execute on function public.refresh_auction_results(boolean) to service_role;

select public.refresh_auction_results();

create index auction_results_usage_sido_idx on public.auction_results (usage_type, sido);
create index auction_results_place_idx on public.auction_results (place_id);

alter table public.auction_results enable row level security;
create policy auction_results_read on public.auction_results for select to anon, authenticated using (true);
revoke all on public.auction_results from anon, authenticated;
grant select on public.auction_results to anon, authenticated;
grant all on public.auction_results to service_role;
analyze public.auction_results;
