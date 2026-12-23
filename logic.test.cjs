const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, 'logic.js'), 'utf8');
const {dayKey, weekKey, plan} = Function(source + '\nreturn {dayKey, weekKey, plan};')();

const sunday = new Date('2027-01-04T07:59:59.999+08:00');
const monday = new Date(sunday.getTime() + 1);
assert.equal(dayKey(sunday), '2027-01-03');
assert.equal(weekKey(sunday), '2026-12-28');
assert.equal(dayKey(sunday), '2027-01-03');
assert.equal(dayKey(monday), '2027-01-04');
assert.equal(weekKey(monday), '2027-01-04');
assert.equal(weekKey(new Date('2024-03-01')), '2024-02-26');

const counts = Object.freeze([35,28,10,32,26,19,24,13,47,12,56]);
assert.deepEqual(plan(counts, 21, 7), {
  ready: 10, remaining: 14, missing: 4,
  needed: [0,0,4,0,0,0,0,1,0,2,0], next: 2, surplus: 0
});
assert.equal(plan([9,0,1], 10, 0).next, 0);
assert.equal(plan(counts, 21, 11).next, -1);
assert.equal(plan(counts, 21, 12).surplus, 1);
assert.equal(plan(counts, 21, 21).surplus, 10);
assert.deepEqual(plan([1,2], 21, 22), {
  ready: 1, remaining: 0, missing: 0, needed: [0,0], next: -1, surplus: 1
});
assert.equal(plan(Array(11).fill(0), 21, 0).missing, 21);
console.log('UTC calendar and Museum planning tests passed.');
