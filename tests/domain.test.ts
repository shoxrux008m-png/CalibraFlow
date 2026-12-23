import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, dueStatus, latestFor, labToday, validateDates, type Calibration } from '../src/domain.ts';

test('status includes today and day 30', () => {
  const today = '2026-12-23';
  assert.equal(dueStatus(null,today),'No date');
  assert.equal(dueStatus('2026-12-22',today),'Overdue');
  assert.equal(dueStatus(today,today),'Due soon');
  assert.equal(dueStatus(addDays(today,30),today),'Due soon');
  assert.equal(dueStatus(addDays(today,31),today),'Active');
});
test('laboratory date respects timezone and calendar transitions', () => {
  const instant = new Date('2026-12-23T23:30:00Z');
  assert.equal(labToday('Asia/Tashkent',instant),'2026-12-24');
  assert.equal(labToday('America/Los_Angeles',instant),'2026-12-23');
  assert.equal(addDays('2028-02-28',1),'2028-02-29');
});
test('date validation rejects impossible, future and reversed dates', () => {
  assert.ok(validateDates('2026-02-30',null,'2026-12-23'));
  assert.ok(validateDates('2026-12-24',null,'2026-12-23'));
  assert.ok(validateDates('2026-12-20','2026-12-19','2026-12-23'));
  assert.ok(validateDates('2026-12-20','2026-02-31','2026-12-23'));
  assert.equal(validateDates('2026-12-20','2026-12-20','2026-12-23'),null);
});
test('latest ignores voids and resolves ties by creation time and id', () => {
  const base = { equipment_id:'e',calibrated_on:'2026-12-01',created_at:'2026-12-02T00:00:00Z',voided_at:null } as Calibration;
  const records = [{...base,id:'a'},{...base,id:'b'},{...base,id:'c',voided_at:'2026-12-04'},{...base,id:'d',equipment_id:'other'}];
  assert.equal(latestFor(records,'e')?.id,'b');
});
