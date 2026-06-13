// 정산 계산 로직 (단일 출처).
// 브라우저: 클래식 <script src="calc.js">로 로드되어 window.Calc 로 노출 (file:// 더블클릭 호환).
// Node: require / ESM import 시 module.exports 로 노출되어 테스트에서 사용.
(function (root, factory) {
    "use strict";
    const api = factory();
    if (typeof module !== "undefined" && module.exports) {
        module.exports = api; // Node (CommonJS)
    } else {
        root.Calc = api; // 브라우저 전역 (Node에선 전역 오염 방지)
    }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
    "use strict";

    // 입력 정규화: 통화는 정수(원) 기준으로 다뤄 부동소수 오차를 제거한다.
    const toAmount = (v) => Math.max(0, Math.round(Number(v) || 0)); // 0 이상 정수 원
    const toCount = (v) => Math.max(1, Math.floor(Number(v) || 1)); // 1 이상 정수
    const toUnit = (v) => Math.max(1, Math.floor(Number(v) || 1)); // 끝전 단위(1 이상)
    const toPct = (v) => Math.max(0, Number(v) || 0);

    // 균등 N빵: 봉사료 포함 총액을 인원으로 나누고, 끝전 단위로 올림한다.
    // 올림이므로 걷히는 금액이 총액보다 모자라지 않음을 보장한다.
    function perPerson(total, people, tipPct, roundUnit) {
        total = toAmount(total);
        people = toCount(people);
        const unit = toUnit(roundUnit);
        const grand = Math.round(total * (1 + toPct(tipPct) / 100)); // 봉사료 포함 총액(정수 원)
        const per = Math.ceil(grand / people / unit) * unit; // 1인당(끝전 올림)
        const collected = per * people; // 실제 걷히는 총액
        return { grand, per, collected, surplus: collected - grand };
    }

    // 항목별 정산: 각 항목 금액을 참여자 수로 나눠 누적한다.
    // 나머지(1원 단위)는 앞쪽 참여자에게 1원씩 배분해 "합 === 분배된 총액"을 보장한다.
    // people: [{ id, name }], items: [{ price, payers: [id, ...] }]
    function computeOwe(people, items) {
        const owe = {};
        people.forEach((p) => (owe[p.id] = 0));
        let total = 0;

        (items || []).forEach((it) => {
            const price = toAmount(it.price);
            const payers = (it.payers || []).filter((pid) => owe[pid] !== undefined);
            const n = payers.length;
            // 분배 대상이 없는 금액(참여자 0명)은 총액에도 넣지 않는다 → "부담액 합 === 총액" 유지
            if (n === 0 || price === 0) return;

            total += price;
            const base = Math.floor(price / n);
            const remainder = price - base * n; // 0 ~ n-1 원
            payers.forEach((pid, idx) => {
                owe[pid] += base + (idx < remainder ? 1 : 0);
            });
        });

        return { owe, total };
    }

    return { perPerson, computeOwe };
});
