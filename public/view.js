// 檢視模式邏輯（曝露於公眾網路 / 內部網路）與舊版個人狀態遷移。
// 純函式，供 app.js 與測試共用。
import { table1, deadlineInstant, taipeiDateOf, taipeiToday } from './rules.js';

export const VIEW_LABELS = {
  public: '曝露於公眾網路',
  internal: '內部網路（未曝露）',
};

export const VIEW_SIDE_LABELS = {
  public: '曝露於公眾網路',
  internal: '未曝露於公眾網路',
};

/**
 * 由 URL query 解析檢視模式。?view=internal → 'internal'，其餘（含缺省）→ 'public'。
 * @param {string} search location.search
 * @returns {'public'|'internal'}
 */
export function parseView(search) {
  const v = new URLSearchParams(search || '').get('view');
  return v === 'internal' ? 'internal' : 'public';
}

function defaultAwareDate(item) {
  if (item.publishedAt) {
    const d = taipeiDateOf(item.publishedAt);
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  }
  return taipeiToday();
}

/**
 * 計算項目在指定檢視下的期限資訊。
 * @param {{parseStatus:string, specified:boolean, exposed:{days:number|null,label:string}|null,
 *          unexposed:{days:number|null,label:string}|null, publishedAt:string}} item
 * @param {{awareDate?:string, indicators?:{kev:string,automatable:string,impact:string}}} entry
 * @param {'public'|'internal'} view
 * @returns {{days:number|null, label:string, sideLabel:string, estimated:boolean,
 *            type:number|null, awareDate:string, instant:string|null}|null}
 */
export function deadlineForView(item, entry, view) {
  const awareDate = entry.awareDate || defaultAwareDate(item);
  const exposed = view === 'public' ? 'Y' : 'N';
  const sideLabel = VIEW_SIDE_LABELS[view];

  const noDeadlineData = !item.exposed && !item.unexposed && !item.specified;
  if (item.parseStatus === 'no_deadline' || noDeadlineData) {
    const ind = entry.indicators;
    if (!ind || !ind.kev || !ind.automatable || !ind.impact) return null;
    const t = table1({
      exposed,
      kev: ind.kev === '是' ? 'Y' : 'N',
      automatable: ind.automatable === '是' ? 'Y' : 'N',
      impact: ind.impact,
    });
    if (!t) return null;
    return {
      days: t.days,
      label: t.label,
      sideLabel,
      estimated: true,
      type: t.type,
      awareDate,
      instant: deadlineInstant(awareDate, t.days),
    };
  }

  if (item.specified) {
    const side = item.exposed ?? item.unexposed;
    if (!side) return null;
    return {
      days: side.days,
      label: side.label,
      sideLabel: '指定期限',
      estimated: false,
      type: null,
      awareDate,
      instant: deadlineInstant(awareDate, side.days),
    };
  }

  const side = exposed === 'Y' ? item.exposed : item.unexposed;
  if (!side) return null;
  return {
    days: side.days,
    label: side.label,
    sideLabel,
    estimated: false,
    type: null,
    awareDate,
    instant: deadlineInstant(awareDate, side.days),
  };
}

/**
 * 遷移舊版個人狀態：{exposure, status:string, ...} → {status:{public?,internal?}, ...}
 * 舊 exposure='exposed' → status.public；'unexposed' → status.internal；其餘 → 兩者皆設。
 * 已是新格式（status 為物件）原樣保留；exposure 欄位移除。
 * @param {object|null} entry
 * @returns {object}
 */
export function migrateEntry(entry) {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return {};
  const out = {};
  if (entry.awareDate) out.awareDate = entry.awareDate;
  if (entry.indicators) out.indicators = entry.indicators;

  const status = {};
  if (entry.status && typeof entry.status === 'object') {
    for (const k of ['public', 'internal']) {
      if (entry.status[k]) status[k] = entry.status[k];
    }
  } else if (typeof entry.status === 'string' && entry.status) {
    if (entry.exposure === 'exposed') {
      status.public = entry.status;
    } else if (entry.exposure === 'unexposed') {
      status.internal = entry.status;
    } else {
      status.public = entry.status;
      status.internal = entry.status;
    }
  }
  if (status.public || status.internal) out.status = status;
  return out;
}
