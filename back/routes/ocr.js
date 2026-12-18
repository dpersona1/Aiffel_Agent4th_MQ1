// 사진 글자 읽기(Gemini): 사진 → 판매가·용량·개수 (PRD §11 2026-12-18)
// 사진은 메모리에서 Gemini로 넘기기만 하고 저장·기록하지 않는다. 키가 없거나 실패하면 503 → 화면이 브라우저 OCR로 대신 읽는다.
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';

const UNITS = ['g', 'kg', 'ml', 'l', 'ea'];
const TIMEOUT_MS = 20_000;
const MAX_BASE64 = 1_400_000; // 약 1MB 사진

const PROMPT = `이 사진은 쇼핑몰 화면이나 마트 가격표다. 사람이 실제로 내는 상품 하나의 판매가를 찾아라.
- price: 할인 적용된 최종 판매가(원, 정수). 정가(취소선), 배송비, 쿠폰 금액, 적립금, 단위가격(100g당 등), 구매 수·리뷰 수는 아니다. 모르면 null.
- otherPrices: 판매가일 수도 있는 다른 금액(최대 3개, 원).
- qty: 한 개의 용량(숫자), unit: g·kg·ml·l·ea 중 하나. "9kg 1개"면 qty 9, unit kg. "1L x 6"이면 qty 1, unit l. 용량이 없고 개수만 있으면 unit ea. 모르면 null.
- pack: 함께 파는 개수(정수). "9kg, 4개"면 4, "1L x 6"이면 6. 모르면 1.
- name: 짧은 상품 이름(20자 이내). 모르면 null.`;

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    price: { type: 'INTEGER', nullable: true },
    otherPrices: { type: 'ARRAY', items: { type: 'INTEGER' } },
    qty: { type: 'NUMBER', nullable: true },
    unit: { type: 'STRING', enum: UNITS, nullable: true },
    pack: { type: 'INTEGER', nullable: true },
    name: { type: 'STRING', nullable: true },
  },
  required: ['price', 'otherPrices', 'qty', 'unit', 'pack', 'name'],
};

/** Gemini 답을 믿지 않고 범위·형식을 다시 확인 */
export function cleanResult(raw) {
  const int = (v, max) => (Number.isInteger(v) && v > 0 && v <= max ? v : null);
  const price = int(raw?.price, 100_000_000);
  const others = Array.isArray(raw?.otherPrices)
    ? [...new Set(raw.otherPrices.map((v) => int(v, 100_000_000)).filter((v) => v && v !== price))].slice(0, 3)
    : [];
  const qty = typeof raw?.qty === 'number' && raw.qty > 0 && raw.qty < 100_000 ? raw.qty : null;
  const unit = UNITS.includes(raw?.unit) ? raw.unit : null;
  const pack = int(raw?.pack, 999);
  const name = typeof raw?.name === 'string' ? raw.name.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 20) || null : null;
  return { price, otherPrices: others, qty: qty && unit ? qty : null, unit: qty && unit ? unit : null, pack, name };
}

export function ocrRouter({ geminiKey, geminiModel = 'gemini-2.5-flash', fetchImpl = fetch, limit = 20 }) {
  const router = Router();
  // 무료 사용량을 지키려고 IP당 10분에 20장
  router.use(rateLimit({
    windowMs: 10 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ error: '사진을 너무 많이 보냈어요. 잠시 후 다시 해 주세요.' }),
  }));

  router.post('/', async (req, res) => {
    const image = typeof req.body?.image === 'string' ? req.body.image : '';
    const mime = req.body?.mime === 'image/png' ? 'image/png' : 'image/jpeg';
    if (!image || image.length > MAX_BASE64 || !/^[A-Za-z0-9+/=]+$/.test(image)) {
      return res.status(400).json({ error: '사진을 다시 넣어 주세요.' });
    }
    if (!geminiKey) return res.status(503).json({ error: '지금은 사진 읽기를 쓸 수 없어요.' });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetchImpl(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent`,
        {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
          body: JSON.stringify({
            contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: mime, data: image } }] }],
            generationConfig: {
              temperature: 0,
              responseMimeType: 'application/json',
              responseSchema: SCHEMA,
              thinkingConfig: { thinkingBudget: 0 }, // 빠르게
            },
          }),
        },
      );
      if (!response.ok) {
        console.error(`[사진 읽기] Gemini 응답 ${response.status}`);
        return res.status(503).json({ error: '지금은 사진 읽기를 쓸 수 없어요.' });
      }
      const data = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '{}';
      return res.json(cleanResult(JSON.parse(text)));
    } catch (error) {
      console.error(`[사진 읽기] 실패: ${error.name}`);
      return res.status(503).json({ error: '지금은 사진 읽기를 쓸 수 없어요.' });
    } finally {
      clearTimeout(timer);
    }
  });
  return router;
}
