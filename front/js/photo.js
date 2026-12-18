// 상품 사진: 찍기·가져오기·끌어다 놓기·Ctrl+V, 미리보기와 삭제.
// 사진은 이 브라우저 안에만 있고 서버로 보내지 않는다. 사진이 들어오면 글자를 읽어 가격·용량·개수를 채운다(M5).
import { readText } from './ocr.js';
import * as api from './api.js';
import { extractCandidates } from '/shared/ocr-extract.js';

const $ = (id) => document.getElementById(id);
const won = (v) => `${v.toLocaleString('ko-KR')}원`;
let fillFields = () => {}; // compare-ui가 넘겨준다: (side, {price?, qty?, unit?, pack?}) => void
const jobs = { A: 0, B: 0 }; // 사진을 지우거나 바꾸면 번호가 올라가 늦게 온 결과를 버린다
const MAX_BYTES = 10 * 1024 * 1024;
const SIDES = ['A', 'B'];
const photos = { A: null, B: null }; // { file, url }

function show(side) {
  const photo = photos[side];
  const preview = $(`photoPreview${side}`);
  if (photo) preview.src = photo.url;
  else preview.removeAttribute('src');
  preview.hidden = !photo;
  $(`photoPlaceholder${side}`).hidden = Boolean(photo);
  $(`photoRemove${side}`).hidden = !photo;
  $(`photoTile${side}`).setAttribute('aria-label', photo ? `상품 ${side} 사진 다시 찍기` : `상품 ${side} 사진 찍기`);
}

function message(side, text, kind = 'error') {
  $(`photoMsg${side}`).textContent = text;
  $(`photoMsg${side}`).hidden = !text;
  $(`photoMsg${side}`).dataset.kind = kind;
}

function setChoices(side, prices) {
  const box = $(`photoChoices${side}`);
  box.replaceChildren();
  for (const v of prices.slice(0, 3)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chip';
    button.textContent = won(v);
    button.setAttribute('aria-label', `판매가를 ${won(v)}으로 바꾸기`);
    button.addEventListener('click', () => {
      fillFields(side, { price: v });
      message(side, `판매가를 ${won(v)}으로 바꿨어요.`, 'ok');
    });
    box.append(button);
  }
  box.hidden = box.childElementCount === 0;
}

/** 사진을 긴 변 1600px JPEG로 줄여 base64로(보내는 양 줄이기) */
async function shrink(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
  return { image: dataUrl.slice(dataUrl.indexOf(',') + 1), mime: 'image/jpeg' };
}

function showResult(side, { price, otherPrices = [], qty, unit, pack }) {
  if (!price && !qty) {
    message(side, '가격을 찾지 못했어요. 직접 입력해 주세요.', 'error');
    return;
  }
  fillFields(side, { price: price || undefined, qty: qty || undefined, unit: qty ? unit : undefined, pack: pack || undefined });
  const unitText = { l: 'L', ml: 'mL', ea: '개' }[unit] || unit;
  const parts = [price && `판매가 ${won(price)}`, qty && `용량 ${qty}${unitText}`, pack > 1 && `${pack}개`].filter(Boolean);
  message(side, `${parts.join(' · ')} 채웠어요. 맞는지 확인해 주세요.${otherPrices.length ? ' 다른 가격:' : ''}`, 'ok');
  setChoices(side, otherPrices);
}

async function readPhoto(side, file) {
  const job = ++jobs[side];
  setChoices(side, []);
  message(side, '사진 속 가격을 읽는 중…', 'info');
  // ① 서버(Gemini)로 빠르고 정확하게 → ② 안 되면 이 브라우저 안에서(Tesseract)
  try {
    const result = await api.readPhoto(await shrink(file));
    if (job !== jobs[side]) return;
    if (result.price || result.qty) {
      showResult(side, result);
      return;
    }
  } catch {
    if (job !== jobs[side]) return;
  }
  message(side, '사진 속 글자를 읽는 중… (처음엔 10초쯤 걸려요)', 'info');
  try {
    let found = extractCandidates(await readText(file));
    if (job !== jobs[side]) return; // 그사이 사진이 바뀜
    if (!found.price.length) {
      // 가격표처럼 글자가 띄엄띄엄 있으면 다른 방식으로 한 번 더
      message(side, '한 번 더 꼼꼼히 읽는 중…', 'info');
      const again = extractCandidates(await readText(file, { sparse: true }));
      if (job !== jobs[side]) return;
      found = {
        price: again.price,
        qty: found.qty.length ? found.qty : again.qty,
        pack: found.pack.length ? found.pack : again.pack,
      };
    }
    const [price, ...otherPrices] = found.price;
    const qty = found.qty[0];
    const pack = found.pack[0];
    if (!price && !qty) {
      message(side, '가격을 찾지 못했어요. 직접 입력해 주세요.', 'error');
      return;
    }
    fillFields(side, { price, qty: qty?.v, unit: qty?.unit, pack });
    const parts = [price && `판매가 ${won(price)}`, qty && `용량 ${qty.v}${qty.unit === 'l' ? 'L' : qty.unit === 'ml' ? 'mL' : qty.unit}`, pack > 1 && `${pack}개`].filter(Boolean);
    message(side, `${parts.join(' · ')} 채웠어요. 맞는지 확인해 주세요.${otherPrices.length ? ' 다른 가격:' : ''}`, 'ok');
    setChoices(side, otherPrices);
  } catch {
    if (job !== jobs[side]) return;
    message(side, '글자를 읽지 못했어요(인터넷 연결을 확인해 주세요). 직접 입력해 주세요.', 'error');
  }
}

function select(side, file) {
  if (!file) return;
  if (!file.type.startsWith('image/') || file.size > MAX_BYTES) {
    message(side, '10MB 이하 사진 파일만 쓸 수 있어요.');
    return;
  }
  message(side, '');
  if (photos[side]) URL.revokeObjectURL(photos[side].url);
  photos[side] = { file, url: URL.createObjectURL(file) };
  show(side);
  readPhoto(side, file);
}

export function removePhoto(side) {
  if (photos[side]) URL.revokeObjectURL(photos[side].url);
  photos[side] = null;
  jobs[side] += 1; // 읽는 중이던 결과는 버린다
  message(side, '');
  setChoices(side, []);
  show(side);
}

export function clearPhotos() {
  SIDES.forEach(removePhoto);
}

export function swapPhotos() {
  [photos.A, photos.B] = [photos.B, photos.A];
  SIDES.forEach((side) => { jobs[side] += 1; message(side, ''); setChoices(side, []); show(side); });
}

export function initPhotos({ onRead } = {}) {
  if (onRead) fillFields = onRead;
  for (const side of SIDES) {
    const zone = $(`photoZone${side}`);
    const fileInput = $(`photoFile${side}`);
    const cameraInput = $(`photoCamera${side}`);
    const pick = (input) => () => {
      select(side, input.files?.[0]);
      input.value = '';
    };

    $(`photoTile${side}`).addEventListener('click', () => cameraInput.click());
    $(`photoPick${side}`).addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', pick(fileInput));
    cameraInput.addEventListener('change', pick(cameraInput));
    $(`photoRemove${side}`).addEventListener('click', () => {
      removePhoto(side);
      $(`photoTile${side}`).focus();
    });

    zone.addEventListener('dragover', (event) => {
      event.preventDefault();
      zone.classList.add('dragging');
    });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragging'));
    zone.addEventListener('drop', (event) => {
      event.preventDefault();
      zone.classList.remove('dragging');
      select(side, event.dataTransfer?.files?.[0]);
    });
    zone.addEventListener('paste', (event) => {
      const item = [...(event.clipboardData?.items || [])].find((x) => x.type.startsWith('image/'));
      if (item) {
        event.preventDefault();
        select(side, item.getAsFile());
      }
    });
  }
}
