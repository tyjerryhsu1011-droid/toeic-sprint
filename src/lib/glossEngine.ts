export type GlossTokenKind = 'target' | 'translated' | 'kept' | 'punct';

export interface GlossToken {
  raw: string;
  display: string;
  kind: GlossTokenKind;
}

export type GlossDict = Record<string, string>;

// 沒有對應中文用法的英文虛詞，保留原樣不翻譯
const UNTRANSLATABLE_GLUE = new Set([
  'a', 'an', 'the',
  'to', 'be', 'been', 'being',
  'do', 'does', 'did',
]);

export function isTargetWordMatch(token: string, targetWord: string): boolean {
  const t = token.toLowerCase().replace(/'s$/, '');
  const w = targetWord.toLowerCase();
  if (!t || !w) return false;
  if (t === w) return true;

  // 處理常見屈折變化（複數、過去式、進行式、副詞、比較級）
  if (t === `${w}s` || t === `${w}es` || t === `${w}ed` || t === `${w}d` || t === `${w}ing` || t === `${w}ly`) {
    return true;
  }
  if (w.endsWith('e') && (t === `${w.slice(0, -1)}ing` || t === `${w.slice(0, -1)}ed` || t === `${w.slice(0, -1)}er`)) {
    return true;
  }
  if (w.endsWith('y') && (t === `${w.slice(0, -1)}ies` || t === `${w.slice(0, -1)}ied` || t === `${w.slice(0, -1)}ily`)) {
    return true;
  }
  // 雙寫字尾（例如 plan -> planned / planning）
  const last = w[w.length - 1];
  if (t === `${w}${last}ed` || t === `${w}${last}ing`) {
    return true;
  }
  return false;
}

function lookupWord(word: string, dict: GlossDict): string | null {
  const low = word.toLowerCase();
  if (UNTRANSLATABLE_GLUE.has(low)) return null;
  if (dict[low]) return dict[low];

  // 處理所有格 xxx's
  if (low.endsWith("'s")) {
    const base = low.slice(0, -2);
    if (dict[base]) return `${dict[base]}的`;
  }

  // 基礎還原 fallback（防未來新增例句出現未收錄的簡單變化）
  if (low.endsWith('ies') && dict[`${low.slice(0, -3)}y`]) return dict[`${low.slice(0, -3)}y`];
  if (low.endsWith('es') && dict[low.slice(0, -2)]) return dict[low.slice(0, -2)];
  if (low.endsWith('s') && !low.endsWith('ss') && dict[low.slice(0, -1)]) return dict[low.slice(0, -1)];
  if (low.endsWith('ed')) {
    if (dict[low.slice(0, -2)]) return dict[low.slice(0, -2)];
    if (dict[low.slice(0, -1)]) return dict[low.slice(0, -1)];
  }
  if (low.endsWith('ing')) {
    if (dict[low.slice(0, -3)]) return dict[low.slice(0, -3)];
    if (dict[`${low.slice(0, -3)}e`]) return dict[`${low.slice(0, -3)}e`];
  }

  return null;
}

/**
 * 將英文例句逐字轉換為「中式思考逐字翻譯」Token 陣列：
 * - 目標複習單字：保留英文並標記為 target
 * - 有對應中文的其餘單字：替換為簡短繁中直譯，標記為 translated
 * - 沒有對應中文用法（冠詞/虛詞/專有名詞/縮寫）：留原英文不管，標記為 kept
 */
export function glossExampleSentence(
  sentence: string,
  targetWord: string,
  dict: GlossDict,
): GlossToken[] {
  const tokens: GlossToken[] = [];
  // 先保留 A.M. / P.M. / 含所有格單字，其餘標點與空白作為 punct
  const pattern = /([AP]\.M\.|[A-Za-z]+(?:'[A-Za-z]+)?|[^A-Za-z]+)/g;
  const parts = sentence.match(pattern) ?? [sentence];

  for (const raw of parts) {
    if (/^[AP]\.M\.$/.test(raw)) {
      tokens.push({ raw, display: raw, kind: 'kept' });
      continue;
    }

    if (!/[A-Za-z]/.test(raw)) {
      tokens.push({ raw, display: raw, kind: 'punct' });
      continue;
    }

    if (isTargetWordMatch(raw, targetWord)) {
      tokens.push({ raw, display: raw, kind: 'target' });
      continue;
    }

    const translated = lookupWord(raw, dict);
    if (translated) {
      tokens.push({ raw, display: translated, kind: 'translated' });
    } else {
      tokens.push({ raw, display: raw, kind: 'kept' });
    }
  }

  return tokens;
}

/**
 * 產生空格挖空版本的中式逐字例句（供小遊戲快速聯想使用）
 */
export function glossClozeSentence(
  sentence: string,
  targetWord: string,
  dict: GlossDict,
): GlossToken[] {
  return glossExampleSentence(sentence, targetWord, dict).map((tok) =>
    tok.kind === 'target' ? { ...tok, display: '______' } : tok,
  );
}
