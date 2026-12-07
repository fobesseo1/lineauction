-- 2026-12-07 지역 감시: 전월세 비교가 '1년 전 날짜부터' 창에서 날마다 빠지는 하루치를 안다.
--
-- 왜: publish.mjs는 전월세를 그달 1일이 아니라 '오늘에서 딱 1년 전 날짜부터' 남긴다(summary.mjs periodStart).
-- 그래서 날마다 1년 전 그날 계약이 빠진다. 12-07 서울은 2025-12-06자 아파트 전월세(원천 1,502건)가 빠져
-- 231,700 → 229,260(−1.05%)으로 경보가 났고, 단지·실거래 작업이 "실패"가 되어 complex-discover를 건너뛰었다.
-- 바꾼 것: 날마다 'rents_keep'(내일 창에도 남을 전월세 = deal_date > 오늘 − 1년)을 적는다.
-- 비교 기준은 어제의 rents_keep. 어제 기록에 rents_keep이 없으면(이 변경 첫날) 전월세 비교는 그날 건너뛴다.
-- 매매(36개월, 그달 1일부터)·다른 규칙은 그대로. rents_next도 계속 적는다(쓰지는 않음).
-- 되돌리기: 20261204090000_region_watch_places_tolerance.sql을 다시 실행
--   (단 12-06 lineestate가 market_area_stats를 한 번에 묶어 세게 바꾼 부분은 그 파일에 없다. 지금 DB 정의를 바탕으로 했다).

create or replace function app.region_watch()
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
 set statement_timeout to '120s'
as $function$
declare
  v_day date := (now() at time zone 'Asia/Seoul')::date;
  v_prev date;
  v_alerts jsonb := '[]'::jsonb;
  r record;
  v_p jsonb;
  v_c jsonb;
  -- publish.mjs keeps 36 months of 매매 from the 1st of the month: *_next counts what will still be in the
  -- window after the next month starts, so the 1st of a month compares like with like.
  -- 전월세 is kept from exactly one year before the publish day, so one day drops every day: rents_keep counts
  -- what will still be in tomorrow's window, and tomorrow compares with it.
  v_tnext date := (date_trunc('month', v_day) + interval '1 month' - interval '35 months')::date;
  v_rnext date := (date_trunc('month', v_day) + interval '1 month' - interval '11 months')::date;
  v_rkeep date := (v_day - interval '1 year' + interval '1 day')::date;
  v_rolled boolean;
  v_tbase numeric;
  v_rbase numeric;
begin
  create temp table _fp on commit drop as
  select c.kapt_code, c.sido,
         md5(concat_ws('|', c.name, c.sido, c.sigungu, c.dong, c.households, c.section, c.sale_type, c.approved_on,
                       round(c.latitude::numeric, 6), round(c.longitude::numeric, 6),
                       c.nearest_station_name, c.elementary_school, c.bjd_code, c.pnu)) as fp,
         md5(concat_ws('|', c.name, c.sido, c.sigungu, c.dong, c.households, c.section, c.sale_type, c.approved_on,
                       round(c.latitude::numeric, 6), round(c.longitude::numeric, 6), c.bjd_code, c.pnu)) as core_fp,
         c.elementary_school, c.nearest_station_name
  from public.complexes c where c.kapt_code is not null;

  -- 학교·역: 있던 값이 달라지거나 없어지면 바뀜, 빈 칸이 채워지면 채움.
  create temp table _fpdiff on commit drop as
  with j as (
    select coalesce(n.sido, o.sido) as sido, o.kapt_code as o_code, n.kapt_code as n_code,
           case when o.kapt_code is null or n.kapt_code is null then null
                when o.core_fp is null then o.fp <> n.fp
                else o.core_fp <> n.core_fp
                  or (o.elementary_school is not null and o.elementary_school is distinct from n.elementary_school)
                  or (o.nearest_station_name is not null and o.nearest_station_name is distinct from n.nearest_station_name)
           end as changed,
           o.kapt_code is not null and n.kapt_code is not null and o.core_fp is not null and o.fp <> n.fp as differs
    from _fp n full join app.complex_fingerprints o on o.kapt_code = n.kapt_code
  )
  select sido,
         count(*) filter (where changed) as changed,
         count(*) filter (where differs and not changed) as filled,
         count(*) filter (where n_code is null) as removed,
         count(*) filter (where o_code is null) as added
  from j group by sido;

  for r in
    with s as (select distinct sido from public.complexes union select distinct sido from public.market_places),
    -- 2026-12-06: 시도마다 표 전체를 다시 훑지 않고 한 번에 묶어 센다 (market_area_stats는 sido 색인이 없어 시도 16곳 × 전체 읽기였다)
    a as (select x.sido, count(*) as n from public.market_area_stats x group by x.sido),
    pr as (select x.sido, count(*) as n from public.market_presale_trades x group by x.sido)
    select s.sido,
      (select count(*) from public.complexes x where x.sido = s.sido) as complexes,
      (select count(*) from public.market_places x where x.sido = s.sido) as places,
      coalesce(a.n, 0) as area_stats,
      coalesce(pr.n, 0) as presale,
      (select count(*) from app.recommend_base_all x where x.sido = s.sido) as recommend_rows,
      coalesce((select changed from _fpdiff d where d.sido = s.sido), 0) as fp_changed,
      coalesce((select filled from _fpdiff d where d.sido = s.sido), 0) as fp_filled,
      coalesce((select removed from _fpdiff d where d.sido = s.sido), 0) as fp_removed,
      coalesce((select added from _fpdiff d where d.sido = s.sido), 0) as fp_added
    from s left join a on a.sido = s.sido left join pr on pr.sido = s.sido where s.sido is not null
  loop
    insert into app.region_daily (day, sido, metrics) values (v_day, r.sido, jsonb_build_object(
      'complexes', r.complexes, 'places', r.places, 'area_stats', r.area_stats, 'presale', r.presale,
      'recommend_rows', r.recommend_rows, 'fp_changed', r.fp_changed, 'fp_filled', r.fp_filled,
      'fp_removed', r.fp_removed, 'fp_added', r.fp_added))
    on conflict (day, sido) do update set metrics = excluded.metrics, created_at = now();
  end loop;

  for r in select p.sido, count(*) as n, count(*) filter (where t.deal_date >= v_tnext) as nx from public.market_trades t join public.market_places p on p.id = t.place_id group by p.sido loop
    update app.region_daily set metrics = metrics || jsonb_build_object('trades', r.n, 'trades_next', r.nx) where day = v_day and sido = r.sido;
  end loop;
  for r in select p.sido, count(*) as n, count(*) filter (where t.deal_date >= v_rnext) as nx,
                  count(*) filter (where t.deal_date >= v_rkeep) as keep
           from public.market_rents t join public.market_places p on p.id = t.place_id group by p.sido loop
    update app.region_daily set metrics = metrics || jsonb_build_object('rents', r.n, 'rents_next', r.nx, 'rents_keep', r.keep) where day = v_day and sido = r.sido;
  end loop;

  insert into app.region_daily (day, sido, metrics) values (v_day, '*', jsonb_build_object(
    'stations', (select count(*) from public.rail_stations),
    'elementary_zones', (select count(*) from public.elementary_zones),
    'elementary_schools', (select count(*) from public.elementary_schools),
    'commutes', (select count(*) from public.complex_commutes)))
  on conflict (day, sido) do update set metrics = excluded.metrics, created_at = now();

  delete from app.complex_fingerprints o where not exists (select 1 from _fp n where n.kapt_code = o.kapt_code);
  insert into app.complex_fingerprints (kapt_code, sido, fp, core_fp, elementary_school, nearest_station_name, seen_on)
  select kapt_code, sido, fp, core_fp, elementary_school, nearest_station_name, v_day from _fp
  on conflict (kapt_code) do update set sido = excluded.sido, fp = excluded.fp, core_fp = excluded.core_fp,
    elementary_school = excluded.elementary_school, nearest_station_name = excluded.nearest_station_name, seen_on = excluded.seen_on;

  select max(day) into v_prev from app.region_daily where day < v_day;
  if v_prev is not null then
    v_rolled := date_trunc('month', v_prev) <> date_trunc('month', v_day);
    for r in select t.sido, t.metrics as cur, y.metrics as prev
             from app.region_daily t left join app.region_daily y on y.day = v_prev and y.sido = t.sido
             where t.day = v_day loop
      v_c := r.cur; v_p := coalesce(r.prev, '{}'::jsonb);
      if r.sido = '*' then
        if (v_c->>'stations')::numeric < (v_p->>'stations')::numeric * 0.99 then v_alerts := v_alerts || jsonb_build_object('sido', '*', 'what', '역', 'from', v_p->'stations', 'to', v_c->'stations'); end if;
        if (v_c->>'elementary_zones')::numeric < (v_p->>'elementary_zones')::numeric * 0.99 then v_alerts := v_alerts || jsonb_build_object('sido', '*', 'what', '초등 학구', 'from', v_p->'elementary_zones', 'to', v_c->'elementary_zones'); end if;
        if (v_c->>'elementary_schools')::numeric < (v_p->>'elementary_schools')::numeric * 0.99 then v_alerts := v_alerts || jsonb_build_object('sido', '*', 'what', '초등학교', 'from', v_p->'elementary_schools', 'to', v_c->'elementary_schools'); end if;
        continue;
      end if;
      if r.prev is null then continue; end if;
      if (v_c->>'complexes')::numeric < (v_p->>'complexes')::numeric then v_alerts := v_alerts || jsonb_build_object('sido', r.sido, 'what', '단지 수 줄어듦', 'from', v_p->'complexes', 'to', v_c->'complexes'); end if;
      if (v_c->>'fp_removed')::numeric > 0 then v_alerts := v_alerts || jsonb_build_object('sido', r.sido, 'what', '단지 사라짐', 'to', v_c->'fp_removed'); end if;
      if (v_c->>'fp_changed')::numeric >= 20 and (v_c->>'fp_changed')::numeric > (v_p->>'complexes')::numeric * 0.01 then v_alerts := v_alerts || jsonb_build_object('sido', r.sido, 'what', '기존 단지 내용 바뀜(이름·주소·좌표·있던 학교·역 등)', 'to', v_c->'fp_changed', 'of', v_p->'complexes'); end if;
      if (v_c->>'places')::numeric < (v_p->>'places')::numeric - greatest(2, (v_p->>'places')::numeric * 0.001) then v_alerts := v_alerts || jsonb_build_object('sido', r.sido, 'what', '실거래 장소 줄어듦', 'from', v_p->'places', 'to', v_c->'places'); end if;
      -- 매매: a new month drops the oldest month: compare with what yesterday had inside today's window (trades_next).
      v_tbase := case when not v_rolled then coalesce((v_p->>'trades')::numeric, 0) else (v_p->>'trades_next')::numeric end;
      -- 전월세: one day drops every day: compare with what yesterday had inside today's window (rents_keep).
      -- Missing on the first day of this rule: skip the check that day.
      v_rbase := (v_p->>'rents_keep')::numeric;
      if v_tbase is not null and coalesce((v_c->>'trades')::numeric, 0) < v_tbase * 0.99 then v_alerts := v_alerts || jsonb_build_object('sido', r.sido, 'what', case when v_rolled then '매매 1% 넘게 줄어듦(달 바뀜 감안)' else '매매 1% 넘게 줄어듦' end, 'from', v_tbase, 'to', v_c->'trades'); end if;
      if v_rbase is not null and coalesce((v_c->>'rents')::numeric, 0) < v_rbase * 0.99 then v_alerts := v_alerts || jsonb_build_object('sido', r.sido, 'what', '전월세 1% 넘게 줄어듦(1년 창 하루 밀림 감안)', 'from', v_rbase, 'to', v_c->'rents'); end if;
      if (v_c->>'recommend_rows')::numeric < (v_p->>'recommend_rows')::numeric * 0.97 then v_alerts := v_alerts || jsonb_build_object('sido', r.sido, 'what', '추천 바탕 3% 넘게 줄어듦', 'from', v_p->'recommend_rows', 'to', v_c->'recommend_rows'); end if;
    end loop;
    for r in select y.sido from app.region_daily y where y.day = v_prev and y.sido <> '*'
             and not exists (select 1 from app.region_daily t where t.day = v_day and t.sido = y.sido) loop
      v_alerts := v_alerts || jsonb_build_object('sido', r.sido, 'what', '시도 자료가 통째로 사라짐');
    end loop;
  end if;

  delete from app.region_daily where day < v_day - 400;
  return jsonb_build_object('day', v_day, 'prev', v_prev, 'alerts', v_alerts,
    'today', (select jsonb_object_agg(sido, metrics) from app.region_daily where day = v_day));
end;
$function$;
