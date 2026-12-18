// 로그인 / 회원가입 화면
import { checkNickname, checkPassword, checkEmail } from '/shared/auth-rules.js';
import * as api from './api.js';

const $ = (id) => document.getElementById(id);

export function initAuth({ onLoggedIn }) {
  const form = $('authForm');
  const fields = ['nickname', 'password', 'passwordConfirm', 'email'].map($);
  let mode = 'login';

  function setMode(next) {
    mode = next;
    const signup = mode === 'signup';
    $('loginTab').setAttribute('aria-pressed', String(!signup));
    $('signupTab').setAttribute('aria-pressed', String(signup));
    $('authTitle').textContent = signup ? '함께 시작해요!' : '반가워요!';
    $('authSubmit').textContent = signup ? '가입하고 시작하기' : '로그인';
    $('signupFields').hidden = !signup;
    $('password').autocomplete = signup ? 'new-password' : 'current-password';
    $('password').placeholder = signup ? '영문+숫자 8자 이상' : '비밀번호';
    clearError();
  }

  function clearError() {
    $('authError').hidden = true;
    for (const input of fields) input.removeAttribute('aria-invalid');
  }

  function showError(message, input) {
    $('authError').textContent = message;
    $('authError').hidden = false;
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      input.focus();
    }
  }

  // 입력 순서대로 Enter → 다음 칸, 마지막 칸 Enter → 제출(브라우저 기본)
  form.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || !(event.target instanceof HTMLInputElement)) return;
    const visible = fields.filter((input) => input.offsetParent !== null);
    const index = visible.indexOf(event.target);
    if (index >= 0 && index < visible.length - 1) {
      event.preventDefault();
      visible[index + 1].focus();
    }
  });

  form.addEventListener('input', clearError);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearError();
    const nickname = $('nickname').value;
    const password = $('password').value;

    if (mode === 'signup') {
      const nickProblem = checkNickname(nickname);
      if (nickProblem) return showError(nickProblem, $('nickname'));
      const pwProblem = checkPassword(password);
      if (pwProblem) return showError(pwProblem, $('password'));
      if (password !== $('passwordConfirm').value) return showError('비밀번호가 서로 달라요.', $('passwordConfirm'));
      const emailProblem = checkEmail($('email').value);
      if (emailProblem) return showError(emailProblem, $('email'));
    } else if (!nickname.trim() || !password) {
      return showError('닉네임과 비밀번호를 입력해 주세요.', nickname.trim() ? $('password') : $('nickname'));
    }

    const button = $('authSubmit');
    const label = button.textContent;
    button.disabled = true;
    button.textContent = '잠시만요…';
    try {
      const user = mode === 'signup'
        ? await api.signup({ nickname, password, email: $('email').value.trim() })
        : await api.login({ nickname, password });
      form.reset();
      setMode('login');
      onLoggedIn(user);
    } catch (error) {
      const message = error instanceof api.ApiError ? error.message : '잠시 후 다시 시도해 주세요.';
      showError(message, mode === 'signup' && error.status === 409 ? $('nickname') : null);
      $('password').value = '';
      if (mode === 'signup') $('passwordConfirm').value = '';
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  });

  $('loginTab').addEventListener('click', () => setMode('login'));
  $('signupTab').addEventListener('click', () => setMode('signup'));
  setMode('login');

  return { reset: () => { form.reset(); setMode('login'); } };
}
