'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('./tracker.js');

const today = '2028-05-01';
const cycle = { label: 'Example cycle', start: '2027-03-01', end: '2028-02-29', goal: 1.5 };
const first = { id: 'a', title: 'Team communication', provider: 'Example Education',
  completed: cycle.start, credit: 0.1, proof: true };
const last = { ...first, id: 'b', completed: cycle.end, credit: 0.2, proof: false };
const earlier = { ...first, id: 'c', completed: '2027-02-28', credit: 0.5 };
const later = { ...first, id: 'd', completed: '2028-03-01', credit: 1.5 };
const data = { version: 1, cycle, courses: [earlier, first, last, later] };

test('cycle includes both boundaries and excludes outside dates', () => {
  assert.deepEqual(T.filter(data), [last, first]);
  assert.deepEqual(T.filter(data, 'all'), [later, last, first, earlier]);
  assert.equal(data.courses[0].id, 'c');
});
test('decimal hours total exactly and missing proof is separate', () => {
  assert.deepEqual(T.totals(T.filter(data), cycle),
    { earned: 0.3, remaining: 1.2, percent: 20, missing: 1 });
});
test('exceeding a goal never loses hours or shows a negative balance', () => {
  assert.deepEqual(T.totals(data.courses, cycle),
    { earned: 2.3, remaining: 0, percent: 100, missing: 1 });
  assert.equal(T.totals([{ credit: 99.99, proof: true }], { goal: 100 }).percent, 99);
});
test('tracking without a cycle includes all courses without inventing a target', () => {
  assert.equal(T.filter({ ...data, cycle: null }).length, 4);
  assert.deepEqual(T.totals([]), { earned: 0, remaining: null, percent: null, missing: 0 });
});
test('search works with a certificate filter and ignores case', () => {
  assert.deepEqual(T.filter(data, 'cycle', ' EDUCATION ', true), [last]);
  assert.deepEqual(T.filter(data, 'cycle', 'communication'), [last, first]);
  assert.deepEqual(T.filter(data, 'cycle', 'other'), []);
});
test('calendar dates, cycle order and future completions are validated', () => {
  for (const completed of ['2027-02-29','2027-13-31','2028-05-02','01-12-2027',null]) {
    assert.throws(() => T.course({ ...first, completed }, today));
  }
  assert.throws(() => T.cycle({ ...cycle, end: '2026-12-31' }));
  assert.deepEqual(T.cycle(cycle), cycle);
});
test('check required fields and credit precision', () => {
  for (const credit of [-1, 0, 0.001, 1.005, 10000, '1', NaN, Infinity]) {
    assert.throws(() => T.course({ ...first, credit }, today));
  }
  for (const change of [{title:' '},{provider:'\n'},{proof:'true'},{id:'?'}]) {
    assert.throws(() => T.course({ ...first, ...change }, today));
  }
});
test('backup validation accepts valid data and rejects invalid records or duplicate IDs', () => {
  assert.deepEqual(T.check(JSON.parse(JSON.stringify(data)), today), data);
  assert.deepEqual(T.check(T.blank(), today), T.blank());
  for (const bad of [null, {}, { ...data, version: 2 }, { ...data, courses: [first, first] },
      { ...data, courses: [first, {}] }, { ...data, courses: Array(10001).fill(first) }]) {
    assert.throws(() => T.check(bad, today));
  }
});
test('CSV quotes commas, escapes quotes and neutralizes leading formula characters', () => {
  const output = T.csv([{ ...first, title: 'Care, "Part I"', provider: '=12+2' }]);
  assert.ok(output.includes('"Care, ""Part I"""'));
  assert.ok(output.includes("\"'=12+2\""));
  assert.ok(output.endsWith('"Yes"\r\n'));
});
