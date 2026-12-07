/**
 * CJ대한통운 eCommerce 표준 API 연동 유틸리티 (V9.1.7)
 */

const TEST_BASE_URL = 'https://eflexsapi-stg.cjlogistics.com:5054';
const LIVE_BASE_URL = 'https://eflexsapi.cjlogistics.com:5152';

/**
 * CJ API 공통 호출 함수
 */
async function callCjApi(endpoint, config, data) {
  const { apiId, securityCd, whCd, strrId, isLive } = config;
  const baseUrl = isLive ? LIVE_BASE_URL : TEST_BASE_URL;
  
  // 공통 파라미터 삽입
  const payload = {
    API_ID: apiId,
    SECURITY_CD: securityCd,
    WH_CD: whCd,
    STRR_ID: strrId,
    ...data
  };

  try {
    const response = await fetch(`${baseUrl}/${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error(`CJ API 호출 실패: ${response.status} ${response.statusText}`);
    }

    const result = await response.json();
    
    // CJ API 공통 응답 코드 확인 (00: 정상)
    if (result.ERROR_CODE !== '00') {
      throw new Error(`CJ API 오류: [${result.ERROR_CODE}] ${result.ERROR_REASON}`);
    }

    return result;
  } catch (error) {
    console.error(`CJ API [${endpoint}] 호출 에러:`, error);
    throw error;
  }
}

/**
 * 출고실적(주문 결과) 수신
 * @param {Object} config API 인증 정보
 * @param {string} startDate YYYYMMDD
 * @param {string} endDate YYYYMMDD
 */
export async function getOutboundActuals(config, startDate, endDate, pageNo = 1) {
  return await callCjApi('RcvOutboundOrder', config, {
    STR_OUT_DATE: startDate,
    END_OUT_DATE: endDate,
    PAGE_NO: pageNo
  });
}

/**
 * 입고실적 수신
 * @param {Object} config API 인증 정보
 * @param {string} startDate YYYYMMDD
 * @param {string} endDate YYYYMMDD
 */
export async function getInboundActuals(config, startDate, endDate, pageNo = 1) {
  return await callCjApi('RcvInboundOrder', config, {
    STR_INB_DATE: startDate,
    END_INB_DATE: endDate,
    PAGE_NO: pageNo
  });
}

/**
 * 현재 센터 재고 수신
 * @param {Object} config API 인증 정보
 * @param {Array<string>} itemCodes 품목코드 배열 (최대 100건)
 */
export async function getStockStatus(config, itemCodes = []) {
  return await callCjApi('RcvStock', config, {
    ITEMLIST: itemCodes.map(code => ({ ITEM_CD: code }))
  });
}

/**
 * 반품확정실적 수신
 * @param {Object} config API 인증 정보
 * @param {string} startDate YYYYMMDD
 * @param {string} endDate YYYYMMDD
 */
export async function getReturnActuals(config, startDate, endDate, pageNo = 1) {
  return await callCjApi('RcvReturnOrder', config, {
    STR_INB_DATE: startDate,
    END_INB_DATE: endDate,
    PAGE_NO: pageNo
  });
}

/**
 * 택배 트래킹(배송상태) 수신
 * @param {Object} config API 인증 정보
 * @param {string} trackingType 트래킹구분 (01:일반, 02:반품)
 * @param {string} startDate YYYYMMDD
 * @param {string} endDate YYYYMMDD
 * @param {number} pageNo 페이지 번호
 */
export async function getParcelTracking(config, trackingType = '01', startDate, endDate, pageNo = 1) {
  return await callCjApi('RcvParcelTracking', config, {
    TRACKING_TYPE: trackingType,
    STR_TRACKING_DATE: startDate,
    END_TRACKING_DATE: endDate,
    PAGE_NO: pageNo
  });
}
