// 정산 계산 로직 스모크 테스트.
// 실행: 프로젝트 루트에서 `npm test` (= node --test, 자동 탐색).
//       단일: node --test --test-name-pattern="..."  (calc.js를 ../calc.js로 import → 루트 기준 실행)
import { test } from "node:test";
import assert from "node:assert/strict";
import Calc from "../calc.js";

test("균등 N빵: 84,000원 / 4명 = 21,000원, 끝전 없음", () => {
    const r = Calc.perPerson(84000, 4, 0, 1);
    assert.equal(r.per, 21000);
    assert.equal(r.collected, 84000);
    assert.equal(r.surplus, 0);
});

test("균등 N빵: 나누어떨어지지 않으면 1원 단위 올림(모자라지 않음)", () => {
    const r = Calc.perPerson(85000, 7, 0, 1);
    assert.equal(r.per, 12143); // ceil(12142.857)
    assert.equal(r.collected, 85001);
    assert.equal(r.surplus, 1);
    assert.ok(r.collected >= r.grand, "걷히는 금액이 총액 이상이어야 한다");
});

test("균등 N빵: 봉사료 10%가 총액에 반영된다", () => {
    const r = Calc.perPerson(10000, 2, 10, 1);
    assert.equal(r.grand, 11000);
    assert.equal(r.per, 5500);
});

test("균등 N빵: 끝전 100원 단위 올림", () => {
    const r = Calc.perPerson(85000, 7, 0, 100);
    assert.equal(r.per, 12200); // ceil(121.428)*100
    assert.equal(r.collected, 85400);
    assert.equal(r.surplus, 400);
});

test("균등 N빵: 음수/소수 입력은 0 이상 정수로 정규화된다", () => {
    assert.equal(Calc.perPerson(-5000, 4, 0, 1).per, 0); // 음수 금액 → 0
    assert.equal(Calc.perPerson(12000, 2.7, 0, 1).per, Calc.perPerson(12000, 2, 0, 1).per); // 인원 floor
    assert.equal(Calc.perPerson(10000, 0, 0, 1).per, 10000); // 인원 0 → 1로 보정(분모 0 방지)
});

test("항목별 정산: 30,000원을 2명이 균등 분배 = 각 15,000원", () => {
    const people = [{ id: 1, name: "철수" }, { id: 2, name: "영희" }];
    const items = [{ price: 30000, payers: [1, 2] }];
    const { owe, total } = Calc.computeOwe(people, items);
    assert.equal(owe[1], 15000);
    assert.equal(owe[2], 15000);
    assert.equal(total, 30000);
});

test("항목별 정산: 1원 손실 없이 합 === 총액 (10,000원 / 3명)", () => {
    const people = [{ id: 1 }, { id: 2 }, { id: 3 }];
    const items = [{ price: 10000, payers: [1, 2, 3] }];
    const { owe } = Calc.computeOwe(people, items);
    const sum = owe[1] + owe[2] + owe[3];
    assert.equal(sum, 10000); // 3,334 + 3,333 + 3,333
    assert.equal(owe[1], 3334); // 나머지 1원은 앞 참여자에게
});

test("항목별 정산: 특정 항목에 일부만 참여하면 미참여자는 0원", () => {
    const people = [{ id: 1, name: "철수" }, { id: 2, name: "영희" }];
    const items = [{ price: 30000, payers: [1] }]; // 영희 제외
    const { owe } = Calc.computeOwe(people, items);
    assert.equal(owe[1], 30000);
    assert.equal(owe[2], 0);
});

test("항목별 정산: 여러 항목 누적 + 합 보존", () => {
    const people = [{ id: 1 }, { id: 2 }, { id: 3 }];
    const items = [
        { price: 30000, payers: [1, 2, 3] }, // 각 10,000
        { price: 10000, payers: [1, 2] }, // 각 5,000
    ];
    const { owe, total } = Calc.computeOwe(people, items);
    assert.equal(total, 40000);
    assert.equal(owe[1] + owe[2] + owe[3], 40000);
    assert.equal(owe[3], 10000);
});

test("항목별 정산: 참여자 0명·유령 id 항목은 총액·분배 모두에서 제외 (합 === 총액 유지)", () => {
    const people = [{ id: 1 }, { id: 2 }];
    const items = [
        { price: 10000, payers: [1, 2] }, // 정상
        { price: 500, payers: [] }, // 참여자 전원 해제
        { price: 300, payers: [99] }, // 명단에 없는 유령 id만
    ];
    const { owe, total } = Calc.computeOwe(people, items);
    assert.equal(total, 10000); // 미배정 금액(500+300)은 총액에서 제외
    assert.equal(owe[1] + owe[2], total); // "부담액 합 === 총액" 불변식 유지
});
