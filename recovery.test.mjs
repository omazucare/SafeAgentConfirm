import test from 'node:test';
import assert from 'node:assert/strict';
import { readAuthState, passwordError } from './auth-state.mjs';

test('URL errors override tokens and never claim confirmation', () => {
  const state = readAuthState(new URL('https://example.test/#error=access_denied&error_code=otp_expired&type=recovery&access_token=test-token'));
  assert.deepEqual(state, { mode: 'expired' });
  assert.deepEqual(readAuthState(new URL('https://example.test/')), { mode: 'request' });
  assert.deepEqual(readAuthState(new URL('https://example.test/#type=recovery')), { mode: 'request' });
});

test('password confirmation and length validation', () => {
  assert.ok(passwordError('short', 'short'));
  assert.ok(passwordError('long-password', 'different-password'));
  assert.equal(passwordError('long-password', 'long-password'), '');
});

let caseId = 0;
async function page(fragment, respond) {
  const nodes = new Map();
  function node(id) {
    if (!nodes.has(id)) nodes.set(id, {
      textContent: '', hidden: true, disabled: false,
      elements: { email: { value: 'test@example.test' }, password: { value: '' }, confirmation: { value: '' } },
      handlers: {},
      addEventListener(name, handler) { this.handlers[name] = handler; },
      querySelector() { return node(`${id}-button`); },
      reportValidity() { return true; },
      reset() { for (const field of Object.values(this.elements)) field.value = ''; },
    });
    return nodes.get(id);
  }
  const url = new URL(`https://safe-agent-confirm.vercel.app/${fragment}`);
  const calls = [];
  let scrubbed = false;
  const originals = Object.fromEntries(['document', 'location', 'history', 'fetch'].map(k => [k, globalThis[k]]));
  globalThis.document = { querySelector: node };
  globalThis.location = url;
  globalThis.history = { replaceState(_state, _unused, path) { assert.equal(path, '/'); scrubbed = true; } };
  globalThis.fetch = async (address, options) => {
    assert.ok(scrubbed, 'URL tokens must be removed before the first request');
    calls.push({ address, options });
    return respond(address, options);
  };
  await import(`./recovery.mjs?case=${++caseId}`);
  await new Promise(resolve => setImmediate(resolve));
  return {
    node, calls,
    async submit(id) { await node(id).handlers.submit({ preventDefault() {} }); },
    restore() { for (const [key, value] of Object.entries(originals)) globalThis[key] = value; },
  };
}

const response = (status, data) => ({ ok: status >= 200 && status < 300, status, json: async () => data });

test('expired links never call authentication or show a password form', async () => {
  const ui = await page('#error=access_denied&error_code=otp_expired', () => assert.fail('Unexpected request'));
  try {
    assert.equal(ui.calls.length, 0);
    assert.equal(ui.node('#password-form').hidden, true);
    assert.equal(ui.node('#request-form').hidden, false);
    assert.match(ui.node('#message').textContent, /만료/);
  } finally { ui.restore(); }
});

test('invalid recovery token fails closed', async () => {
  const ui = await page('#type=recovery&access_token=test-token&refresh_token=unused', () => response(401, {}));
  try {
    assert.equal(ui.node('#password-form').hidden, true);
    assert.equal(ui.node('#request-form').hidden, false);
    assert.equal(ui.calls.length, 1);
  } finally { ui.restore(); }
});

test('recovery validates with server before allowing password update', async () => {
  const ui = await page('#type=recovery&access_token=test-token&refresh_token=unused', (_url, options) => response(200, { id: 'test-user' }));
  try {
    assert.equal(ui.node('#password-form').hidden, false);
    const fields = ui.node('#password-form').elements;
    fields.password.value = 'long-password'; fields.confirmation.value = 'different-password';
    await ui.submit('#password-form');
    assert.equal(ui.calls.length, 1);
    fields.confirmation.value = fields.password.value;
    await ui.submit('#password-form');
    assert.equal(ui.calls[1].options.method, 'PUT');
    assert.equal(ui.calls[1].options.headers.Authorization, 'Bearer test-token');
    assert.equal(ui.calls[1].options.credentials, 'omit');
    assert.equal(ui.node('#password-form').hidden, true);
    assert.equal(fields.password.value, '');
    assert.match(ui.node('#title').textContent, /변경 완료/);
    await ui.submit('#password-form');
    assert.equal(ui.calls.length, 2, 'Token must be discarded after success');
  } finally { ui.restore(); }
});

test('request email returns a generic non-enumerating success and exact redirect', async () => {
  const ui = await page('', () => response(200, {}));
  try {
    await ui.submit('#request-form');
    const request = ui.calls[0];
    assert.equal(new URL(request.address).searchParams.get('redirect_to'), 'https://safe-agent-confirm.vercel.app/');
    assert.equal(request.options.method, 'POST');
    assert.equal(request.options.headers.Authorization, undefined);
    assert.match(ui.node('#message').textContent, /계정이 있으면/);
  } finally { ui.restore(); }
});

test('confirmation is not a password recovery form', async () => {
  const ui = await page('#type=signup&access_token=test-token', () => response(200, { id: 'test-user' }));
  try {
    assert.match(ui.node('#title').textContent, /인증 확인 완료/);
    assert.equal(ui.node('#password-form').hidden, true);
  } finally { ui.restore(); }
});
