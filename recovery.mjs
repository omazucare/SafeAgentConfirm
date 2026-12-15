import { readAuthState, passwordError, authRequest } from './auth-state.mjs';

const title = document.querySelector('#title');
const message = document.querySelector('#message');
const requestForm = document.querySelector('#request-form');
const passwordForm = document.querySelector('#password-form');
let recoveryToken = null;
const state = readAuthState(new URL(location.href));
// Remove access/refresh tokens and errors before any network calls. No storage.
history.replaceState(null, '', location.pathname);

function showRequest(text) {
  recoveryToken = null;
  passwordForm.hidden = true;
  passwordForm.reset();
  requestForm.hidden = false;
  title.textContent = '비밀번호 재설정';
  message.textContent = text;
}

async function initialize() {
  if (state.mode === 'expired') {
    showRequest('링크가 만료됐거나 이미 사용되었습니다. 아래에서 새 재설정 메일을 요청한 뒤 가장 최근 메일을 열어 주세요.');
    return;
  }
  if (state.mode === 'request') {
    showRequest('앱에 가입한 이메일 주소로 새 비밀번호 재설정 메일을 요청하세요.');
    return;
  }
  title.textContent = '링크 확인 중';
  message.textContent = '안전하게 링크를 확인하고 있습니다.';
  const token = state.accessToken;
  delete state.accessToken;
  try {
    const user = await authRequest('/user', { token, signal: AbortSignal.timeout(15000) });
    if (!user.id) throw new Error('Missing authenticated user');
    if (state.mode === 'confirmation') {
      title.textContent = '이메일 인증 확인 완료';
      message.textContent = '앱으로 돌아가 로그인해 주세요.';
      return;
    }
    recoveryToken = token;
    passwordForm.hidden = false;
    title.textContent = '새 비밀번호 설정';
    message.textContent = '12자 이상의 새 비밀번호를 두 번 입력하세요.';
  } catch {
    showRequest('링크를 확인하지 못했습니다. 인터넷 연결을 확인하거나 새 재설정 메일을 요청해 주세요.');
  }
}

requestForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!requestForm.reportValidity()) return;
  const button = requestForm.querySelector('button');
  button.disabled = true;
  message.textContent = '메일을 요청하고 있습니다.';
  try {
    await authRequest(`/recover?redirect_to=${encodeURIComponent(`${location.origin}/`)}`, {
      method: 'POST', body: { email: requestForm.elements.email.value.trim() },
      signal: AbortSignal.timeout(15000),
    });
    message.textContent = '입력한 주소로 가입된 계정이 있으면 메일이 발송됩니다. 스팸함도 확인한 뒤 가장 최근 재설정 메일을 열어 주세요.';
  } catch (error) {
    message.textContent = error.status === 429
      ? '메일 요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요.'
      : '메일을 요청하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
  } finally {
    button.disabled = false;
  }
});

passwordForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!passwordForm.reportValidity() || !recoveryToken) return;
  const fields = passwordForm.elements;
  const validation = passwordError(fields.password.value, fields.confirmation.value);
  if (validation) { message.textContent = validation; return; }
  const button = passwordForm.querySelector('button');
  button.disabled = true;
  message.textContent = '새 비밀번호를 저장하고 있습니다.';
  try {
    await authRequest('/user', {
      method: 'PUT', token: recoveryToken, body: { password: fields.password.value },
      signal: AbortSignal.timeout(15000),
    });
    recoveryToken = null;
    passwordForm.reset();
    passwordForm.hidden = true;
    title.textContent = '비밀번호 변경 완료';
    message.textContent = '이제 SafeAgent 앱으로 돌아가 새 비밀번호로 로그인하세요.';
  } catch (error) {
    fields.password.value = '';
    fields.confirmation.value = '';
    if (error.status === 401 || error.status === 403) {
      showRequest('링크의 유효 시간이 지났습니다. 새 재설정 메일을 요청해 주세요.');
    } else if (error.status === 422 || error.status === 400) {
      message.textContent = '이 비밀번호를 사용할 수 없습니다. 기존과 다른 더 강한 비밀번호로 다시 입력해 주세요.';
    } else {
      message.textContent = '변경 결과를 확인하지 못했습니다. 앱에서 새 비밀번호로 로그인해 보고, 안 되면 다시 시도해 주세요.';
    }
  } finally {
    button.disabled = false;
  }
});

initialize();
