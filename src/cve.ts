// cve.org CVE API 回應的純解析。
// GET https://cveawg.mitre.org/api/cve/<CVE-ID>

export interface AffectedEntry {
  vendor: string | null;
  product: string | null;
}

export interface ParsedCveRecord {
  datePublished: string | null;
  dateReserved: string | null;
  assigner: string | null;
  state: string | null;
  affected: AffectedEntry[]; // 最多 20 筆
}

const AFFECTED_MAX = 20;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v ? v : null;
}

function affectedOf(container: unknown): AffectedEntry[] {
  if (!isRecord(container) || !Array.isArray(container.affected)) return [];
  const out: AffectedEntry[] = [];
  for (const a of container.affected) {
    if (!isRecord(a)) continue;
    out.push({ vendor: str(a.vendor), product: str(a.product) });
  }
  return out;
}

/** 解析 cve.org record；CNA 無 affected 時回退採用 ADP containers。 */
export function parseCveRecord(json: unknown): ParsedCveRecord {
  const root = isRecord(json) ? json : {};
  const meta = isRecord(root.cveMetadata) ? root.cveMetadata : {};
  const containers = isRecord(root.containers) ? root.containers : {};

  let affected = affectedOf(containers.cna);
  if (affected.length === 0 && Array.isArray(containers.adp)) {
    affected = containers.adp.flatMap((c) => affectedOf(c));
  }

  return {
    datePublished: str(meta.datePublished),
    dateReserved: str(meta.dateReserved),
    assigner: str(meta.assignerShortName),
    state: str(meta.state),
    affected: affected.slice(0, AFFECTED_MAX),
  };
}
