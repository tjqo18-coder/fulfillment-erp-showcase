// ── 오픈마켓 행사 스킴 & 카드할인 정밀 연산 엔진 (11번가 & 지마켓 공용, 엑셀 100% 동일) ──
export function computePromotionScheme(schemeOpts, defaultBaseFeeRate, totalManufacturingCost, targetMarginRate, overrideMsrp = null, overrideCost = null) {
  const isEnabled = Boolean(schemeOpts?.enabled);
  const baseFeeRatePercent = Number(schemeOpts?.baseFeeRate ?? defaultBaseFeeRate);
  const baseFeeRate = baseFeeRatePercent / 100;
  const discountRatePercent = Number(schemeOpts?.discountRate ?? 14);
  const discountRate = discountRatePercent / 100;
  const vendorShareRatePercent = Number(schemeOpts?.vendorShareRate ?? 50);
  const vendorShareRate = vendorShareRatePercent / 100;
  const vatRatePercent = Number(schemeOpts?.vatRate ?? 20);
  const vatRate = vatRatePercent / 100;
  const cardDiscountRatePercent = Number(schemeOpts?.cardDiscountRate ?? 5);
  const cardDiscountRate = cardDiscountRatePercent / 100;
  const cardShareRatePercent = Number(schemeOpts?.cardShareRate ?? 50);
  const cardShareRate = cardShareRatePercent / 100;
  const cardMaxCap = Number(schemeOpts?.cardMaxCap ?? 100000);

  const manufacturingCost = overrideCost !== null ? overrideCost : totalManufacturingCost;

  let msrp = 0;
  if (overrideMsrp !== null && Number(overrideMsrp) > 0) {
    msrp = Number(overrideMsrp);
  } else {
    const marginRate = Number(targetMarginRate || 10) / 100;
    const divisor = 1 - marginRate - baseFeeRate;
    if (divisor <= 0.1) {
      msrp = Math.round(manufacturingCost * 1.3);
    } else {
      msrp = Math.ceil((manufacturingCost / divisor) / 1000) * 1000;
    }
  }

  const baseFee = Math.round(msrp * baseFeeRate);
  const feeSettlement = msrp - baseFee;

  const discountAmt = Math.round(msrp * discountRate);
  const firstConsumerPrice = msrp - discountAmt;
  const vendorShareAmt = Math.round((discountAmt * vendorShareRate) * (1 + vatRate));
  const firstSettlement = feeSettlement - vendorShareAmt;

  const rawCardDiscount = Math.round(firstConsumerPrice * cardDiscountRate);
  const actualCardDiscount = cardMaxCap > 0 ? Math.min(rawCardDiscount, cardMaxCap) : rawCardDiscount;
  const cardVendorShareAmt = Math.round(actualCardDiscount * cardShareRate);
  const finalConsumerPrice = firstConsumerPrice - actualCardDiscount;
  const finalSettlement = firstSettlement - cardVendorShareAmt;
  const margin = finalSettlement - manufacturingCost;
  const marginRate = finalSettlement > 0 ? ((margin / finalSettlement) * 100).toFixed(1) : '0.0';

  return {
    enabled: isEnabled,
    schemeMode: schemeOpts?.schemeMode || 'gmarket_full',
    eventFeeRate: Number(schemeOpts?.eventFeeRate ?? 3.0),
    baseFeeRatePercent,
    discountRatePercent,
    vendorShareRatePercent,
    vatRatePercent,
    cardDiscountRatePercent,
    cardShareRatePercent,
    cardMaxCap,
    msrp,
    baseFee,
    feeSettlement,
    discountAmt,
    firstConsumerPrice,
    vendorShareAmt,
    firstSettlement,
    actualCardDiscount,
    cardVendorShareAmt,
    finalConsumerPrice,
    finalSettlement,
    margin,
    marginRate
  };
}
