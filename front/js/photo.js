// 상품 사진: 찍기·가져오기·끌어다 놓기·Ctrl+V, 미리보기와 삭제.
// 사진은 이 브라우저 안에만 있고 서버로 보내지 않는다. (OCR은 M5에서 onPhoto 자리에 연결)
const $ = (id) => document.getElementById(id);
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

function message(side, text) {
  $(`photoMsg${side}`).textContent = text;
  $(`photoMsg${side}`).hidden = !text;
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
}

export function removePhoto(side) {
  if (photos[side]) URL.revokeObjectURL(photos[side].url);
  photos[side] = null;
  message(side, '');
  show(side);
}

export function clearPhotos() {
  SIDES.forEach(removePhoto);
}

export function swapPhotos() {
  [photos.A, photos.B] = [photos.B, photos.A];
  SIDES.forEach((side) => { message(side, ''); show(side); });
}

export function initPhotos() {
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
