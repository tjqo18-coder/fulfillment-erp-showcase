import * as XLSX from 'xlsx';
import { resolvePrice } from './calculator';

/**
 * 통합 트랜잭션 내역을 엑셀(.xlsx) 파일로 변환하여 다운로드하는 함수
 * @param {Array} inbounds - 입고 내역 배열
 * @param {Array} orders - 주문 및 반품 내역 배열
 * @param {String} historyTypeFilter - 현재 필터 상태 ('전체', '입고', '주문', '반품')
 * @param {Array} vendors - 파트너사(벤더) 마스터 배열
 * @param {Array} products - 상품 마스터 배열
 */
export const exportHistoryToExcel = (
  inbounds,
  orders,
  historyTypeFilter,
  vendors,
  products
) => {
  const xlsxLib = XLSX || window.XLSX;
  // 1. XLSX 라이브러리 로드 상태 확인 (방어 로직)
  if (!xlsxLib) {
    console.warn("XLSX 라이브러리가 아직 로드되지 않았습니다.");
    alert("엑셀 변환 모듈을 불러오는 중입니다. 잠시 후 다시 시도해주세요.");
    return;
  }

  // 2. 입고 및 주문 데이터 통합 후 포맷팅
  const historyData = [
    ...inbounds.map(i => ({ ...i, type: '입고' })),
    ...orders.map(o => ({ ...o }))
  ]
    // 현재 선택된 필터 조건에 맞게 데이터 걸러내기
    .filter(it => historyTypeFilter === '전체' || it.type === historyTypeFilter)
    // 최신 날짜순으로 정렬
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    // 엑셀 컬럼명에 맞춰 한글 매핑 및 수치 가공
    .map(item => {
      // 정산가 우선 적용: 스냅샷이 있으면 스냅샷 우선, 없으면 상품 마스터의 vendorSettlementPrices 적용
      const product = products.find(p => p.id === item.productId);
      const settlementPrice = resolvePrice(product, item, 'vendorSettlementPrices', item.vendorId);
      
      let displayAmount;
      
      if (item.type === '반출') {
        displayAmount = '0원';
      } else if (settlementPrice && item.type !== '입고') {
        const amount = Number(settlementPrice) * Number(item.quantity || 0);
        displayAmount = `${item.type === '반품' ? '-' : ''}${amount.toLocaleString()}원`;
      } else {
        displayAmount = item.salePrice 
          ? `${item.type === '반품' ? '-' : ''}${Number(item.salePrice).toLocaleString()}원` 
          : '-';
      }

      return {
        '거래일자': item.date,
        '구분': item.type,
        '풀필먼트': vendors.find(v => v.id === item.vendorId)?.name || '-',
        '상품명': product?.name || '-',
        // 반품인 경우 수량을 마이너스(-)로 표기하여 정산 오차 방지
        '수량': item.type === '반품' ? -Number(item.quantity) : Number(item.quantity),
        // 정산가 기반 금액 표시
        '금액': displayAmount
      };
    });

  // 3. 추출할 데이터가 비어있는 경우 중단
  if (historyData.length === 0) {
    alert("추출할 데이터가 없습니다.");
    return;
  }

  // 4. 엑셀 워크북(Workbook) 및 워크시트(Worksheet) 생성
  const worksheet = xlsxLib.utils.json_to_sheet(historyData);
  const workbook = xlsxLib.utils.book_new();
  
  xlsxLib.utils.book_append_sheet(workbook, worksheet, "통합 물류 데이터");

  // 5. 파일명에 오늘 날짜를 조합하여 다운로드 실행
  const today = new Date().toISOString().split('T')[0];
  xlsxLib.writeFile(workbook, `ERP_Data_${today}.xlsx`);
};
