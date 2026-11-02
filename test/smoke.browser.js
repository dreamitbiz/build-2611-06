/* 브라우저에 실제로 띄워 화면이 그려지는지 본다 — node test/smoke.browser.js
 * 규칙 테스트가 다 통과해도 app.js 오타 하나면 빈 화면이 된다. playwright 가 없으면 건너뛴다. */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path');
var chromium;
try { chromium = require('playwright').chromium; }
catch (e) { console.log('playwright 가 없어 화면 연기 테스트를 건너뜁니다.'); process.exit(0); }
var ROOT = path.join(__dirname, '..');
var MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
var srv = http.createServer(function (q, s) {
  var p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(p, function (e, b) { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(b); });
});
var passed = 0, failed = 0;
function ok(c, label, d) { if (c) passed++; else { failed++; console.log('  X ' + label + (d ? '  ' + d : '')); } }
srv.listen(0, async function () {
  var base = 'http://127.0.0.1:' + srv.address().port + '/';
  var br = await chromium.launch();
  var ctx = await br.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  var pg = await ctx.newPage();
  var errs = []; pg.on('pageerror', function (e) { errs.push(e.message); });
  try {
    await pg.goto(base);
    await pg.click('#btn-sample');
    await pg.waitForSelector('#items tbody tr', { timeout: 5000 });
    ok(await pg.isVisible('#s-status'), '진행 현황 영역이 열린다');
    var rows = await pg.$$eval('#items tbody tr', function (t) { return t.length; });
    ok(rows >= 30, '검증항목 30여 줄이 그려진다', rows);
    ok(await pg.$$eval('#items .st-late', function (t) { return t.length; }) > 0, '지연 판정이 보인다');
    ok(await pg.$$eval('#items .nolink', function (t) { return t.length; }) > 0, '산출물 미등록 표시가 보인다');
    ok(await pg.$$eval('#by-model tbody tr', function (t) { return t.length; }) === 3, '기종별 표 3줄');
    // 기종 줄을 누르면 그 기종만
    await pg.click('#by-model tbody tr:first-child');
    var cnt = await pg.textContent('#f-count');
    ok(/^1[12] \//.test(cnt), '기종 줄을 누르면 그 기종 항목만', cnt);
    // 판정 근거 표기
    ok(await pg.$$eval('#items .tag.calc', function (t) { return t.length; }) > 0, '계산 근거 표시');
    // EIM
    var eim = await pg.inputValue('#eim-text');
    ok(/주요 지연 이슈/.test(eim) && /일 지연/.test(eim), 'EIM 요약에 지연 이슈', eim.slice(0, 60));
    await pg.click('#btn-eim-copy');
    await pg.waitForFunction(function () { return /복사/.test(document.getElementById('eim-msg').textContent); }, null, { timeout: 3000 });
    ok(/복사했습니다/.test(await pg.textContent('#eim-msg')), 'EIM 요약 복사');
    // 메일 — 기본 D-7
    var drafts = await pg.$$eval('#drafts .draft', function (t) { return t.length; });
    ok(drafts >= 1, 'D-7 대상 초안이 만들어진다', drafts);
    var href = await pg.getAttribute('#drafts .d-mailto', 'href');
    ok(/^mailto:[^?]+@example\.com\?subject=/.test(href), 'mailto 링크', href.slice(0, 60));
    var body = await pg.inputValue('#drafts .d-body');
    ok(!/\{(담당자|기종|항목|기한)\}/.test(body) && /님 안녕하세요/.test(body), '본문 변수가 치환된다');
    // 템플릿 편집이 초안에 반영된다
    await pg.fill('#m-subject', '[테스트] {담당자} / {기종} / {기한}');
    await pg.click('#btn-drafts');
    var subj = await pg.inputValue('#drafts .d-subj');
    ok(/^\[테스트\] .+ \/ .+ \/ \d{4}-\d\d-\d\d$/.test(subj), '고친 템플릿이 초안에 반영', subj);
    // 지연 대상 → 지연 템플릿
    await pg.selectOption('#m-mode', 'late');
    ok(await pg.inputValue('#m-tpl') === 'late', '지연 대상은 지연 템플릿으로 바뀐다');
    ok(/항목 <b>6<\/b>건/.test(await pg.innerHTML('#m-target')), '지연 대상 6건');
    ok(await pg.isHidden('#m-n'), '지연 대상에서는 n 입력이 숨는다');
    // 기준일 변경이 판정을 바꾼다
    var late0 = await pg.$$eval('#totals .s-late b', function (t) { return t[0].textContent; });
    await pg.fill('#ref', '2099-01-01'); await pg.dispatchEvent('#ref', 'change');
    var late1 = await pg.$$eval('#totals .s-late b', function (t) { return t[0].textContent; });
    ok(+late1 > +late0, '기준일을 늦추면 지연이 는다', late0 + '→' + late1);
    // 엑셀 내보내기
    var dl = pg.waitForEvent('download');
    await pg.click('#btn-export');
    var f = await dl;
    ok(/^VPD_진행현황_.+\.xlsx$/.test(f.suggestedFilename()), '엑셀 내보내기', f.suggestedFilename());
    // 예제 엑셀을 내려받아 다시 올리면 같은 건수로 읽힌다(파일 읽기 경로)
    var dl2 = pg.waitForEvent('download');
    await pg.click('#btn-sample-xlsx');
    var fp = await (await dl2).path();
    await pg.setInputFiles('#file', { name: 'VPD_검증항목_예제.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: fs.readFileSync(fp) });
    await pg.waitForFunction(function () { return /VPD_검증항목_예제\.xlsx/.test(document.getElementById('data-status').textContent); }, null, { timeout: 5000 });
    ok(/^34 \/ 34건$/.test(await pg.textContent('#f-count')), '엑셀로 올려도 34건', await pg.textContent('#f-count'));
    // 360px 가로 넘침 없음
    await pg.setViewportSize({ width: 360, height: 800 });
    var over = await pg.evaluate(function () {
      var W = document.documentElement.clientWidth, bad = [];
      document.querySelectorAll('main *').forEach(function (el) {
        var r = el.getBoundingClientRect(); if (!r.width) return;
        for (var p = el.parentElement; p; p = p.parentElement) { var ox = getComputedStyle(p).overflowX; if (ox === 'auto' || ox === 'scroll') return; }
        if (r.right > W + 1) bad.push(el.tagName + '.' + el.className);
      });
      return bad.slice(0, 5);
    });
    ok(!over.length, '360px 가로 넘침 없음', over.join(', '));
    await pg.goto(base + 'guide.html');
    ok(/판정 규칙/.test(await pg.textContent('main')), '사용법 페이지');
  } catch (e) { failed++; console.log('  X 예외: ' + e.message); }
  ok(!errs.length, '페이지 오류 없음', errs.join(' | '));
  await br.close(); srv.close();
  console.log('\n화면 통과 ' + passed + ' · 실패 ' + failed);
  process.exit(failed ? 1 : 0);
});
