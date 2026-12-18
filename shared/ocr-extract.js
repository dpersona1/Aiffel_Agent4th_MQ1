// 사진에서 읽은 글자 → 가격·용량·개수 후보 (브라우저·테스트 공용, 프로토타입 규칙 기반)
// docs/2_TECH_SPEC.md §9 · PRD §11(2026-12-18: 가장 그럴듯한 값을 자동으로 채우고, 다른 후보는 눌러서 바꾼다)

const UNIT = { kg: 'kg', 킬로그램: 'kg', g: 'g', 그램: 'g', ml: 'ml', 밀리리터: 'ml', l: 'l', 리터: 'l' };
const num = (s) => Number(String(s).replace(/[,\s]/g, ''));

/** OCR이 자주 틀리는 글자 다듬기: 전각→반각, O/o→0(숫자 사이), 쉼표 옆 공백 */
function tidy(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .replace(/(\d)[oO](?=\d|\s*원)/g, '$10')
    .replace(/(\d)\s*,\s*(\d{3})/g, '$1,$2')
    .replace(/(\d)\s*\.\s*(\d)/g, '$1.$2');
}

/**
 * @returns {{ price: number[], qty: {v:number, unit:string}[], pack: number[] }}
 * price: 판매가 후보(그럴듯한 순서), qty: 한 개의 용량, pack: 판매 개수
 */
export function extractCandidates(text) {
  const prices = [];
  const qty = [];
  const pack = [];
  const addQty = (v, unit) => {
    if (v > 0 && v < 100000 && !qty.some((q) => q.v === v && q.unit === unit)) qty.push({ v, unit });
  };
  const addPack = (n) => { if (Number.isInteger(n) && n >= 1 && n <= 999 && !pack.includes(n)) pack.push(n); };

  for (const raw of tidy(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const lower = line.toLowerCase();

    // 가격: "113,600원" / "₩113,600". 배송비·쿠폰·적립·단위가격(100g당) 줄은 뺀다
    const skip = /배송|택배|구매|리뷰|후기|찜|등록일|쿠폰|적립|포인트|캐시백|할인\s*금액|당\s*[\d,]+\s*원|[\d.]+\s*(?:g|ml|kg|l|개)\s*당/i.test(line);
    if (!skip) {
      // "3,000원 포함"(배송비 포함 표시)처럼 바로 뒤에 '포함'이 오는 금액은 뺀다
      const included = (m) => /^\s*[원82]?\s*포함/.test(line.slice(m.index + m[0].length));
      const addPrice = (s) => {
        const v = num(String(s).replace(/\./g, ','));
        if (Number.isInteger(v) && v >= 100 && v <= 100000000 && !prices.includes(v)) prices.push(v);
      };
      for (const m of line.matchAll(/(?:₩\s*)?(\d{1,3}(?:,\d{3})+|\d{3,7})\s*(?:원|₩)|₩\s*(\d{1,3}(?:,\d{3})+|\d{3,7})/g)) if (!included(m)) addPrice(m[1] ?? m[2]);
      // OCR은 "원"을 놓치거나 8·2로 읽고, 쉼표를 점으로 읽곤 한다:
      // "113,600"(쉼표 묶음은 원 없이도 가격) · "183.6008"(= 183,600원)
      for (const m of line.matchAll(/(?<![\d.,])(\d{1,3}(?:,\d{3})+)(?![\d.,])/g)) if (!included(m)) addPrice(m[1]);
      for (const m of line.matchAll(/(?<![\d.,])(\d{1,3}(?:\.\d{3})+)[82](?![\d.,])/g)) if (!included(m)) addPrice(m[1]);
    }
    // OCR이 "kg"를 "69"·"k9"·"&9"·"\\9"로 읽은 경우: "8.369" → 8.3kg (소수 첫째 자리 뒤에 붙은 경우만)
    const fixedKg = lower
      .replace(/(\d+\.\d)(?:[k&\\|/6]?[9gq])(?![\d])/g, '$1kg')
      // 정수 뒤 "69"·"k9"는 바로 뒤에 "N개"가 올 때만 kg로 본다: "969 1개" → 9kg 1개
      .replace(/(?<![\d.])(\d{1,2})(?:69|k9|kq|&9)(?=\s*,?\s*\d{1,3}\s*(?:개|입|팩))/g, '$1kg')

    // "8.3kg, 4개" · "1L x 6" · "500ml×12입" → 한 개 용량 + 판매 개수
    for (const m of fixedKg.matchAll(/(\d+(?:\.\d+)?)\s*(kg|ml|g|l)\s*(?:[,xX×*]|\s)\s*(\d{1,3})\s*(개|입|팩|봉|병|캔|ea)?/g)) {
      if (!m[4] && !/[xX×*]/.test(m[0])) continue; // "8.3kg 4" 처럼 단위 없는 숫자는 무시
      addQty(num(m[1]), UNIT[m[2]]);
      addPack(num(m[3]));
    }
    // 그냥 용량: "3kg", "900 ml", "2리터"
    for (const m of fixedKg.matchAll(/(\d+(?:\.\d+)?)\s*(킬로그램|밀리리터|그램|리터|kg|ml|g|l)(?![a-z])/g)) {
      addQty(num(m[1]), UNIT[m[2]]);
    }
    // 개수만: "30개입", "총 4개", "x 6"
    for (const m of fixedKg.matchAll(/(?:총\s*|[xX×*]\s*)?(\d{1,3})\s*(?:개입|개|입|팩|봉)(?![가-힣]*당)/g)) addPack(num(m[1]));
  }

  // 판매가는 보통 정가(취소선)보다 작고, 화면에서 큰 금액 중 하나 → 큰 값 절반 이상인 것 중 가장 작은 것을 먼저
  const max = Math.max(0, ...prices);
  const likely = prices.filter((v) => v >= max * 0.3).sort((a, b) => a - b);
  const rest = prices.filter((v) => !likely.includes(v)).sort((a, b) => b - a);
  return { price: [...likely, ...rest], qty, pack };
}
