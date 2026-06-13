# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

더치페이 · N빵 정산 계산기 MVP. 빌드 스텝 없는 바닐라 HTML/CSS/JS이며, 전역 `~/.claude/CLAUDE.md` 규칙(한국어 응답, 4칸 들여쓰기, 접근성·보안 기준 등)을 따른다. 향후 Next.js 확장 가능성 있음.

---

## 명령어

| 목적 | 명령 |
|------|------|
| 앱 실행 | `index.html` 더블클릭 (또는 `python3 -m http.server` 후 브라우저) — **빌드 불필요** |
| 린트 | `npm run lint` (htmlhint) |
| 빌드(=HTML 검증) | `npm run build` (html-validate) — 정적 사이트라 산출물 생성이 아니라 검증 게이트 |
| 테스트 | `npm test` (`node --test`, 자동 탐색) |
| 단일 테스트 | `node --test --test-name-pattern="1원 손실"` (이름 정규식) |

`npm install`로 devDependency(htmlhint, html-validate) 설치가 선행돼야 lint/build가 동작한다. 테스트는 의존성 없이 Node 내장 러너만 사용한다.

---

## 아키텍처 (큰 그림)

### calc.js — 단일 출처 + 이중 타깃 (가장 중요)
정산 계산 로직 전부는 `calc.js` 한 곳에 있다. 이 파일은 **UMD 패턴**으로 작성되어 두 환경에서 동시에 동작한다:
- **브라우저**: `index.html`이 클래식 `<script src="calc.js">`로 로드 → `window.Calc` 전역으로 노출
- **Node 테스트**: `test/calc.test.mjs`가 `import Calc from "../calc.js"`로 `module.exports`를 가져옴

이 구조의 이유가 핵심이다 — 계산 로직을 테스트 가능하게 분리하면서도 **`file://` 더블클릭 실행을 유지**하기 위함이다. ES module(`import/export`)로 바꾸면 브라우저가 `file://`에서 CORS로 차단해 더블클릭 실행이 깨진다. **따라서 calc.js를 ESM으로 전환하거나 index.html에서 `type="module"`로 import하지 말 것.** 클래식 스크립트 + UMD를 유지해야 한다.

### index.html — 자기완결형 단일 페이지
UI(CSS), 마크업, DOM 제어 스크립트가 모두 인라인. **유일한 외부 의존이 `calc.js`다.** 계산을 직접 인라인으로 다시 구현하지 말고 항상 `Calc.perPerson` / `Calc.computeOwe`에 위임한다(중복 로직 방지). 두 가지 모드:
- **균등 N빵**: `equalState`(팁·끝전 단위) + 입력 → `Calc.perPerson`
- **항목별 정산**: `people[]`/`items[]` 상태(항목별 참여자는 `Set`) → `Calc.computeOwe`. DOM 렌더는 전체 재렌더 방식

### 금액 계산 불변식 (테스트로 강제)
통화는 **정수(원) 기준**으로 다뤄 부동소수 오차를 제거한다. 두 불변식을 깨지 말 것 (`test/calc.test.mjs`가 검증):
- `perPerson`: 끝전 단위로 **올림(ceil)** → 걷히는 금액이 총액보다 **모자라지 않음**을 보장
- `computeOwe`: 나머지 1원을 앞쪽 참여자에게 분배 → **참여자 부담액 합 === 분배 총액** (1원 손실 없음)

입력은 calc.js 내부에서 정규화된다(음수→0, 인원 소수→floor, 인원 0→1로 분모 0 방지).

---

## 프리커밋 게이트 (Claude 훅)

`.claude/settings.json`의 `PreToolUse(Bash)` 훅 → `.claude/hooks/pre-commit-check.sh`. Claude가 실행하는 `git commit` 직전에 **lint → build → test**를 돌리고, 실패 시 `exit 2`로 커밋을 차단한다. `git commit --no-verify`로 우회 가능. (터미널에서 사람이 직접 치는 커밋은 가로채지 않는다 — Claude의 Bash 도구 호출에만 적용.) 새 세션에서 settings.json 변경이 반영되려면 `/hooks`를 한 번 열거나 재시작이 필요할 수 있다.

---

## 하네스: 코드 품질 (리뷰 + 브라우저 QA)

**목표:** 코드 변경분을 정적 리뷰(버그·보안·접근성·성능·단순화 + 전역 컨벤션)하고, 앱을 브라우저에서 실제 구동해 e2e 검증한다.

**트리거 (서브 에이전트 모드, `model: "opus"`):**
- **정적 리뷰** — "리뷰해줘", "변경 검토", "방금 작성한 코드 봐줘", "PR 리뷰", "재리뷰" → `code-reviewer` (`review-changes` 스킬)
- **브라우저 e2e** — "브라우저로 테스트", "앱 띄워서 확인", "실제로 눌러봐", "UI 동작 확인", "e2e 검증", "다시 e2e" → `browser-qa` (`browser-test` 스킬, Playwright MCP)

두 에이전트는 상보적이다(정적 분석 ↔ 실제 구동). 단순 질문은 직접 응답 가능.

**구성:**
- 에이전트: `.claude/agents/code-reviewer.md`, `.claude/agents/browser-qa.md`
- 스킬: `.claude/skills/review-changes/SKILL.md`, `.claude/skills/browser-test/SKILL.md`

**변경 이력:**
| 날짜 | 변경 내용 | 대상 | 사유 |
|------|----------|------|------|
| 2026-06-13 | 초기 구성 (코드 리뷰 스킬 + 서브 에이전트) | review-changes, code-reviewer | 코드 리뷰 하네스 신규 구축 |
| 2026-06-13 | 브라우저 QA 확장 (e2e 스킬 + QA 에이전트) | browser-test, browser-qa | Playwright MCP 기반 브라우저 e2e 검증 추가 |
