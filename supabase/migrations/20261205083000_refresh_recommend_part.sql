-- 2026-12-05 추천 바탕을 표 하나씩 새로 고치는 함수 app.refresh_recommend_part(p_part text).
--
-- 왜: 공장 recommend 단계가 app.refresh_recommend_base()를 한 번에 부르는데 걸리는 시간이 154초까지 늘었다.
-- 함수 시간 제한(600초, 20261205080000)을 늘려도 API 관문이 먼저 끊는다("upstream request timeout").
-- 12-05에 표마다 따로 재 보니 recommend_base_all 51초, recommend_wolse_deps 34초, station_sido 25초,
-- area_type_facility 16초, rent_conversion_region 15초, search_names 7초, complex_pyeong 5초였다.
-- 공장(scripts/refresh-recommend.mjs)이 아래 순서대로 한 번에 하나씩 부른다. 순서와 내용은 refresh_recommend_base와 같고,
-- 'cleanup'은 그 함수 끝의 지우기 두 줄이다. refresh_recommend_base는 그대로 두므로 다른 곳에서 불러도 같다.
-- 되돌리기: drop function app.refresh_recommend_part(text); (공장 스크립트도 함께 되돌린다)

create or replace function app.refresh_recommend_part(p_part text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
 set statement_timeout to '300s'
as $function$
begin
  case p_part
    when 'rent_conversion_region' then refresh materialized view concurrently app.rent_conversion_region;
    when 'recommend_base_all' then refresh materialized view concurrently app.recommend_base_all;
    when 'recommend_wolse_deps' then refresh materialized view concurrently app.recommend_wolse_deps;
    when 'area_type_facility' then refresh materialized view concurrently app.area_type_facility;
    when 'complex_pyeong' then refresh materialized view concurrently app.complex_pyeong;
    when 'station_sido' then refresh materialized view concurrently app.station_sido;
    when 'search_names' then refresh materialized view concurrently app.search_names;
    when 'cleanup' then
      delete from app.outbound_clicks where created_at < now() - interval '1 year';
      delete from app.broker_verifications where status = 'rejected' and coalesce(reviewed_at, updated_at) < now() - interval '1 year';
    else raise exception 'refresh_recommend_part: 모르는 칸 %', p_part;
  end case;
end;
$function$;

revoke all on function app.refresh_recommend_part(text) from public, anon, authenticated;
grant execute on function app.refresh_recommend_part(text) to service_role;
