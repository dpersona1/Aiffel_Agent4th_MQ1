// 사진 글자 읽기(OCR) — 이 브라우저 안에서만 한다. 사진은 서버로 보내지 않는다.
// Tesseract.js를 처음 쓸 때만 불러오고, 워커 하나를 A/B가 차례로 나눠 쓴다(TECH_SPEC §9).
const TIMEOUT_MS = 45_000;
let workerPromise = null;
let queue = Promise.resolve();

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (window.Tesseract) return resolve();
    const tag = document.createElement('script');
    tag.src = src;
    tag.onload = () => resolve();
    tag.onerror = () => reject(new Error('글자 인식 도구를 불러오지 못했어요.'));
    document.head.append(tag);
  });
}

async function getWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      await loadScript('/vendor/tesseract/tesseract.min.js');
      return window.Tesseract.createWorker(['kor', 'eng'], 1, {
        workerPath: '/vendor/tesseract/worker.min.js',
        corePath: '/vendor/tesseract-core/',
        workerBlobURL: false,
      });
    })().catch((error) => {
      workerPromise = null; // 다음에 다시 시도
      throw error;
    });
  }
  return workerPromise;
}

/**
 * 글자 읽기 좋게 다듬기
 * - 크기: 휴대폰 사진(큰 사진)은 긴 변 1400px로 줄이고 살짝 흐리게(모니터 줄무늬·잡티 제거),
 *   작은 스크린샷은 폭 1600px쯤으로 키움
 * - 흑백 + 대비 늘리기(어둡거나 흐린 사진 보정)
 * 휴대폰 사진의 회전 정보(EXIF)는 createImageBitmap이 반영한다.
 */
async function prepare(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const long = Math.max(bitmap.width, bitmap.height);
  const photo = long > 1300;
  const scale = photo ? 1400 / long : Math.min(3, 1600 / bitmap.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  // 휴대폰 사진: 살짝 흐리게 + 흑백 + 대비(실제 사진으로 시험해 가장 잘 읽힌 조합)
  const useFilter = photo && 'filter' in ctx;
  if (useFilter) ctx.filter = 'blur(1.2px) grayscale(1) contrast(1.6)';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  ctx.filter = 'none';
  bitmap.close();
  if (useFilter) return canvas;

  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = image.data;
  const histogram = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) {
    const y = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
    px[i] = y;
    histogram[y] += 1;
  }
  // 가장 어두운 2%·밝은 2%를 기준으로 밝기 범위를 넓힌다
  const total = px.length / 4;
  let low = 0; let high = 255; let seen = 0;
  for (let v = 0; v < 256; v += 1) { seen += histogram[v]; if (seen > total * 0.02) { low = v; break; } }
  seen = 0;
  for (let v = 255; v >= 0; v -= 1) { seen += histogram[v]; if (seen > total * 0.02) { high = v; break; } }
  const range = Math.max(1, high - low);
  for (let i = 0; i < px.length; i += 4) {
    const y = Math.max(0, Math.min(255, ((px[i] - low) * 255) / range));
    px[i] = px[i + 1] = px[i + 2] = y;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/**
 * 사진 → 읽은 글자. 여러 장이면 차례대로. 30초 넘으면 실패로 본다.
 * sparse: true면 "흩어진 글자" 방식(가격표처럼 글자가 띄엄띄엄 있을 때)으로 읽는다.
 */
export function readText(file, { sparse = false } = {}) {
  const job = queue.then(async () => {
    const worker = await getWorker();
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('시간이 너무 오래 걸려요.')), TIMEOUT_MS);
    });
    try {
      const work = (async () => {
        const image = await prepare(file).catch(() => file);
        await worker.setParameters({ tessedit_pageseg_mode: sparse ? '11' : '3' });
        return worker.recognize(image);
      })();
      const result = await Promise.race([work, timeout]);
      return result.data.text || '';
    } finally {
      clearTimeout(timer);
    }
  });
  queue = job.catch(() => {});
  return job;
}
