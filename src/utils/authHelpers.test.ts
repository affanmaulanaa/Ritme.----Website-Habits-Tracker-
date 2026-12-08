import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractAuthErrorCode,
  getGoogleAuthErrorGuidance,
  resolveSafeUserProfileFields,
} from './authHelpers';

test('extractAuthErrorCode reads Firebase auth code property and message fallback', () => {
  assert.equal(extractAuthErrorCode({ code: 'auth/popup-blocked' }), 'auth/popup-blocked');
  assert.equal(
    extractAuthErrorCode(new Error('Firebase: Error (auth/unauthorized-domain).')),
    'auth/unauthorized-domain'
  );
  assert.equal(extractAuthErrorCode(new Error('Unknown error')), '');
});

test('getGoogleAuthErrorGuidance tries redirect outside iframe when popup is blocked', () => {
  const res = getGoogleAuthErrorGuidance(
    { code: 'auth/popup-blocked' },
    { inIframe: false, hostname: 'ritme.app' }
  );
  assert.equal(res.shouldTryRedirect, true);
  assert.equal(res.suggestNewTab, false);
  assert.equal(res.ignore, false);
});

test('getGoogleAuthErrorGuidance suggests new tab inside iframe when popup is blocked', () => {
  const res = getGoogleAuthErrorGuidance(
    { code: 'auth/popup-blocked' },
    { inIframe: true, hostname: 'ais-dev.run.app' }
  );
  assert.equal(res.shouldTryRedirect, false);
  assert.equal(res.suggestNewTab, true);
  assert.equal(res.ignore, false);
});

test('getGoogleAuthErrorGuidance ignores user-closed popup and reports unauthorized-domain', () => {
  const closed = getGoogleAuthErrorGuidance(
    { code: 'auth/popup-closed-by-user' },
    { inIframe: true, hostname: 'localhost' }
  );
  assert.equal(closed.ignore, true);

  const unauth = getGoogleAuthErrorGuidance(
    { code: 'auth/unauthorized-domain' },
    { inIframe: false, hostname: 'custom.example.com' }
  );
  assert.ok(unauth.message.includes('custom.example.com'));
  assert.equal(unauth.ignore, false);
});

test('resolveSafeUserProfileFields extracts providerData and enforces firestore bounds', () => {
  const fields = resolveSafeUserProfileFields({
    displayName: null,
    email: null,
    photoURL: null,
    providerData: [
      {
        displayName: 'Affan Maulana',
        email: 'affanmaulana944@gmail.com',
        photoURL: 'https://lh3.googleusercontent.com/a/avatar',
      },
    ],
  });
  assert.equal(fields.displayName, 'Affan Maulana');
  assert.equal(fields.email, 'affanmaulana944@gmail.com');
  assert.equal(fields.photoURL, 'https://lh3.googleusercontent.com/a/avatar');
});
