import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const signupPage = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const inlineScript = signupPage.split('<script>')[1].split('</script>')[0];
const serverScript = readFileSync(new URL('../apps-script/Signup.gs', import.meta.url), 'utf8');
const data = {firstName:'Sample', lastName:'Tester', email:'member@example.test', phone:'', password:'fictional-only', acceptedTerms:true};

function page({ failure = false, value, connected = true } = {}) {
  const elements = new Map();
  const get = (id) => {
    if (!elements.has(id)) elements.set(id, { value:'', checked:false, disabled:false, addEventListener() {},
      classList:{ add() {}, remove() {} }, style:{} });
    return elements.get(id);
  };
  for (const [key, value] of Object.entries({
    firstNameInput:data.firstName, lastNameInput:data.lastName, signupEmail:data.email,
    signupPass:data.password, confirmPass:data.password
  })) get(key).value = value;
  get('termsCheck').checked = true;
  const calls = [], notices = [], timers = [];
  let pass, fail, complete;
  const runner = {
    withSuccessHandler(fn) { pass = fn; return this; },
    withFailureHandler(fn) { fail = fn; return this; },
    registerSavingsMember(payload) {
      calls.push(payload);
      complete = () => failure ? fail(new Error('not exposed')) : pass(value);
    }
  };
  const sandbox = createContext({
    document:{getElementById:get, documentElement:{style:{setProperty() {}}}, addEventListener() {}},
    fetch() { throw new Error('Signup must not use the legacy network path'); },
    google: connected ? {script:{run:runner}} : undefined,
    setInterval() {}, setTimeout(fn) { timers.push(fn); }
  });
  runInContext(inlineScript, sandbox);
  sandbox.showToast = (message, kind) => notices.push({message, kind});
  return {run:() => sandbox.handleSignup(), finish:() => complete(), get, calls, notices, timers};
}

test('confirmed pending response clears the form and returns to the login flow', async () => {
  const p = page({value:{ok:true,status:'pending_approval'}});
  const pending = p.run();
  assert.equal(p.get('signUpBtn').disabled, true);
  assert.equal(p.notices.length, 0);
  assert.equal(p.calls[0].acceptedTerms, true);
  await p.run();
  assert.equal(p.calls.length, 1);
  p.finish();
  await pending;
  assert.equal(p.notices[0].kind, 'success');
  assert.equal(p.get('signupEmail').value, '');
  assert.equal(p.get('signUpBtn').disabled, false);
  assert.equal(p.timers.length, 1);
});

for (const value of [undefined, {ok:false}, {ok:true}, {ok:true,status:'approved'}, {ok:'true',status:'pending_approval'}]) {
  test('unconfirmed or malformed service response leaves the form intact: '+JSON.stringify(value), async () => {
    const p = page({value});
    const pending = p.run();
    p.finish();
    await pending;
    assert.equal(p.notices[0].kind, 'error');
    assert.equal(p.get('signupEmail').value, data.email);
    assert.equal(p.get('signUpBtn').disabled, false);
    assert.equal(p.timers.length, 0);
  });
}

test('missing Apps Script bridge does not send a request', async () => {
  const p = page({connected:false});
  await p.run();
  assert.equal(p.calls.length, 0);
  assert.equal(p.notices[0].kind, 'error');
  assert.equal(p.get('signupEmail').value, data.email);
});

test('RPC failure re-enables the button without showing success', async () => {
  const p = page({failure:true});
  const pending = p.run();
  p.finish();
  await pending;
  assert.equal(p.notices[0].kind, 'error');
  assert.equal(p.timers.length, 0);
  assert.equal(p.get('signUpBtn').disabled, false);
});

test('server rejects missing service, invalid input and unconfirmed writes', () => {
  const sandbox = createContext({});
  runInContext(serverScript, sandbox);
  assert.equal(sandbox.registerSavingsMember(data).ok, false);
  let calls = 0;
  sandbox.createPendingRegistration_ = () => { calls++; return {created:false,status:'pending_approval'}; };
  assert.equal(sandbox.registerSavingsMember({...data,acceptedTerms:false}).ok, false);
  assert.equal(sandbox.registerSavingsMember({...data,email:'invalid'}).ok, false);
  assert.equal(calls, 0);
  assert.equal(sandbox.registerSavingsMember(data).ok, false);
  assert.equal(calls, 1);
  sandbox.createPendingRegistration_ = () => { throw new Error('private failure'); };
  assert.equal(JSON.stringify(sandbox.registerSavingsMember(data)), '{"ok":false}');
});

test('server reports pending only on confirmed save and never returns member details', () => {
  const sandbox = createContext({createPendingRegistration_(input) {
    assert.equal(input.email, data.email);
    return {created:true,status:'pending_approval',privateField:'not exposed'};
  }});
  runInContext(serverScript, sandbox);
  assert.equal(JSON.stringify(sandbox.registerSavingsMember(data)), '{"ok":true,"status":"pending_approval"}');
});
