// 사진 글자 읽기(OCR) — 이 브라우저 안에서만 한다. 사진은 서버로 보내지 않는다.
// Tesseract.js를 처음 쓸 때만 불러오고, 워커 하나를 A/B가 차례로 나눠 쓴다(TECH_SPEC §9).
const TIMEOUT_MS = 30_000;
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

/** 사진 → 읽은 글자. 여러 장이면 차례대로. 30초 넘으면 실패로 본다. */
export function readText(file) {
  const job = queue.then(async () => {
    const worker = await getWorker();
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('시간이 너무 오래 걸려요.')), TIMEOUT_MS);
    });
    try {
      const result = await Promise.race([worker.recognize(file), timeout]);
      return result.data.text || '';
    } finally {
      clearTimeout(timer);
    }
  });
  queue = job.catch(() => {});
  return job;
}
