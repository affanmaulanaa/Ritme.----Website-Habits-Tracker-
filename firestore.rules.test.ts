import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesText = fs.readFileSync('firestore.rules', 'utf8');

test('rules declare rules_version 2 and default-deny catch-all', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2'/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('rules require email_verified and owner isolation for all collections', () => {
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /match \/users\/\{userId\}/);
  assert.match(rulesText, /allow list: if false;/);
  assert.match(rulesText, /match \/habits\/\{habitId\}/);
  assert.match(rulesText, /match \/habitLogs\/\{logId\}/);
});

test('rules enforce validation helpers on both create and update and lock immutable fields', () => {
  assert.match(rulesText, /isValidUserProfile\(incoming\(\), userId\)/);
  assert.match(rulesText, /isValidHabit\(incoming\(\), userId, habitId\)/);
  assert.match(rulesText, /isValidHabitLog\(incoming\(\), userId, logId\)/);
  assert.match(rulesText, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly/);
});
