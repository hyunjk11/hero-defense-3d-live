// 이메일·비밀번호로 즉시 가입·로그인하는 화면과 메인 메뉴
import { Snd } from '../audio/audio.js';
import { $ } from '../core/util.js';
import { G } from '../core/state.js';
import * as Acc from '../account/account.js';
const esc = s =>
  String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); // flow.js 와 같은 정의 (util.esc 는 null → '' 이라 그대로 둠)
// 화면 전환(show)은 flow.js 가 가진 SCREENS 상태 — initAuth 로 받음
let H = { show: () => {} };
let busy = false;
function message(text, kind = 'error') {
  $('lgMsg').textContent = text;
  $('lgMsg').dataset.kind = kind;
}
export function initAuth(h) {
  H = h;
  $('lgEmail').addEventListener('input', () => message(''));
}
// 2026-12-15: 접속 = 터치 후 바로 마을. 로비(메뉴 화면)를 거치지 않는다. switching = 시작 화면의 '계정 변경'
const toTown = () => (H.town ? H.town() : toMenu());
// 다시 접속(저장된 세션 있음): 로그인 창을 띄우지 않고 시작 화면에서 자동 로그인 → 바로 마을. 실패했을 때만 로그인 창
const PRESS_TEXT = '화면을 누르거나 아무 키나 눌러 시작';
let entering = false;
async function quietLogin() {
  const press = $('introPress');
  entering = true;
  if (press) press.textContent = '접속 중…';
  let ok = false;
  try {
    ok = await Acc.autoLogin();
  } catch {
    ok = false;
  }
  entering = false;
  if (press) press.textContent = PRESS_TEXT;
  if (ok) {
    toTown();
    return;
  }
  H.show('login');
  refreshLogin();
  message(Acc.A.msg || '세션이 만료되었습니다. 다시 로그인해 주세요.');
}
export async function afterIntro(switching = false) {
  if (entering) return;
  Snd.unlock();
  Snd.play('confirm');
  if (!switching && !Acc.hasSession() && Acc.A.mode === 'guest') {
    toTown();
    return;
  }
  if (!switching && Acc.hasSession()) {
    await quietLogin();
    return;
  }
  H.show('login');
  refreshLogin();
  message('');
  if (Acc.hasSession()) {
    message(switching ? '계정 확인 중…' : '자동 로그인 중…', 'info');
    setBusy(true);
    const ok = await Acc.autoLogin();
    setBusy(false);
    if (ok && switching) {
      try {
        await Acc.signOut();
      } catch (e) {
        message(e.message || String(e));
        return;
      }
      refreshLogin();
      message('다른 계정으로 로그인해 주세요.', 'info');
      return;
    }
    if (ok) {
      toTown();
      return;
    }
    message(Acc.A.msg || '세션이 만료되었습니다. 다시 로그인해 주세요.');
  }
}
function setBusy(b) {
  busy = b;
  document.querySelectorAll('#scr_login button, #scr_login input').forEach(x => (x.disabled = b));
}
export function refreshLogin() {
  const st = $('lgStatus');
  if (st) st.textContent = Acc.A.user ? `로그인됨: ${Acc.A.user.email}` : '';
}
export async function doAuth(kind) {
  if (busy || !['in', 'up'].includes(kind)) return; // Enter 입력도 버튼과 같은 잠금을 사용한다.
  const email = $('lgEmail').value.trim(),
    pw = $('lgPw').value;
  Snd.play('ui');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    message('이메일을 정확히 입력해 주세요.');
    return;
  }
  if (pw.length < 6) {
    message('비밀번호는 6자 이상이어야 합니다.');
    return;
  }
  setBusy(true);
  message(kind === 'up' ? '회원가입 중…' : '로그인 중…', 'info');
  try {
    await (kind === 'up' ? Acc.signUp(email, pw) : Acc.signIn(email, pw));
    Snd.play('confirm');
    message('');
    $('lgPw').value = '';
    toTown();
  } catch (e) {
    message(e.message || String(e));
    Snd.play('error');
  } finally {
    setBusy(false);
  }
}
export function toMenu() {
  H.show('menu');
  refreshMenu();
}
export function refreshMenu() {
  if ($('scr_menu')?.classList?.contains('hidden')) return;
  const s = Acc.load(),
    A = Acc.A;
  $('mnAcct').innerHTML = A.user
    ? `<b data-native-emoji>${esc(A.user.email)}</b><br><span class="sync s_${A.sync}">${Acc.syncText()}</span>`
    : `<b>게스트</b><br><span class="sync">이 기기에만 저장됩니다</span>`;
  if (document.activeElement !== $('mnNick')) $('mnNick').value = s.nick || '';
  $('mnCont').disabled = false;
  $('mnSummary').innerHTML = `영혼석 <b>${s.souls}</b> · 최고 웨이브 <b>${s.bestWave}</b> · 출정 ${s.stats.runs}회`;
  $('mnAuth').textContent = A.user ? '계정 변경 (로그아웃)' : '로그인 / 회원가입';
}
