-- 학교알리미 13-다 '졸업생의 진로 현황' (11월 공시), 서울·경기·인천 중·고등학교 (2026-11-30, 선아파트 학군 점수용).
-- One row per school and disclosure year; the counts are the 합계 row. Middle-school columns are null for
-- high schools and the other way round. raw keeps every 합계 cell by the site's own cell title.
create table if not exists public.school_career_paths (
  schoolinfo_id text not null,                 -- 학교알리미 SHL_IDF_CD (uuid)
  disclosed_year integer not null,             -- 공시 연도 (2025 = 2025년 11월 공시, 2025년 2월 졸업생)
  level text not null check (level in ('middle','high')),
  school_code text,                            -- public.schools.school_code; null when not linked
  schoolinfo_code text,                        -- 학교알리미 SHL_CD (B10…, J10…, E10…)
  name text not null,
  address text,
  region_code text,                            -- 법정동 10자리 (ADDR_CD_ID)
  founding text,                               -- FNDN_SC_CD: 1 국립, 2 공립, 3 사립
  graduates integer,
  -- 중학교 진학처
  general_hs integer, vocational_hs integer,
  science_hs integer, foreign_intl_hs integer, arts_sports_hs integer, meister_hs integer, special_purpose_hs integer,
  autonomous_private_hs integer, autonomous_public_hs integer, autonomous_hs integer,
  other_hs integer,                            -- 기타 (영재학교, 외국인학교 등)
  advanced integer,                            -- 진학자 계
  alternative_school integer,                  -- 대안교육기관진학(학력미인정)
  -- 고등학교 진학처
  college integer,                             -- 전문대학
  university integer,                          -- 대학교 (4년제)
  abroad_college integer, abroad_university integer, abroad integer,
  -- 공통
  employed integer,
  other integer,                               -- 중: 무직자 및 미상 / 고: 기타
  raw jsonb not null default '{}'::jsonb,
  collected_at timestamptz not null default now(),
  primary key (schoolinfo_id, disclosed_year)
);
create index if not exists school_career_paths_school_code on public.school_career_paths (school_code, disclosed_year);
alter table public.school_career_paths enable row level security;
drop policy if exists school_career_paths_read on public.school_career_paths;
create policy school_career_paths_read on public.school_career_paths for select to anon, authenticated using (true);
grant select on public.school_career_paths to anon, authenticated;
