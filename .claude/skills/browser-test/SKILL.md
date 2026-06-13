---
name: browser-test
description: >-
    이 N빵 계산기 앱(index.html)을 실제 브라우저에서 Playwright MCP로 구동·검증하는
    브라우저 e2e 테스트 스킬. "브라우저로 테스트", "앱 띄워서 확인", "실제로 눌러봐",
    "UI 동작 확인", "Playwright로 테스트", "e2e 검증", "화면에서 정산 맞는지 봐줘",
    "다시 e2e 돌려줘" 같은 요청이 나오면 반드시 이 스킬을 사용할 것. browser-qa
    에이전트가 사용하는 기본 절차다. 순수 계산 로직만 보는 `node --test`(단위 테스트)나
    정적 코드 리뷰(review-changes)와는 구분 — 이 스킬은 "브라우저에서 실제로 돌려보는" 검증이다.
---

# 브라우저 e2e 테스트 스킬 (browser-test)

이 앱을 **실제 브라우저에서 구동해 사용자 흐름이 동작하는지** 검증한다. 단위 테스트(`node --test`)는 `calc.js` 계산만 본다 — 이 스킬은 그 계산이 **화면에 올바르게 렌더되고, DOM 이벤트가 제대로 묶여 있는지**까지 확인한다.

## 환경 제약 (먼저 이해할 것 — 안 지키면 헛검증)

1. **`file://`는 차단된다.** Playwright(및 ES/CORS 정책)가 `file://` 접근을 막으므로 반드시 로컬 HTTP로 서빙한다: `python3 -m http.server <포트>` (백그라운드). `index.html`과 `calc.js` 둘 다 HTTP 200인지 확인한다 (calc.js가 안 뜨면 `Calc`가 undefined가 되어 전 기능이 죽는다).
2. **`favicon.ico` 404는 정상 노이즈다.** 콘솔 에러 판정에서 제외한다 — 그 외 에러가 있으면 실패로 본다.
3. **Playwright MCP는 같은 탭을 재사용한다.** 단계 간 DOM 상태(입력한 사람/항목)가 남는다. 깨끗한 시작이 필요하면 페이지를 새로 로드하고, "사람이 0명이어야 한다" 같은 가정을 검증할 땐 직전에 reload부터 한다. (이 함정 때문에 "추가 인원이 강제로 들어가 보이는" 착시가 생긴다 — 코드가 아니라 테스트 잔여 상태다.)
4. **클립보드 API는 localhost/비보안 컨텍스트에서 막힐 수 있다.** 앱은 `execCommand` 폴백 + 토스트로 결과를 알린다. 복사 검증은 실제 클립보드 읽기가 아니라 **토스트 문구(`#toast`)** 로 한다.
5. **항상 정리한다.** 검증 성공/실패와 무관하게 끝에 HTTP 서버를 종료(`pkill -f "http.server <포트>"`)하고 `.playwright-mcp/` 임시 폴더를 지운다.

## 워크플로우

1. **서빙** — 프로젝트 루트에서 `python3 -m http.server 8765 >/dev/null 2>&1 &` (사용 중이면 다른 포트). `curl`로 index.html·calc.js 둘 다 200 확인.
2. **로드 & 콘솔 점검** — `browser_navigate`로 `http://localhost:<포트>/index.html`. `browser_console_messages(level=error)`로 에러 확인 (favicon 404만 허용).
3. **핵심 흐름 검증** — 아래 "검증 흐름"을 순서대로 수행. 각 단계는 `browser_snapshot`(target으로 결과 영역 지정)으로 렌더값을 읽어 기대값과 대조한다.
4. **불변식 교차검증** — `browser_evaluate`로 `window.Calc`를 직접 호출해, **화면에 렌더된 값과 Calc 결과가 일치**하는지 교차 비교한다 (아래 "교차검증").
5. **정리** — 서버 종료 + `.playwright-mcp/` 삭제.
6. **리포트** — 아래 "출력 형식"으로 흐름별 PASS/FAIL + 콘솔 에러 + 총평.

## 셀렉터 맵

| 영역 | 셀렉터 |
|------|--------|
| 탭 | `#tab-equal`, `#tab-items` |
| 균등 입력 | `#totalAmount`, `#headcount`, `#plus`, `#minus` |
| 균등 칩 | `#tipChips .chip[data-tip]`, `#roundChips .chip[data-round]` |
| 균등 결과 | `#perPerson`, `#equalSub`, `#equalNote`, `#equalResult`, `#copyEqual` |
| 참여자 | `#personName`, `#addPerson`, `#peopleList`, `.person-tag button`(× 삭제) |
| 항목 | `#addItem`, `.item-card .name`, `.item-card .price`, `.item-card .chips .chip`(참여 토글), `.item-card .del`(🗑) |
| 정산 결과 | `#settlement`, `#itemsTotal`, `#copyItems` |
| 토스트 | `#toast` |

## 검증 흐름 (대표 케이스 — 입력은 상황에 맞게 변형)

### A. 균등 N빵
- `#totalAmount=84000`, `#headcount=4` → `#perPerson`이 **21,000원**.
- 인원 스테퍼: `#plus`/`#minus` 클릭 시 인원·1인당이 갱신.
- 칩: `#tipChips`에서 10% 선택 → 봉사료 반영(예: 84000→`#perPerson` 증가), `#roundChips` 100원 선택 → 끝전 올림 반영, `#equalNote`에 "여유 N원" 노출.

### B. 항목별 정산
- `#tab-items` 클릭 → `#personName`에 이름 입력 후 Enter로 2명 추가(예: 철수·영희).
- `#addItem` → `.item-card .price=30000`(전원 참여 기본) → `#settlement`에 각 **15,000원**, `#itemsTotal`에 **총 30,000원**.
- 참여 토글: 한 명을 `.item-card .chips .chip` 클릭해 제외 → 그 사람 0원, 나머지가 전액.
- **삭제 동작 확인**(중요): `.person-tag button`(×)로 사람 삭제 → `#peopleList`에서 사라지고 모든 항목 참여자에서도 빠짐. 항목 `.del`(🗑)로 항목 삭제.

### C. 복사
- `#copyEqual`/`#copyItems` 클릭 → `#toast`에 "복사했어요!" 또는(클립보드 차단 시) "복사 실패…" 문구. 토스트가 뜨는지로 판정.

### D. 엣지(회귀)
- 항목 하나의 참여자 칩을 **전부 해제** → 그 항목 금액이 `#itemsTotal`과 개인 부담액 합 **양쪽에서 제외**돼야 한다(합 === 총액 유지). 음수/소수 금액 입력 시 0 이상 정수로 정규화.

## 교차검증 (UI 표시값 ↔ Calc 불변식)

QA의 핵심은 "화면에 떴다"가 아니라 **"화면값이 진실(calc)과 일치한다"**이다. `browser_evaluate`로 양쪽을 동시에 본다:

- `window.Calc`가 객체로 존재(UMD 브라우저 타깃 정상 로드) — undefined면 calc.js 로드 실패.
- 균등: `#perPerson` 텍스트 == `Calc.perPerson(total, people, tip, round).per`를 `won()`한 값.
- 항목별: `#itemsTotal`의 숫자 == `Calc.computeOwe(...).total`, 그리고 `#settlement` 각 행의 합 == 그 total (**합 === 총액 불변식**).
- 끝전: `Calc.perPerson(...).collected >= grand` (걷는 돈이 모자라지 않음).

불일치가 나오면 "화면 렌더 ↔ 계산 로직" 경계면 버그다 — 어느 쪽이 틀렸는지(렌더 코드 vs calc) 함께 지적한다.

## 출력 형식

````markdown
## 🧪 브라우저 e2e 결과

**대상:** index.html @ localhost:<포트> · **콘솔 에러:** {favicon 외 N건}

| 흐름 | 결과 | 비고 |
|------|------|------|
| A. 균등 N빵 | ✅/❌ | 기대 vs 실제 |
| B. 항목별 정산 | ✅/❌ | |
| B-삭제 | ✅/❌ | 사람/항목 삭제 반영 |
| C. 복사 | ✅/❌ | 토스트 문구 |
| D. 엣지/회귀 | ✅/❌ | 합===총액 등 |
| 교차검증 | ✅/❌ | UI값 vs Calc |

### 총평
{전체 동작 가능 여부 + 실패/의심 항목 1~2개}
````

## 원칙

- **서빙 없이는 검증 없다** (file:// 금지), **검증 후 정리 필수**.
- **표시 ≠ 정답.** 항상 `window.Calc`와 교차 비교한다.
- **잔여 상태를 의심하라.** 깨끗한 가정을 검증할 땐 reload부터.
- **정직하게.** 못 돌린 흐름·환경 제약(클립보드 차단 등)은 그대로 보고한다.
