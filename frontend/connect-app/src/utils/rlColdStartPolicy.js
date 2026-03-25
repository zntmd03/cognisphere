// connect-app/src/utils/rlColdStartPolicy.js
//
// Cold-start UX policy:
// - 학습 데이터가 부족하거나(stability low / n_eff 낮음 / 모두 tied) 초기 상태로 판단되면
//   UI는 기본 난이도 순서(easy→medium→hard)로 고정하고 "학습중" 안내 배너를 띄운다.
// - 데이터가 쌓이면 자동으로 RL ordering을 반영한다.

export const DEFAULT_3LEVEL_ORDER = ['easy', 'medium', 'hard'];

export function extractOrderingArray(orderResp) {
  // orderResp가 배열일 수도 있고({ ordering: [...] }) 객체일 수도 있으니 대응
  if (Array.isArray(orderResp)) return orderResp;
  return (
    orderResp?.ordering ||
    orderResp?.ordered_levels ||
    orderResp?.orderedLevels ||
    orderResp?.data ||
    []
  );
}

export function isColdStart(orderResp, opts = {}) {
  const {
    nEffThreshold = 5, // 이 이하이면 데이터 부족으로 간주
    treatLowStabilityAsCold = true,
  } = opts;

  // 1) stability low면 즉시 cold (서버별 키 차이 방어)
  const stabilityRaw =
    orderResp?.stability_metrics?.stability ??
    orderResp?.stability_metrics?.level ??
    orderResp?.stability ??
    orderResp?.stability_level ??
    null;
  const stability = typeof stabilityRaw === 'string' ? stabilityRaw.toLowerCase() : null; // "low" | "high" 등
  if (treatLowStabilityAsCold && stability === 'low') return true;

  const ordering = extractOrderingArray(orderResp);
  if (!Array.isArray(ordering) || ordering.length === 0) return true;

  // 2) ordering의 n_eff 최대값으로 데이터량 판단 (서버별 키 차이 방어)
  const nEffValues = ordering
    .map((x) => {
      if (typeof x === 'string') return null;
      return x?.n_eff ?? x?.nEff ?? x?.n_effective ?? x?.nEffective ?? null;
    })
    .filter((v) => typeof v === 'number' && Number.isFinite(v));

  const maxNEff = nEffValues.length ? Math.max(...nEffValues) : null;

  // 3) 전부 tied인 경우(초기 상태에서 흔함) (서버별 키 차이 방어)
  const allTied = ordering.every((x) => {
    if (typeof x === 'string') return false;
    return x?.is_tied === true || x?.isTied === true;
  });

  if (maxNEff !== null && maxNEff < nEffThreshold) return true;
  if (allTied) return true;

  // 4) 서버가 is_tied/n_eff를 안 주는 경우: 확률/신뢰도 값이 전부 동률이면 cold로 간주
  // (초기 학습 단계에서 자주 발생)
  const pBestValues = ordering
    .map((x) => (typeof x === 'string' ? null : (x?.p_best ?? x?.pBest ?? null)))
    .filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (pBestValues.length >= 2) {
    const max = Math.max(...pBestValues);
    const min = Math.min(...pBestValues);
    if (Math.abs(max - min) < 1e-6) return true;
  }

  const confidenceValues = ordering
    .map((x) => (typeof x === 'string' ? null : (x?.confidence ?? null)))
    .filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (confidenceValues.length >= 2) {
    const max = Math.max(...confidenceValues);
    const min = Math.min(...confidenceValues);
    if (Math.abs(max - min) < 1e-6) return true;
  }

  return false;
}

