import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatGreetingLine,
  formatRealTimeDateAndClock,
  getGreetingParts,
  getIndonesianDayGreeting,
  getUserGreetingName,
} from './greeting';

test('getIndonesianDayGreeting maps hours to pagi, siang, sore, malam', () => {
  assert.equal(getIndonesianDayGreeting(new Date(2026, 11, 8, 5, 30)), 'Selamat Pagi');
  assert.equal(getIndonesianDayGreeting(new Date(2026, 11, 8, 10, 59)), 'Selamat Pagi');
  assert.equal(getIndonesianDayGreeting(new Date(2026, 11, 8, 11, 0)), 'Selamat Siang');
  assert.equal(getIndonesianDayGreeting(new Date(2026, 11, 8, 14, 59)), 'Selamat Siang');
  assert.equal(getIndonesianDayGreeting(new Date(2026, 11, 8, 15, 0)), 'Selamat Sore');
  assert.equal(getIndonesianDayGreeting(new Date(2026, 11, 8, 17, 59)), 'Selamat Sore');
  assert.equal(getIndonesianDayGreeting(new Date(2026, 11, 8, 18, 0)), 'Selamat Malam');
  assert.equal(getIndonesianDayGreeting(new Date(2026, 11, 8, 2, 15)), 'Selamat Malam');
});

test('formatGreetingLine appends Google user name only when signed in', () => {
  const morning = new Date(2026, 11, 8, 8, 15, 0);
  assert.equal(formatGreetingLine(morning, null), 'Selamat Pagi');
  assert.equal(
    formatGreetingLine(morning, { displayName: 'Affan Maulana', email: 'affan@gmail.com' }),
    'Selamat Pagi, Affan Maulana'
  );
  assert.equal(
    getUserGreetingName({ displayName: '', email: 'affan.m@gmail.com' }),
    'affan.m'
  );
  assert.equal(
    getUserGreetingName({
      displayName: null,
      email: null,
      providerData: [{ displayName: 'Affan' }],
    }),
    'Affan'
  );
});

test('getGreetingParts returns structured greeting, name, and contextual subtitle', () => {
  const night = new Date(2026, 11, 8, 21, 0, 0);
  const parts = getGreetingParts(night, { displayName: 'Affan', email: 'affan@gmail.com' });
  assert.equal(parts.greeting, 'Selamat Malam');
  assert.equal(parts.userName, 'Affan');
  assert.ok(parts.subtitle.length > 10);
});

test('formatRealTimeDateAndClock pads HH:MM:SS cleanly', () => {
  const d = new Date(2026, 11, 8, 4, 7, 9);
  const { dateLabel, timeLabel } = formatRealTimeDateAndClock(d);
  assert.ok(dateLabel.includes('2026'));
  assert.equal(timeLabel, '04:07:09');
});
