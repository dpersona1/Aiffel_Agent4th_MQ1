// 디자인 시안 미리보기(임시): 주소에 ?look=1~5 를 붙이면 그 시안 CSS를 얹는다. &demo=compare 면 예시 값으로 결과까지 보여 준다.
const params = new URLSearchParams(location.search);
const look = params.get('look');
if (/^[1-5]$/.test(look || '')) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `/css/looks/look-${look}.css`;
  document.head.append(link);
  if (params.get('demo') === 'compare') {
    window.addEventListener('load', () => setTimeout(() => {
      document.documentElement.dataset.theme = 'light';
      const guest = document.getElementById('guestButton');
      if (guest && !document.getElementById('authView').hidden) guest.click();
      document.getElementById('exampleButton')?.click();
      setTimeout(() => { document.getElementById('compareButton')?.click(); document.body.dataset.vw = innerWidth; }, 200);
    }, 300));
  }
}
