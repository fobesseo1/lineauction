import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCareer,linkSchool} from './schoolinfo-career-core.mjs';

const td=(t,v)=>`<td title="${t}" >${v}</td>`;
const middle=(sel='20254')=>`<option value="${sel}" selected>(4차)</option><table><tr><th>남</th>${td('졸업자',1)}</tr><tr><th >합계</th>${[
 ['졸업자',291],['진학자 일반고',241],['진학자 특성화고',19],['진학자 특수목적고 과학고',0],['진학자 특수목적고 외고국제고',9],['진학자 특수목적고 예고체고',3],
 ['진학자 특수목적고 마이스터고',0],['진학자 특수목적고 소계',12],['진학자 자율고 자율형사립고',15],['진학자 자율고 자율형공립고',0],['진학자 자율고 소계',15],
 ['진학자 기타',4],['진학자 진학자계',291],['취업자',0],['대안교육기관진학(학력미인정)',0],['무직 및 미상',0]].map(([t,v])=>td(t,v)).join('')}</tr></table>`;

test('개원중 2025: the 합계 row by cell title (자사고 15, 특목고 소계 12)', () => {
  const p = parseCareer(middle(), { year: 2025, level: 'middle' });
  assert.equal(p.ok, true);
  assert.deepEqual([p.values.graduates, p.values.general_hs, p.values.foreign_intl_hs, p.values.special_purpose_hs, p.values.autonomous_private_hs], [291, 241, 9, 12, 15]);
  assert.equal(p.sumMismatch, false);
  assert.deepEqual(p.unknown, []);
});

test('a page that fell back to another year is not taken for the asked year', () => {
  assert.equal(parseCareer(middle('20244'), { year: 2025, level: 'middle' }).ok, false);
});

test('high school 합 계 row with &nbsp;', () => {
  const html = `<tr><th>합&nbsp;계</th>${td('졸업자', 215)}${td('진학자 전문대학', 22)}${td('진학자 대학교', 91)}${td('진학자 국외진학 소계', 1)}${td('진학자 계', 114)}${td('취업자', 0)}${td('기타', 101)}</tr>`;
  const p = parseCareer(html, { year: 2025, level: 'high' });
  assert.deepEqual([p.values.graduates, p.values.university, p.values.advanced, p.values.other, p.sumMismatch], [215, 91, 114, 101, false]);
});

test('links by the shared code digits, else by name in the same 시군구', () => {
  const schools = [
    { school_code: 'S010000698', name: '개원중학교', kind: 'middle', region_code: '1168010300', address: '서울특별시 강남구 영동대로 101' },
    { school_code: 'S090000001', name: '한빛중학교', kind: 'middle', region_code: '4111110100', address: 'x' },
    { school_code: 'S090000002', name: '한빛중학교', kind: 'middle', region_code: '4146310100', address: 'y' },
  ];
  assert.equal(linkSchool({ level: 'middle', SHL_CD: 'B100000698', SHL_NM: '개원중학교' }, schools)?.school_code, 'S010000698');
  assert.equal(linkSchool({ level: 'middle', SHL_CD: 'J109999999', SHL_NM: '한빛중학교', ADDR_CD_ID: '4146310300' }, schools)?.school_code, 'S090000002');
  assert.equal(linkSchool({ level: 'middle', SHL_CD: 'J109999999', SHL_NM: '없는중학교', ADDR_CD_ID: '4146310300' }, schools), null);
});
