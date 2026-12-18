// 화면 아래 짧은 알림(토스트). 버튼 하나(예: "되돌리기")를 붙일 수 있다.
// 글자는 textContent로만 넣는다(사용자 입력이 섞여도 HTML로 해석되지 않음).
const box = () => document.getElementById('toast');
let timer = null;

/**
 * @param {string} text
 * @param {{ duration?: number, action?: { label: string, onClick: () => void } }} [options]
 */
export function showToast(text, { duration = 2200, action } = {}) {
  const el = box();
  const message = document.createElement('span');
  message.textContent = text;
  el.replaceChildren(message);
  if (action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'toast-action';
    button.textContent = action.label;
    button.addEventListener('click', () => {
      hideToast();
      action.onClick();
    });
    el.append(button);
  }
  el.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(hideToast, duration);
}

export function hideToast() {
  clearTimeout(timer);
  box().hidden = true;
  box().replaceChildren();
}
