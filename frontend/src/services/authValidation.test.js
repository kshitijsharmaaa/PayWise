import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getLoginFailureMessage,
  getRequestFailureMessage,
  isValidEmail,
  prepareLoginCredentials,
  validateLoginFields,
} from './authValidation.js';

test('login validation reports both required fields separately', () => {
  assert.deepEqual(validateLoginFields('', ''), {
    username: 'Username or email is required.',
    password: 'Password is required.',
  });
});

test('login validation catches a whitespace-only username and empty password', () => {
  assert.deepEqual(validateLoginFields('  ', ''), {
    username: 'Username or email is required.',
    password: 'Password is required.',
  });
  assert.deepEqual(validateLoginFields('paywise-user', ''), {
    password: 'Password is required.',
  });
  assert.deepEqual(validateLoginFields('', 'secret'), {
    username: 'Username or email is required.',
  });
});

test('login trims username whitespace without changing the password', () => {
  assert.deepEqual(prepareLoginCredentials('  paywise-user  ', ' pass word '), {
    username: 'paywise-user',
    password: ' pass word ',
  });
});

test('all credential failures use the same generic message', () => {
  const message = 'Invalid username/email or password.';
  assert.equal(getLoginFailureMessage({ response: { status: 401 } }), message);
  assert.equal(getLoginFailureMessage({ response: { status: 400 } }), message);
});

test('login connection and server failures are clearly identified', () => {
  assert.match(getLoginFailureMessage(new Error('offline')), /Unable to connect/);
  assert.match(getLoginFailureMessage({ response: { status: 503 } }), /Unable to connect/);
  assert.match(getRequestFailureMessage(new Error('offline')), /Unable to reach/);
});

test('email format validation accepts typical addresses and rejects malformed ones', () => {
  assert.equal(isValidEmail('employee@example.com'), true);
  assert.equal(isValidEmail(' employee@example.com '), true);
  assert.equal(isValidEmail('employee@'), false);
  assert.equal(isValidEmail('not-an-email'), false);
});
