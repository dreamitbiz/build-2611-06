# build-2611-06 · VPD 운영 업무 보조

생성형 AI 업무자동화 전문가과정 **2차수** 수강생 프로젝트 06 — 기획 이정우.

**바로 쓰기: https://aebonlee.github.io/build-2611-06/**

가상검증 항목 관리 엑셀을 올리면 기종·담당자별 지연·임박·완료·미착수를 판정하고(기준일 선택),
EIM 회의 공유용 지연 이슈 요약과 담당자별 요청 메일 초안(템플릿 변수 치환, 복사·mailto)을 만듭니다.
산출물 링크가 빠진 항목을 따로 표시하고, 현황을 엑셀로 내보냅니다. 메일을 자동으로 보내지는 않습니다.
파일은 브라우저 안에서만 처리하며 서버로 올라가지 않습니다.

| 파일 | 역할 |
|---|---|
| `js/vpd.js` | 판정 엔진(정리·판정·집계·EIM 요약·대상 추출·메일 치환·AI 요청 모양) — 판정은 전부 여기 |
| `js/app.js` | 화면 |
| `test/logic.test.js` | 판정 규칙 테스트 `node test/logic.test.js` |
| `test/smoke.browser.js` | 화면 연기 테스트(playwright) |
| `CLAUDE.md` | 작업 지시서 + 기획서 원문 |

예제 데이터는 실제 사내 데이터가 아닙니다.

## 기획서 · 버전

- 사이트 「기획서」 페이지: https://aebonlee.github.io/build-2611-06/plan.html — 워드 판 내려받기
- 워드 판: `docs/기획서/build-2611-06_이정우_VPD운영업무보조_기획서_v<버전>.docx` (버전마다 남김)
- 원본: `docs/plan.json` → 생성기 `build-2611-00/tools/plandoc/make_plan.py` 로 워드·그림·plan.html·CHANGELOG.md 를 다시 만든다
- 버전을 올릴 때: `plan.json` 의 `version` 을 바꾸고 `versions` 맨 앞에 바뀐 점을 적은 뒤 생성기를 다시 돌린다
