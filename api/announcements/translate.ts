import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const ANNOUNCEMENT_LANG_NAMES: Record<string, string> = {
  vi: 'Vietnamese',
  en: 'English',
  'zh-CN': 'Simplified Chinese',
  'zh-TW': 'Traditional Chinese',
  ja: 'Japanese',
  ko: 'Korean',
  fr: 'French',
  de: 'German',
  es: 'Spanish',
  pt: 'Portuguese',
  ru: 'Russian',
  ar: 'Arabic',
  hi: 'Hindi',
  id: 'Indonesian',
  th: 'Thai',
  it: 'Italian',
  nl: 'Dutch',
  tr: 'Turkish',
  pl: 'Polish',
  uk: 'Ukrainian',
  fa: 'Persian (Farsi)',
  he: 'Hebrew',
  ur: 'Urdu',
  bn: 'Bengali',
  ms: 'Malay',
  fil: 'Filipino (Tagalog)',
  sw: 'Swahili',
  el: 'Greek',
  cs: 'Czech',
  sv: 'Swedish',
  da: 'Danish',
  no: 'Norwegian',
  fi: 'Finnish',
};

function toGoogleTranslateCode(lang: string): string {
  if (lang === 'fil') return 'tl';
  if (lang === 'he') return 'iw';
  return lang;
}

async function translateViaGoogleGtx(text: string, targetLang: string): Promise<string | null> {
  try {
    const tl = encodeURIComponent(toGoogleTranslateCode(targetLang));
    const q = encodeURIComponent(text);
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${tl}&dt=t&q=${q}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0',
      },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
    const translated = data[0]
      .map((seg: unknown) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
      .join('')
      .trim();
    return translated || null;
  } catch {
    return null;
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const cleanText = String(body.text || '').trim();
    if (!cleanText) {
      return res.status(200).json({ success: true, translations: {} });
    }

    const requestedLangs: string[] =
      Array.isArray(body.targetLangs) && body.targetLangs.length > 0
        ? Array.from(
            new Set(
              body.targetLangs
                .map((l: unknown) => String(l || '').trim())
                .filter((l: string) => Boolean(ANNOUNCEMENT_LANG_NAMES[l]))
            )
          )
        : Object.keys(ANNOUNCEMENT_LANG_NAMES);

    if (requestedLangs.length === 0) {
      return res.status(200).json({ success: true, translations: {} });
    }

    const resultMap: Record<string, string> = {};
    const apiKey = process.env.GEMINI_API_KEY;

    // 1. Primary: Gemini batch translation when GEMINI_API_KEY is configured
    if (apiKey) {
      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });

        const CHUNK_SIZE = 11;
        const chunks: string[][] = [];
        for (let i = 0; i < requestedLangs.length; i += CHUNK_SIZE) {
          chunks.push(requestedLangs.slice(i, i + CHUNK_SIZE));
        }

        await Promise.all(
          chunks.map(async (chunkLangs) => {
            const langSpec = chunkLangs
              .map((code) => `- "${code}": ${ANNOUNCEMENT_LANG_NAMES[code]}`)
              .join('\n');

            const prompt = `You are the official multilingual localization engine for ClSend announcements.
Translate the announcement text below accurately and naturally into each requested target language.

Rules:
1. If the announcement text is already written in a target language, return it unchanged in that language.
2. Preserve markdown formatting (**bold**, *italic*, \`code\`), bullet points, emojis, line breaks, version numbers (e.g. v2.1.0), URLs, and proper brand names like "ClSend" or "CloudSend".
3. Use clear, natural, professional release-note / product-announcement tone suitable for each language.
4. Return ONLY valid JSON matching the schema with an entry for EVERY target language code listed below.

Target language codes:
${langSpec}

Announcement text:
"""
${cleanText}
"""`;

            try {
              const response = await ai.models.generateContent({
                model: 'gemini-4-hydrogen',
                contents: prompt,
                config: {
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      translations: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            lang: { type: Type.STRING },
                            text: { type: Type.STRING },
                          },
                          required: ['lang', 'text'],
                        },
                      },
                    },
                    required: ['translations'],
                  },
                },
              });

              const rawJson = response?.text;
              if (!rawJson) return;
              const parsed = JSON.parse(rawJson);
              const items = Array.isArray(parsed?.translations) ? parsed.translations : [];
              for (const item of items) {
                const langCode = String(item?.lang || '').trim();
                const translated = String(item?.text || '').trim();
                if (langCode && translated && chunkLangs.includes(langCode)) {
                  resultMap[langCode] = translated;
                }
              }
            } catch (chunkErr) {
              console.warn('Vercel announcement Gemini chunk error:', chunkErr);
            }
          })
        );
      } catch (aiErr) {
        console.warn('Vercel Gemini translation error:', aiErr);
      }
    }

    // 2. Fallback: Real Google Translate GTX endpoint for any missing languages (works on Vercel without GEMINI_API_KEY)
    const stillMissing = requestedLangs.filter((lang) => !resultMap[lang]);
    if (stillMissing.length > 0) {
      const CONCURRENCY = 6;
      for (let i = 0; i < stillMissing.length; i += CONCURRENCY) {
        const batch = stillMissing.slice(i, i + CONCURRENCY);
        await Promise.all(
          batch.map(async (lang) => {
            const tr = await translateViaGoogleGtx(cleanText, lang);
            if (tr) {
              resultMap[lang] = tr;
            }
          })
        );
      }
    }

    return res.status(200).json({
      success: Object.keys(resultMap).length > 0,
      translations: resultMap,
    });
  } catch (err: any) {
    console.warn('Vercel announcement translate error:', err);
    return res.status(500).json({
      success: false,
      translations: {},
      error: err?.message || 'Không thể dịch thông báo.',
    });
  }
}
