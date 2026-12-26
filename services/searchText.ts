import { dictionary } from '../contexts/LanguageContext';
import { formatExpenseBuyer } from './db';
import { ETHIOPIAN_MONTHS, ETHIOPIAN_MONTHS_AMHARIC, formatEthiopianDate } from './ethiopianDate';
import { AppData, Manpower } from '../types';
import { hasCreditPortion, isCreditCancelled } from './creditEaters';

/**
 * Search-only aliases for fixed-list values whose common spelling differs
 * from the dictionary label (no visible text is altered).
 *
 * Homophone-only differences (e.g. Navy "ባህር"/"ባሕር", "ኃይል"/"ሃይል",
 * Esir "እሥር"/"እስር", Hamle "ሐምሌ"/"ሃምሌ", Sergeant "ሃምሳ"/"ሀምሳ") are
 * already handled automatically by Ethiopic homophone folding.
 */
export const SEARCH_ALIASES: Record<string, string[]> = {
  Transient: ['ትራንዚት'],
  Jerkan: ['ጀሪካን'],
  'ኮምቴ ሰብሳቢ': ['ኮሚቴ ሰብሳቢ']
};

const EXCLUDED_KEYS = new Set([
  'id',
  'manpowerId',
  'createdAt',
  'creditStartDate',
  'creditEndDate',
  'creditCancelledAt',
  'creditCancelNote',
  'savedAsNew'
]);

const DATE_KEYS = new Set([
  'date',
  'startDate',
  'endDate',
  'stopDate',
  'returnDate',
  'originalEndDate',
  'archivedDate'
]);

const NUMERIC_VALUE_KEYS = new Set([
  'amount',
  'singlePrice',
  'quantity',
  'cost',
  'baseManpower',
  'totalAmount',
  'price',
  'unitPrice',
  'totalPrice',
  'termMonths'
]);

const ETHIOPIAN_DATE_PATTERN = /^\d{4}-\d{1,2}-\d{1,2}$/;
const DOUBLE_SPACE_SPLIT_PATTERN = / {2,}/;
const TRAILING_PUNCT_SPACE_PATTERN = /^([\s\S]*[\p{L}\p{N}])[.።] $/u;

/**
 * Folds Ethiopic homophone letter families into a canonical base family
 * across all 7 orders:
 * - ሐ (U+1210..U+1216) and ኀ (U+1280..U+1286) -> ሀ (U+1200..U+1206)
 * - ሠ (U+1220..U+1227) -> ሰ (U+1230..U+1237)
 * - ፀ (U+1340..U+1346) -> ጸ (U+1338..U+133E)
 * - ዐ (U+12D0..U+12D6) -> አ (U+12A0..U+12A6)
 *
 * Also neutralizes Amharic 4th-order -> 1st-order for the two throat-consonant
 * families where both sound identical (ሃ/ሓ/ኃ -> ሀ, ኣ/ዓ -> አ), so e.g.
 * "ሐምሌ" matches "ሃምሌ" and "ኃይል" matches "ሃይል".
 */
export const foldEthiopicHomophones = (input: string): string => {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    let cp = input.charCodeAt(i);

    if (cp >= 0x1210 && cp <= 0x1216) {
      cp = 0x1200 + (cp - 0x1210);
    } else if (cp >= 0x1280 && cp <= 0x1286) {
      cp = 0x1200 + (cp - 0x1280);
    } else if (cp >= 0x1220 && cp <= 0x1227) {
      cp = 0x1230 + (cp - 0x1220);
    } else if (cp >= 0x1340 && cp <= 0x1346) {
      cp = 0x1338 + (cp - 0x1340);
    } else if (cp >= 0x12d0 && cp <= 0x12d6) {
      cp = 0x12a0 + (cp - 0x12d0);
    }

    // Amharic 4th-order / 1st-order neutralization: ሃ -> ሀ, ኣ -> አ
    if (cp === 0x1203) {
      cp = 0x1200;
    } else if (cp === 0x12a3) {
      cp = 0x12a0;
    }

    out += String.fromCharCode(cp);
  }
  return out;
};

export const normalizeSearchText = (text: string): string => {
  if (!text) return '';
  return foldEthiopicHomophones(String(text).toLowerCase())
    .trim()
    .replace(/\s+/g, ' ');
};

const pushAliases = (parts: string[], key: string): void => {
  const aliases = SEARCH_ALIASES[key];
  if (aliases && aliases.length > 0) {
    for (let i = 0; i < aliases.length; i++) {
      parts.push(aliases[i]);
    }
  }
};

const pushDictionaryKey = (parts: string[], key: string): void => {
  const entry = dictionary[key];
  if (entry) {
    if (entry.en) parts.push(entry.en);
    if (entry.am) parts.push(entry.am);
  }
  pushAliases(parts, key);
};

const hasNumericValue = (val: unknown): boolean =>
  val !== null && val !== undefined && val !== '' && Number.isFinite(Number(val));

const pushNumberForms = (parts: string[], val: number): void => {
  if (!Number.isFinite(val)) return;
  parts.push(String(val));
  parts.push(val.toLocaleString('en-US', { maximumFractionDigits: 2 }));
};

const pushDateForms = (parts: string[], raw: string): void => {
  const trimmed = raw.trim();
  if (!trimmed) return;
  parts.push(trimmed);
  if (ETHIOPIAN_DATE_PATTERN.test(trimmed)) {
    const enDate = formatEthiopianDate(trimmed, 'en');
    const amDate = formatEthiopianDate(trimmed, 'am');
    if (enDate && enDate !== '-') parts.push(enDate);
    if (amDate && amDate !== '-') parts.push(amDate);
  }
};

const pushNestedValues = (parts: string[], val: unknown): void => {
  if (val === null || val === undefined) return;
  if (typeof val === 'number') {
    pushNumberForms(parts, val);
    return;
  }
  if (typeof val === 'boolean') return;
  if (typeof val === 'string') {
    if (val.trim()) parts.push(val);
    return;
  }
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) {
      pushNestedValues(parts, val[i]);
    }
    return;
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (EXCLUDED_KEYS.has(k)) continue;
      pushNestedValues(parts, obj[k]);
    }
  }
};

export interface BuildSearchTextContext {
  manpowerById?: Map<string, Manpower>;
}

/**
 * Builds normalized searchable text for a DataEditor record from VALUES only.
 * Never includes JSON field names, record IDs, raw manpowerId, or internal fields.
 */
export const buildRecordSearchText = (
  item: any,
  collection: keyof AppData | string,
  context?: BuildSearchTextContext
): string => {
  if (!item || typeof item !== 'object') return '';

  const parts: string[] = [];
  const keys = Object.keys(item);

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const val = item[key];

    if (val === null || val === undefined || val === '') continue;

    // For refunds, never index raw manpowerId; index the displayed matched person name & rank
    if (collection === 'refunds' && key === 'manpowerId') {
      const matched = context?.manpowerById?.get(String(val));
      if (matched) {
        if (matched.firstName) parts.push(matched.firstName);
        if (matched.lastName) parts.push(matched.lastName);
        if (matched.rank && matched.rank !== '-' && matched.rank !== '--') {
          parts.push(matched.rank);
          pushDictionaryKey(parts, matched.rank);
        }
      }
      continue;
    }

    if (EXCLUDED_KEYS.has(key)) continue;

    if (key === 'buyers' && Array.isArray(val)) {
      for (let j = 0; j < val.length; j++) {
        const formatted = formatExpenseBuyer(val[j]);
        if (formatted) parts.push(formatted);
      }
      continue;
    }

    if (typeof val === 'object') {
      pushNestedValues(parts, val);
      continue;
    }

    if (key === 'expired' && typeof val === 'boolean') {
      pushDictionaryKey(parts, val ? 'expiredBadge' : 'activeLabel');
      continue;
    }

    if (typeof val === 'boolean') {
      continue;
    }

    const strVal = String(val);

    if (typeof val === 'number') {
      pushNumberForms(parts, val);
      continue;
    }

    if (NUMERIC_VALUE_KEYS.has(key) && hasNumericValue(strVal)) {
      pushNumberForms(parts, Number(strVal));
      continue;
    }

    if (DATE_KEYS.has(key)) {
      pushDateForms(parts, strVal);
      continue;
    }

    if (key === 'command') {
      parts.push(strVal);
      pushDictionaryKey(parts, strVal);
      continue;
    }

    if (key === 'rank') {
      parts.push(strVal);
      pushDictionaryKey(parts, strVal);
      continue;
    }

    if (key === 'type') {
      parts.push(strVal);
      if (collection === 'manpower') {
        pushDictionaryKey(parts, strVal);
      } else if (collection === 'subsidies') {
        if (strVal === 'Financial') pushDictionaryKey(parts, 'subsidyFinancial');
        else if (strVal === 'Food') pushDictionaryKey(parts, 'subsidyFood');
        else pushDictionaryKey(parts, strVal);
      }
      continue;
    }

    if (key === 'category') {
      parts.push(strVal);
      if (collection === 'expenses') {
        if (strVal === 'Market') pushDictionaryKey(parts, 'market');
        else if (strVal === 'Wage') pushDictionaryKey(parts, 'wage');
        else if (strVal === 'Other') {
          pushDictionaryKey(parts, 'operationalExpense');
          pushDictionaryKey(parts, 'other');
        }
      } else if (collection === 'storeItems') {
        if (strVal === 'inventory') pushDictionaryKey(parts, 'itemList');
        else if (strVal === 'transfer') pushDictionaryKey(parts, 'transfers');
      } else if (collection === 'notes') {
        if (strVal === 'Incident' || strVal === 'Plan' || strVal === 'General') {
          pushDictionaryKey(parts, strVal);
        }
      }
      continue;
    }

    if (key === 'status' && collection === 'storeOrders') {
      parts.push(strVal);
      if (strVal === 'Pending') pushDictionaryKey(parts, 'pending');
      else if (strVal === 'Completed') pushDictionaryKey(parts, 'completed');
      continue;
    }

    if (key === 'measurement') {
      parts.push(strVal);
      if (strVal.toLowerCase() === 'birr') {
        pushDictionaryKey(parts, 'birr');
      } else if (dictionary[strVal]) {
        pushDictionaryKey(parts, strVal);
      } else if (dictionary[strVal.toLowerCase()]) {
        pushDictionaryKey(parts, strVal.toLowerCase());
      } else {
        pushAliases(parts, strVal);
      }
      continue;
    }

    if ((key === 'dateFrom' || key === 'dateTo') && collection === 'transfers') {
      parts.push(strVal);
      const mIdx = ETHIOPIAN_MONTHS.indexOf(strVal);
      if (mIdx !== -1 && ETHIOPIAN_MONTHS_AMHARIC[mIdx]) {
        parts.push(ETHIOPIAN_MONTHS_AMHARIC[mIdx]);
      }
      continue;
    }

    if (key === 'termType') {
      parts.push(strVal);
      if (strVal === 'permanent') pushDictionaryKey(parts, 'permanentTerm');
      else if (strVal === 'months') pushDictionaryKey(parts, 'monthsTermOption');
      continue;
    }

    // Names, descriptions, roles, and free text as-is (plus any registered alias)
    parts.push(strVal);
    pushAliases(parts, strVal);
  }

  // Computed total (amount x singlePrice) and Birr label where the card displays money
  const hasMoneyTotal =
    (collection === 'storeItems' ||
      collection === 'incomeItems' ||
      (collection === 'expenses' && item.category === 'Market')) &&
    hasNumericValue(item.amount) &&
    hasNumericValue(item.singlePrice);

  if (hasMoneyTotal) {
    pushNumberForms(parts, Number(item.amount) * Number(item.singlePrice));
  }

  const displaysBirr =
    hasMoneyTotal ||
    (collection === 'manpower' && hasNumericValue(item.amount) && Number(item.amount) !== 0) ||
    (collection === 'expenses' &&
      (item.category === 'Wage' || item.category === 'Other') &&
      hasNumericValue(item.amount)) ||
    (collection === 'subsidies' && item.type === 'Financial' && hasNumericValue(item.amount)) ||
    ((collection === 'refunds' || collection === 'transfers') && hasNumericValue(item.amount));

  if (displaysBirr) {
    pushDictionaryKey(parts, 'birr');
  }

  // Addition 1: allow searching by "በዱቤ" or "credit" for active credit portions (without indexing credit dates)
  if (collection === 'manpower' && hasCreditPortion(item as Manpower) && !isCreditCancelled(item as Manpower)) {
    parts.push('በዱቤ');
    parts.push('credit');
  }

  return normalizeSearchText(parts.join(' '));
};

export interface ParsedSearchInput {
  committed: string[];
  active: string;
}

/**
 * Splits raw search input on TWO OR MORE consecutive ASCII spaces while keeping
 * single spaces inside a term (e.g. "አየር ኃይል").
 *
 * Also handles the phone keyboard quirk where a double space becomes ". " or "። "
 * ONLY when the input ends with a letter/digit, then "." or "።", then ONE space.
 */
export const parseSearchInput = (raw: string): ParsedSearchInput => {
  if (!raw) return { committed: [], active: '' };

  const segments = raw.split(DOUBLE_SPACE_SPLIT_PATTERN);
  const committed: string[] = [];

  for (let i = 0; i < segments.length - 1; i++) {
    const term = segments[i].trim();
    if (term) committed.push(term);
  }

  let active = segments[segments.length - 1];

  const punctMatch = active.match(TRAILING_PUNCT_SPACE_PATTERN);
  if (punctMatch) {
    const term = punctMatch[1].trim();
    if (term) {
      committed.push(term);
      active = '';
    }
  }

  return { committed, active };
};

/**
 * Returns true iff the normalized record text contains every non-empty
 * normalized term (sequential AND matching).
 */
export const matchesSearchTerms = (
  normalizedRecordText: string,
  normalizedTerms: string[]
): boolean => {
  for (let i = 0; i < normalizedTerms.length; i++) {
    const term = normalizedTerms[i];
    if (!term) continue;
    if (!normalizedRecordText.includes(term)) {
      return false;
    }
  }
  return true;
};
