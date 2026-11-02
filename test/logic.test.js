/* 판정 규칙 고정 — node test/logic.test.js
 * 지연·임박 판정이 하루만 어긋나도 엉뚱한 사람에게 독촉 메일이 간다. 손으로 센 값과 대조한다. */
'use strict';
var V = require('../js/vpd.js');
var passed = 0, failed = 0;
function ok(c, label, detail) { if (c) passed++; else { failed++; console.log('  X ' + label + (detail ? '\n      ' + detail : '')); } }
function eq(g, w, label) { ok(JSON.stringify(g) === JSON.stringify(w), label, '기대: ' + JSON.stringify(w) + '  실제: ' + JSON.stringify(g)); }

// 날짜
eq(V.fmt(V.toDate('2026-11-02')), '2026-11-02', 'ISO 날짜');
eq(V.fmt(V.toDate('2026.11.2')), '2026-11-02', '점 구분 날짜');
eq(V.fmt(V.toDate('2026년 11월 2일')), '2026-11-02', '한글 날짜');
eq(V.fmt(V.toDate(46328)), '2026-11-02', '엑셀 일련번호');
eq(V.toDate('2026-02-30'), null, '없는 날짜는 거른다');
eq(V.diffDays(V.toDate('2026-11-09'), V.toDate('2026-11-02')), 7, '날짜 차이 7일');

// 상태 낱말
eq(V.statusKind(' 완 료 '), 'done', '공백 섞인 「완료」');
eq(V.statusKind('진행중'), 'progress', '「진행중」 = 진행');
eq(V.statusKind('보류'), 'hold', '「보류」');
eq(V.statusKind('검토 예정'), 'other', '모르는 상태');
eq(V.statusKind(''), '', '빈 상태');

// 열 이름 별칭 + 경고
var raw = [
  { '모델': 'A', '항목': '강도 해석', '부서': '해석', '담당': '갑', '메일': 'a@x.com', '기한': '2026-11-09', '완료일': '', '산출물': '', '상태': '' },
  { '모델': 'A', '항목': '간섭 검토', '부서': '설계', '담당': '', '메일': 'bad', '기한': '', '완료일': '어제', '산출물': '', '상태': '모름' },
  { '모델': '', '항목': '', '담당': '' },
  { '모델': 'A', '항목': '강도 해석', '부서': '해석', '담당': '갑', '기한': '2026-11-10' }
];
var n = V.normalize(raw);
eq(n.items.length, 3, '빈 줄만 빠지고 나머지는 남는다');
eq(n.items[0].plan && V.fmt(n.items[0].plan), '2026-11-09', '「기한」 열을 계획일로 읽는다');
eq(n.items[1].owner, '(미지정)', '담당자가 없으면 (미지정)');
ok(n.issues.some(function (s) { return /3행.*계획일/.test(s); }), '계획일 없음 경고(행 번호 포함)', n.issues.join(' / '));
ok(n.issues.some(function (s) { return /완료일을 날짜로/.test(s); }), '완료일 형식 경고');
ok(n.issues.some(function (s) { return /이메일 형식/.test(s); }), '이메일 형식 경고');
ok(n.issues.some(function (s) { return /상태 「모름」/.test(s); }), '모르는 상태 경고');
ok(n.issues.some(function (s) { return /5행.*2행과 겹칩니다/.test(s); }), '중복 항목 경고');

// 판정 — 기준일 2026-11-02, 임박 7일
var REF = '2026-11-02';
function J(o, ref, d) { return V.judge(Object.assign({ status: '', link: '' }, o, { plan: V.toDate(o.plan), done: V.toDate(o.done) }), ref || REF, d); }
eq(J({ plan: '2026-11-01' }).state, 'late', '어제가 기한 = 지연');
eq(J({ plan: '2026-11-01' }).lateDays, 1, '지연 1일');
eq(J({ plan: '2026-11-02' }).state, 'soon', '오늘이 기한 = 임박(D-day)');
eq(V.dday(J({ plan: '2026-11-02' })), 'D-day', 'D-day 표기');
eq(J({ plan: '2026-11-09' }).state, 'soon', 'D-7 = 임박(경계 포함)');
eq(J({ plan: '2026-11-10' }).state, 'notstarted', 'D-8 = 미착수');
eq(J({ plan: '2026-11-10', status: '진행중' }).state, 'progress', 'D-8 + 진행중 = 진행');
eq(J({ plan: '2026-11-10' }, REF, 10).state, 'soon', '임박 기준을 10일로 바꾸면 D-8 도 임박');
eq(J({ plan: '2026-10-20', status: '진행중' }).state, 'late', '진행중이어도 기한이 지나면 지연');
var d1 = J({ plan: '2026-10-20', done: '2026-10-25', link: 'http://x' });
eq([d1.state, d1.basis, d1.lateDone, d1.lateDays], ['done', 'doc', true, 5], '기한 뒤 완료 = 완료(지연 완료 5일), 근거는 문서');
eq(J({ plan: '2026-10-20', done: '2026-11-05' }).state, 'late', '완료일이 기준일보다 뒤면 그 시점엔 아직 미완료');
eq(J({ plan: '2026-10-20', done: '2026-11-05' }, '2026-11-06').state, 'done', '기준일을 옮기면 완료로 바뀐다');
eq(J({ plan: '2026-10-20', status: '완료' }).state, 'done', '완료일 없이 상태만 「완료」 = 완료');
eq(J({ plan: '2026-10-20', status: '보류' }).state, 'hold', '보류는 지연으로 세지 않는다');
eq(J({ plan: '' }).state, 'nodate', '계획일 없음 = 기한 없음');
eq(J({ plan: '2026-11-20' }).basis, 'calc', '기한 대비 판정은 「계산」 근거');
// 산출물 미등록
eq(J({ plan: '2026-10-20', status: '완료' }).noLink, true, '완료인데 링크 없음 = 산출물 미등록');
eq(J({ plan: '2026-10-20' }).noLink, true, '지연인데 링크 없음 = 산출물 미등록');
eq(J({ plan: '2026-11-20' }).noLink, false, '기한 전 항목은 미등록으로 보지 않는다');
eq(J({ plan: '2026-10-20', status: '완료', link: '\\\\share\\vpd\\a.pptx' }).noLink, false, '공유 폴더 경로도 등록으로 본다');

// 예제: 가짜 기종 3개 × 30여 항목, 기준일 = 예제 기준일
var s = V.sample(REF);
var sn = V.normalize(s), js = V.judgeAll(sn.items, REF, 7);
var models = js.map(function (j) { return j.model; }).filter(function (m, i, a) { return a.indexOf(m) === i; });
eq(models.length, 3, '예제 기종 3개');
ok(js.length >= 30 && js.length <= 40, '예제 항목 30여 개', js.length);
ok(models.every(function (m) { return /가상/.test(m); }), '예제 기종 이름에 「가상」 표기');
var t = V.totals(js);
eq([t.total, t.done, t.late, t.soon, t.progress, t.notstarted, t.hold, t.nodate], [34, 9, 6, 9, 3, 3, 3, 1], '예제 판정 분포');
eq(t.total, V.STATES.reduce(function (a, k) { return a + t[k]; }, 0), '판정 합계 = 전체(빠지는 항목 없음)');
eq(t.rate, Math.round(9 / 31 * 1000) / 10, '완료율은 보류를 빼고 계산');
eq(t.noLink, 9, '예제 산출물 미등록 9건(완료 3 + 지연 6)');
var bm = V.groupBy(js, 'model');
eq(bm.map(function (b) { return b.total; }), [11, 11, 12], '기종별 항목 수');
var bo = V.groupBy(js, 'owner');
eq(bo.reduce(function (a, b) { return a + b.total; }, 0), js.length, '담당자별 합계 = 전체');

// EIM 요약
var e = V.eim(js, REF, { top: 3 });
eq(e.topLate.length, 3, '상위 3건만');
ok(e.topLate[0].lateDays >= e.topLate[1].lateDays && e.topLate[1].lateDays >= e.topLate[2].lateDays, '지연일 큰 순');
ok(/전체 6건/.test(e.text), '상위만 보일 때 전체 건수를 함께 적는다');
ok(/기준일 2026-11-02/.test(e.text), '요약에 기준일');

// 대상자 추출
var d7 = V.targets(js, 'dn', 7);
eq(d7.length, 3, 'D-7 정확히 = 기종마다 1건');
ok(d7.every(function (j) { return j.daysLeft === 7; }), 'D-7 대상은 남은 날 7');
eq(V.targets(js, 'within', 7).length, t.soon, '7일 이내 = 임박 건수');
eq(V.targets(js, 'late').length, 6, '지연 대상');
eq(V.targets(js, 'nolink').length, 9, '산출물 미등록 대상');
var g = V.byOwner(V.targets(js, 'late'));
eq(g.reduce(function (a, x) { return a + x.items.length; }, 0), 6, '담당자로 묶어도 건수 그대로');

// 메일 치환
var f = V.fill('{담당자}님 {기종} {항목} {기한} {오타}', { 담당자: '갑', 기종: 'A', 항목: '강도', 기한: '2026-11-09' });
eq(f.text, '갑님 A 강도 2026-11-09 {오타}', '변수 치환, 모르는 변수는 그대로');
eq(f.unknown, ['오타'], '모르는 변수를 알린다');
var grp = { owner: '갑', email: 'a@x.com', dept: '해석', items: [
  Object.assign({ model: 'A', item: '강도', noLink: false }, J({ plan: '2026-11-09' })),
  Object.assign({ model: 'B', item: '피로', noLink: false }, J({ plan: '2026-11-05' }))] };
grp.items.forEach(function (x) { x.plan = V.toDate(x.daysLeft === 7 ? '2026-11-09' : '2026-11-05'); });
grp.items.sort(function (a, b) { return a.plan - b.plan; });
var vv = V.varsFor(grp, REF);
eq([vv['항목'], vv['기한'], vv['기종'], vv['건수']], ['피로 외 1건', '2026-11-05', 'B, A', '2'], '여러 건이면 「외 n건」, 기한은 가장 이른 날');
var dr = V.drafts([grp], V.TEMPLATES[0], REF, 'lead@x.com')[0];
ok(/^갑님 안녕하세요/.test(dr.body) && dr.unknown.length === 0, '기본 템플릿에 남는 변수 없음', dr.unknown.join(','));
ok(dr.mailto.href.indexOf('mailto:a@x.com?cc=lead%40x.com&subject=') === 0, 'mailto 받는 사람·참조·제목', dr.mailto.href.slice(0, 60));
ok(/%0D%0A/.test(dr.mailto.href), 'mailto 본문 줄바꿈은 CRLF');
eq(V.mailto('a@x.com', '', '제목', new Array(800).join('가')).long, true, '긴 본문은 mailto 길이 경고');

// AI 요청 모양(선택 기능 — 네트워크 없이 모양만)
var ra = V.aiRequest('anthropic', 'k', 'sys', 'u');
eq([ra.body.model, ra.headers['x-api-key'], ra.headers['anthropic-version'], ra.headers['anthropic-dangerous-direct-browser-access']], ['claude-haiku-5-5', 'k', '2023-06-01', 'true'], 'Anthropic 요청 헤더·모델');
var ro = V.aiRequest('openai', 'k', 'sys', 'u');
eq([ro.url, ro.body.model, ro.headers.Authorization], ['https://api.openai.com/v1/chat/completions', 'gpt-4o-mini', 'Bearer k'], 'OpenAI 요청');
eq(V.aiText('anthropic', { content: [{ type: 'text', text: '가' }, { type: 'text', text: '나' }] }), '가나', 'Anthropic 응답 읽기');
eq(V.aiText('openai', { choices: [{ message: { content: '다' } }] }), '다', 'OpenAI 응답 읽기');

// 내보내기
var xr = V.exportRows(js);
eq(xr.length, js.length + 1, '현황 시트 = 머리줄 + 항목');
ok(xr.slice(1).every(function (r) { return /^(문서|계산): /.test(r[10]); }), '모든 줄에 판정 근거(문서/계산) 표기');

console.log('\n규칙 통과 ' + passed + ' · 실패 ' + failed);
process.exit(failed ? 1 : 0);
