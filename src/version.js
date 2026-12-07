export const APP_VERSION = '1.4.0';
export const APP_RELEASE_DATE = '2026-09-03';

/**
 * 시맨틱 버전 비교 유틸리티
 * returns:
 *   -1 if v1 < v2
 *    0 if v1 === v2
 *    1 if v1 > v2
 */
export function compareVersions(v1 = '1.0.0', v2 = '1.0.0') {
  const cleanV1 = String(v1).replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const cleanV2 = String(v2).replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);

  const maxLen = Math.max(cleanV1.length, cleanV2.length, 3);
  for (let i = 0; i < maxLen; i++) {
    const num1 = cleanV1[i] || 0;
    const num2 = cleanV2[i] || 0;
    if (num1 < num2) return -1;
    if (num1 > num2) return 1;
  }
  return 0;
}
