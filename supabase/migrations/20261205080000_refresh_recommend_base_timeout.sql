-- 2026-12-05 추천 바탕 새로 고침(app.refresh_recommend_base)에 시간 제한 10분.
--
-- 왜: 공장 market 작업의 recommend 단계가 12-05 05시대에 "canceling statement due to statement timeout"(121초)로 멈췄다.
-- 함수에 시간 제한이 따로 없어 부르는 역할(service_role)의 기본 제한 120초를 받는데, 걸리는 시간이
-- 11-24 83초 → 12-01 109초 → 12-04 102초로 늘어 120초를 넘었다. 한 함수라 7개 표가 모두 되돌려져 어제 자료로 남았다.
-- 바꾸는 것: 시간 제한만. 본문은 그대로. 되돌리기: alter function app.refresh_recommend_base() reset statement_timeout;
alter function app.refresh_recommend_base() set statement_timeout to '600s';
