#!/usr/bin/env bash
# Claude Code PreToolUse 훅 — git commit 직전 lint → build → test 게이트.
# Bash 도구 호출마다 실행되며, git commit 명령이 아니면 즉시 통과한다.
# 검사 실패 시 exit 2 로 커밋(도구 호출)을 차단하고, 출력을 Claude에게 전달한다.
set -uo pipefail

# stdin(JSON)에서 실행될 명령 문자열을 추출
payload="$(cat)"
PY="$(command -v python3 || echo /usr/bin/python3)"
cmd="$(printf '%s' "$payload" | "$PY" -c 'import sys, json
try:
    print(json.load(sys.stdin).get("tool_input", {}).get("command", ""))
except Exception:
    print("")' 2>/dev/null)"

# git commit 명령이 아니면 통과
if ! printf '%s' "$cmd" | grep -Eq '(^|[^[:alnum:]_])git[[:space:]]+commit([[:space:]]|$)'; then
    exit 0
fi

# --no-verify 가 있으면 의도적 우회로 간주하고 통과 (git 관례와 동일)
if printf '%s' "$cmd" | grep -Eq -- '--no-verify'; then
    echo "ℹ️  --no-verify 감지 — 프리커밋 게이트를 건너뜁니다." >&2
    exit 0
fi

proj="${CLAUDE_PROJECT_DIR:-$(pwd)}"
cd "$proj" || { echo "프로젝트 디렉토리 이동 실패: $proj" >&2; exit 2; }

# 검사할 스크립트가 없으면(=프로젝트 설정 전) 통과
[ -f package.json ] || exit 0

echo "🔎 프리커밋 게이트: lint → build → test  ($proj)" >&2

run_step() {
    local name="$1"; shift
    echo "  ▶ $name" >&2
    if ! "$@" >&2; then
        echo "  ❌ $name 실패 — 커밋을 중단합니다. 위 출력을 고친 뒤 다시 커밋하세요." >&2
        echo "     (의도적 우회: git commit --no-verify)" >&2
        exit 2
    fi
}

run_step "lint"  npm run lint  --silent
run_step "build" npm run build --silent
run_step "test"  npm test      --silent

echo "  ✅ lint·build·test 전부 통과 — 커밋을 진행합니다." >&2
exit 0
