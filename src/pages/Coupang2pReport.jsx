import React, { useState, useMemo, useEffect, useRef } from 'react';
import ResponsiveTable from '../components/ResponsiveTable';
import {
  ShoppingBag, Upload, TrendingUp, Filter, Calendar, Layers, Download, CheckCircle2,
  ChevronRight, BarChart3, Zap, Tag, Box, Settings, X, Plus, Search, AlertTriangle,
  HelpCircle, SlidersHorizontal, Eye, Folder, DollarSign, PieChart, Store, ArrowUpRight,
  ArrowLeftRight, Check, Trash2, RefreshCw, FileSpreadsheet, Package, AlertCircle,
  FolderUp, ShieldCheck
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  getCoupang2pCategoryRules,
  saveCoupang2pCategoryRules,
  convert2pCategory,
  getSavedCoupang2pData,
  saveCoupang2pData,
  syncCoupang2pDataFromCloud,
  mergeAndDeduplicateCoupang2pData,
  parseCoupang2pExcel,
  deleteCoupang2pFile,
  clearAllCoupang2pData,
  DEFAULT_2P_CATEGORY_MAPPINGS,
  isEligibleCoupang2pFile,
  cleanAndDeduplicateAllSavedCoupang2pData,
  getCoupang2pDataFromIndexedDb
} from '../utils/coupang2pParser';

export default function Coupang2pReport({ 
  dateRange = { from: '', to: '' },
  activeNavTab,
  onNavTabChange
}) {
  // ── 1. 저장 데이터 상태 ──
  const [dataState, setDataState] = useState(() => getSavedCoupang2pData());
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    // 1. IndexedDB 고속 캐시 즉시 로드 (대용량 8,000건+ 0.01초 복원)
    getCoupang2pDataFromIndexedDb().then(idbPayload => {
      if (idbPayload && Array.isArray(idbPayload.records) && idbPayload.records.length > 0) {
        setDataState(idbPayload);
      }
    }).catch(() => {});

    // 2. 마운트 시 클라우드 동기화
    setIsSyncing(true);
    syncCoupang2pDataFromCloud()
      .then(res => {
        if (res) setDataState(res);
      })
      .finally(() => setIsSyncing(false));

    // 이벤트 리스너
    const handleSync = (e) => {
      if (e?.detail) setDataState(e.detail);
      else setDataState(getSavedCoupang2pData());
    };
    window.addEventListener('coupang2p_data_cloud_synced', handleSync);
    return () => window.removeEventListener('coupang2p_data_cloud_synced', handleSync);
  }, []);

  const records = useMemo(() => dataState?.records || [], [dataState]);
  const fileNames = useMemo(() => dataState?.fileNames || [], [dataState]);

  // 상위 네비게이션 탭과 내부 서브탭 동기화
  const mapNavToSubTab = (navKey) => {
    switch (navKey) {
      case 'coupang_2p_detail': return 'table';
      case 'coupang_2p_upload': return 'upload';
      case 'coupang_2p_category': return 'category_rules';
      case 'coupang_2p':
      case 'coupang_2p_dashboard':
      default: return 'dashboard';
    }
  };

  const mapSubTabToNav = (subTabKey) => {
    switch (subTabKey) {
      case 'table': return 'coupang_2p_detail';
      case 'upload': return 'coupang_2p_upload';
      case 'category_rules': return 'coupang_2p_category';
      case 'dashboard':
      default: return 'coupang_2p';
    }
  };

  // ── 2. 탭 상태 ('dashboard', 'table', 'upload', 'category_rules') ──
  const [activeTab, setActiveTab] = useState(() => mapNavToSubTab(activeNavTab));

  useEffect(() => {
    if (activeNavTab) {
      setActiveTab(mapNavToSubTab(activeNavTab));
    }
  }, [activeNavTab]);

  const handleSubTabChange = (tabId) => {
    setActiveTab(tabId);
    if (onNavTabChange) {
      onNavTabChange(mapSubTabToNav(tabId));
    }
  };

  // ── 3. 필터 상태 ──
  // 사용자의 일자별 조회 선호 및 Firestore 최적화를 위해 상단 글로벌 날짜필터('CUSTOM')를 기본 연동
  const [periodPreset, setPeriodPreset] = useState('CUSTOM'); // 'CUSTOM', 'THIS_MONTH', 'LAST_MONTH', 'ALL'
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedTradeType, setSelectedTradeType] = useState('ALL'); // 'ALL', '주문 정산', '주문 정산취소'
  const [searchTerm, setSearchTerm] = useState('');
  const [rankingSortBy, setRankingSortBy] = useState('revenue'); // 'revenue' | 'quantity'

  // 상단 글로벌 날짜 변경 감지
  useEffect(() => {
    if (dateRange?.from || dateRange?.to) {
      setPeriodPreset('CUSTOM');
    } else if (dateRange && !dateRange.from && !dateRange.to) {
      setPeriodPreset('ALL');
    }
  }, [dateRange?.from, dateRange?.to]);

  // 페이징 (테이블 탭용)
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // ── 4. 카테고리 매핑 규칙 상태 ──
  const [categoryRules, setCategoryRules] = useState(() => getCoupang2pCategoryRules());
  const [newRawCategoryInput, setNewRawCategoryInput] = useState('');
  const [newMappedCategoryInput, setNewMappedCategoryInput] = useState('');

  // ── 5. 파일 업로드 상태 및 파일 다이얼로그 Ref ──
  const [isUploading, setIsUploading] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');

  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);

  // 파일 선택 창(File Dialog)을 100% 확실하게 호출하는 핸들러
  const handleOpenFileDialog = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  // 폴더 선택 창(Folder Dialog)을 100% 확실하게 호출하는 핸들러
  const handleOpenFolderDialog = () => {
    if (folderInputRef.current) {
      folderInputRef.current.value = '';
      folderInputRef.current.click();
    }
  };

  // 고유 카테고리 목록 (필터용)
  const availableCategories = useMemo(() => {
    const set = new Set(records.map(r => r.category).filter(Boolean));
    return Array.from(set).sort();
  }, [records]);

  // ── 6. 날짜 필터링 로직 ──
  const filteredRecords = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const thisMonthStr = `${curYear}-${curMonth}`;

    const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthStr = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;

    return records.filter(r => {
      const d = r.orderDate || '';

      // 기간 프리셋 필터
      if (periodPreset === 'THIS_MONTH' && !d.startsWith(thisMonthStr)) return false;
      if (periodPreset === 'LAST_MONTH' && !d.startsWith(lastMonthStr)) return false;
      if (periodPreset === 'CUSTOM' && dateRange) {
        if (dateRange.from && d < dateRange.from) return false;
        if (dateRange.to && d > dateRange.to) return false;
      }

      // 카테고리 필터
      if (selectedCategory !== 'ALL' && r.category !== selectedCategory) return false;

      // 거래유형 필터
      if (selectedTradeType !== 'ALL') {
        if (selectedTradeType === '주문 정산취소' && !r.isCancel) return false;
        if (selectedTradeType === '주문 정산' && r.isCancel) return false;
      }

      // 검색어 필터 (주문ID, 상품명, 옵션명)
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const matchProd = (r.productName || '').toLowerCase().includes(q);
        const matchOpt = (r.optionName || '').toLowerCase().includes(q);
        const matchId = (r.orderId || '').toLowerCase().includes(q);
        if (!matchProd && !matchOpt && !matchId) return false;
      }

      return true;
    });
  }, [records, periodPreset, dateRange, selectedCategory, selectedTradeType, searchTerm]);

  // ── 7. 통계 메트릭 계산 ──
  const summaryMetrics = useMemo(() => {
    let totalRevenue = 0;
    let totalSettlement = 0;
    let totalFee = 0;
    let totalQty = 0;
    let normalOrderCount = 0;
    let cancelOrderCount = 0;
    let cancelAmount = 0;

    filteredRecords.forEach(r => {
      totalRevenue += Number(r.revenue) || 0;
      totalSettlement += Number(r.settlementAmount) || 0;
      totalFee += Number(r.totalFee) || 0;
      totalQty += Number(r.quantity) || 0;

      if (r.isCancel) {
        cancelOrderCount += 1;
        cancelAmount += Math.abs(Number(r.revenue) || 0);
      } else {
        normalOrderCount += 1;
      }
    });

    const effectiveFeeRate = totalRevenue > 0 ? ((totalFee / totalRevenue) * 100).toFixed(1) : 0;
    const cancelRate = (normalOrderCount + cancelOrderCount) > 0 
      ? ((cancelOrderCount / (normalOrderCount + cancelOrderCount)) * 100).toFixed(1)
      : 0;

    return {
      totalRevenue,
      totalSettlement,
      totalFee,
      totalQty,
      normalOrderCount,
      cancelOrderCount,
      cancelAmount,
      effectiveFeeRate,
      cancelRate
    };
  }, [filteredRecords]);

  // ── 8. 카테고리별 집계 ──
  const categoryStats = useMemo(() => {
    const map = {};
    filteredRecords.forEach(r => {
      const cat = r.category || '기타';
      if (!map[cat]) {
        map[cat] = { category: cat, revenue: 0, settlement: 0, fee: 0, quantity: 0, count: 0 };
      }
      map[cat].revenue += Number(r.revenue) || 0;
      map[cat].settlement += Number(r.settlementAmount) || 0;
      map[cat].fee += Number(r.totalFee) || 0;
      map[cat].quantity += Number(r.quantity) || 0;
      map[cat].count += 1;
    });

    return Object.values(map).sort((a, b) => b.revenue - a.revenue);
  }, [filteredRecords]);

  // ── 9. 인기 상품 TOP 10 랭킹 ──
  const topProducts = useMemo(() => {
    const map = {};
    filteredRecords.forEach(r => {
      const key = r.productName || '알 수 없는 상품';
      if (!map[key]) {
        map[key] = {
          productName: key,
          category: r.category || '기타',
          revenue: 0,
          quantity: 0,
          settlement: 0
        };
      }
      map[key].revenue += Number(r.revenue) || 0;
      map[key].quantity += Number(r.quantity) || 0;
      map[key].settlement += Number(r.settlementAmount) || 0;
    });

    const list = Object.values(map);
    if (rankingSortBy === 'quantity') {
      return list.sort((a, b) => b.quantity - a.quantity).slice(0, 10);
    }
    return list.sort((a, b) => b.revenue - a.revenue).slice(0, 10);
  }, [filteredRecords, rankingSortBy]);

  // ── 10. 일자별 추이 데이터 ──
  const dailyTrends = useMemo(() => {
    const map = {};
    filteredRecords.forEach(r => {
      const d = r.orderDate || '기타';
      if (!map[d]) {
        map[d] = { date: d, revenue: 0, fee: 0, quantity: 0 };
      }
      map[d].revenue += Number(r.revenue) || 0;
      map[d].fee += Number(r.totalFee) || 0;
      map[d].quantity += Number(r.quantity) || 0;
    });

    return Object.values(map).sort((a, b) => a.date.localeCompare(b.date)).slice(-14); // 최근 14개 일자
  }, [filteredRecords]);

  // ── 드래그 앤 드롭으로 드롭된 폴더 및 하위 파일 재귀 추출 유틸리티 ──
  const extractFilesFromDataTransfer = async (dataTransfer) => {
    const items = dataTransfer.items;
    if (!items || items.length === 0) {
      return Array.from(dataTransfer.files || []);
    }

    const files = [];
    async function traverseEntry(entry) {
      if (!entry) return;
      if (entry.isFile) {
        const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
        files.push(file);
      } else if (entry.isDirectory) {
        const dirReader = entry.createReader();
        const entries = await new Promise((resolve, reject) => {
          const acc = [];
          function readBatch() {
            dirReader.readEntries(batch => {
              if (!batch || batch.length === 0) {
                resolve(acc);
              } else {
                acc.push(...batch);
                readBatch();
              }
            }, reject);
          }
          readBatch();
        });
        for (const child of entries) {
          await traverseEntry(child);
        }
      }
    }

    const promises = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (typeof item.webkitGetAsEntry === 'function') {
        const entry = item.webkitGetAsEntry();
        if (entry) {
          promises.push(traverseEntry(entry));
          continue;
        }
      }
      const file = item.getAsFile();
      if (file) files.push(file);
    }
    await Promise.all(promises);
    return files;
  };

  // ── 파일 및 폴더 업로드 종합 파이프라인 ──
  const handleFilesUpload = async (rawFiles) => {
    const files = Array.from(rawFiles || []);
    if (files.length === 0) return;

    setIsUploading(true);
    setUploadFeedback(null);
    setUploadProgressText('업로드 대상 엑셀 파일 검증 중...');

    try {
      // 1. 유효한 쿠팡 2P 엑셀 파일만 필터링 (임시파일 ~$ 및 비엑셀 제외)
      const eligibleFiles = files.filter(f => isEligibleCoupang2pFile(f.name));

      if (eligibleFiles.length === 0) {
        setUploadFeedback({
          type: 'error',
          message: `선택된 ${files.length}개 파일 중 처리 가능한 엑셀 파일(.xlsx, .xls)이 없거나, 임시 파일(~$)입니다.`
        });
        setIsUploading(false);
        return;
      }

      // 2. 파일별 순차 파싱
      const fileDataList = [];
      let totalParsedRows = 0;
      for (let i = 0; i < eligibleFiles.length; i++) {
        const file = eligibleFiles[i];
        setUploadProgressText(`엑셀 데이터 분석 중 (${i + 1}/${eligibleFiles.length}): ${file.name}`);
        const buffer = await file.arrayBuffer();
        const parsed = parseCoupang2pExcel(buffer, file.name);
        totalParsedRows += (parsed || []).length;
        fileDataList.push({
          fileName: file.name,
          records: parsed || []
        });
      }

      setUploadProgressText('주문ID 기준 중복 검증 및 클라우드 적재 중...');

      // 3. 기존 데이터 안전 확보 (마운트 직후 비동기 로딩 중 업로드 시 기존 데이터 유실 방지)
      let baseRecords = records;
      let baseFileNames = fileNames;
      if (!baseRecords || baseRecords.length === 0) {
        const idbData = await getCoupang2pDataFromIndexedDb();
        if (idbData && Array.isArray(idbData.records) && idbData.records.length > 0) {
          baseRecords = idbData.records;
          baseFileNames = idbData.fileNames || [];
        } else {
          const cloudData = await syncCoupang2pDataFromCloud();
          if (cloudData && Array.isArray(cloudData.records)) {
            baseRecords = cloudData.records;
            baseFileNames = cloudData.fileNames || [];
          }
        }
      }

      // 4. 주문ID 기준 정밀 중복 방지 및 데이터 병합
      const { mergedNames, mergedRecords, stats } = mergeAndDeduplicateCoupang2pData(
        baseRecords,
        baseFileNames,
        fileDataList
      );

      const savedPayload = await saveCoupang2pData(mergedNames, mergedRecords);

      // ★ 즉시 React 상태 동기화
      if (savedPayload) {
        setDataState(savedPayload);
      }

      // 새로 파싱된 레코드들의 일자 범위 계산
      const uploadedDates = [];
      fileDataList.forEach(f => {
        (f.records || []).forEach(r => {
          if (r.orderDate) uploadedDates.push(r.orderDate);
        });
      });
      uploadedDates.sort();
      const minDate = uploadedDates[0] || '';
      const maxDate = uploadedDates[uploadedDates.length - 1] || '';
      const dateRangeText = (minDate && maxDate) ? ` (판매기간: ${minDate} ~ ${maxDate})` : '';

      if (savedPayload?.cloudSaved === false) {
        setUploadFeedback({
          type: 'error',
          stats,
          message: `[파이어베이스 보안 규칙 권한 차단] 브라우저에는 임시 보존되었으나, 파이어베이스 규칙(isVerifiedUser)으로 인해 클라우드 DB 저장이 거부되었습니다. Firestore 규칙에서 coupang2pReports의 write 권한을 확인해 주세요.`
        });
      } else {
        setUploadFeedback({
          type: 'success',
          stats,
          minDate,
          maxDate,
          message: `${stats.totalFilesScanned}개 파일 분석 완료: ${stats.addedFilesCount}개 파일 정상 적재, 신규 주문 ${stats.newRecordsAdded.toLocaleString()}건 등록${dateRangeText} (주문ID 중복 ${stats.duplicatesExcluded.toLocaleString()}건 이중 합산 방지 완료)`
        });
      }
    } catch (err) {
      console.error(err);
      setUploadFeedback({
        type: 'error',
        message: `업로드 처리 중 오류 발생: ${err.message}`
      });
    } finally {
      setIsUploading(false);
      setUploadProgressText('');
    }
  };

  // ── 드래그 앤 드롭 핸들러 (폴더/파일 일괄 지원) ──
  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    if (isUploading) return;

    try {
      const droppedFiles = await extractFilesFromDataTransfer(e.dataTransfer);
      if (droppedFiles.length > 0) {
        handleFilesUpload(droppedFiles);
      }
    } catch (err) {
      console.error('Error handling dropped folder/files:', err);
    }
  };

  // ── 기존 적재 데이터 전체 중복 검사 및 정리 핸들러 ──
  const handleCleanDuplicates = () => {
    if (!window.confirm('적재된 전체 2P 데이터의 중복 주문(주문ID 기준)을 점검하고 정리하시겠습니까?')) return;
    const res = cleanAndDeduplicateAllSavedCoupang2pData();
    if (res?.payload) {
      setDataState(res.payload);
    }
    if (res.removedCount > 0) {
      alert(`[중복 정리 완료] 총 ${res.removedCount.toLocaleString()}건의 중복 데이터가 안전하게 정리되었습니다.\n(정리 후 고유 레코드: ${res.afterCount.toLocaleString()}건)`);
    } else {
      alert(`[점검 완료] 현재 적재된 모든 데이터(${res.afterCount.toLocaleString()}건)가 이미 100% 고유하며 중복이 없습니다.`);
    }
  };

  // 엑셀 다운로드 핸들러
  const handleExportExcel = () => {
    if (filteredRecords.length === 0) {
      alert('다운로드할 데이터가 없습니다.');
      return;
    }

    const exportRows = filteredRecords.map((r, idx) => ({
      'No': idx + 1,
      '매출인식일': r.orderDate,
      '발생일(결제일)': r.payDate,
      '주문ID': r.orderId,
      '거래유형': r.tradeType,
      '카테고리': r.category,
      '원본카테고리': r.rawCategory,
      '등록상품명': r.productName,
      '옵션명': r.optionName,
      '판매가': r.unitPrice,
      '판매수량': r.quantity,
      '판매액': r.salesAmount,
      '쿠팡지원할인': r.coupangDiscount,
      '매출금액': r.revenue,
      '판매수수료(VAT포함)': r.totalFee,
      '정산대상액': r.settlementAmount,
      '수수료율(%)': r.feeRate,
      '세금계산서발행월': r.taxMonth,
      '파일명': r.fileName
    }));

    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '2P 판매내역');
    XLSX.writeFile(wb, `쿠팡_2P_판매내역_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // 카테고리 매핑 규칙 추가 핸들러
  const handleAddCategoryRule = () => {
    if (!newRawCategoryInput.trim() || !newMappedCategoryInput.trim()) {
      alert('쿠팡 원본 카테고리명과 변경할 카테고리명을 모두 입력해주세요.');
      return;
    }

    const raw = newRawCategoryInput.trim();
    const mapped = newMappedCategoryInput.trim();
    const updated = { ...categoryRules, [raw]: mapped };

    setCategoryRules(updated);
    saveCoupang2pCategoryRules(updated);

    // 기존 적재 데이터에도 새 매핑 즉시 반영
    if (records.length > 0) {
      saveCoupang2pData(fileNames, records);
    }

    setNewRawCategoryInput('');
    setNewMappedCategoryInput('');
    alert(`[규칙 추가 완료] "${raw}" ➡️ "${mapped}" 매핑이 저장되었습니다.`);
  };

  // 카테고리 매핑 규칙 삭제 핸들러
  const handleDeleteCategoryRule = (key) => {
    if (!window.confirm(`"${key}" 매핑 규칙을 삭제하시겠습니까?`)) return;
    const updated = { ...categoryRules };
    delete updated[key];
    setCategoryRules(updated);
    saveCoupang2pCategoryRules(updated);
    if (records.length > 0) {
      saveCoupang2pData(fileNames, records);
    }
  };

  // 기본 규칙으로 초기화
  const handleResetDefaultCategoryRules = () => {
    if (!window.confirm('기본 카테고리 매핑 규칙(PC파워->파워서플라이, PC케이스->케이스 등)으로 초기화하시겠습니까?')) return;
    setCategoryRules({ ...DEFAULT_2P_CATEGORY_MAPPINGS });
    saveCoupang2pCategoryRules({ ...DEFAULT_2P_CATEGORY_MAPPINGS });
    if (records.length > 0) {
      saveCoupang2pData(fileNames, records);
    }
  };

  return (
    <div className="space-y-6 pb-16 max-w-[1600px] mx-auto font-sans">
      
      {/* ── 숨겨진 전역 파일/폴더 선택 Input (어디서 버튼을 눌러도 항상 100% 확실하게 파일 다이얼로그 창 오픈) ── */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".xlsx, .xls"
        onChange={e => {
          if (e.target.files && e.target.files.length > 0) {
            handleFilesUpload(e.target.files);
          }
        }}
        className="hidden"
      />
      <input
        ref={folderInputRef}
        type="file"
        webkitdirectory=""
        directory=""
        multiple
        onChange={e => {
          if (e.target.files && e.target.files.length > 0) {
            handleFilesUpload(e.target.files);
          }
        }}
        className="hidden"
      />

      {/* ── 상단 웰컴 & 브리핑 카드 ── */}
      <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 rounded-2xl p-6 md:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 mb-2.5">
              <ShoppingBag size={14} />
              <span className="text-xs font-bold">쿠팡 2P 마켓플레이스</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-black text-[#191f28] dark:text-white tracking-tight">
              2P 판매 실적 & 정산 인텔리전스
            </h1>
            <p className="text-sm text-[#8b95a1] font-medium mt-1">
              쿠팡 2P(판매자 배송/정산) 데이터를 누적 적재하고 수수료 및 카테고리별 실마진을 분석합니다.
            </p>
          </div>

          {/* 탭 네비게이션 */}
          <div className="flex bg-[#f2f4f6] dark:bg-slate-800 p-1 rounded-2xl gap-1 w-full md:w-auto overflow-x-auto">
            <button
              onClick={() => handleSubTabChange('dashboard')}
              className={`flex-1 md:flex-initial flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'dashboard'
                  ? 'bg-white dark:bg-slate-700 text-[#3182f6] dark:text-white shadow-sm font-black'
                  : 'text-[#8b95a1] hover:text-[#4e5968] dark:hover:text-gray-300'
              }`}
            >
              <BarChart3 size={15} />
              <span>2P 대시보드</span>
            </button>
            <button
              onClick={() => handleSubTabChange('table')}
              className={`flex-1 md:flex-initial flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'table'
                  ? 'bg-white dark:bg-slate-700 text-[#3182f6] dark:text-white shadow-sm font-black'
                  : 'text-[#8b95a1] hover:text-[#4e5968] dark:hover:text-gray-300'
              }`}
            >
              <FileSpreadsheet size={15} />
              <span>판매 상세 내역</span>
            </button>
            <button
              onClick={() => handleSubTabChange('upload')}
              className={`flex-1 md:flex-initial flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'upload'
                  ? 'bg-white dark:bg-slate-700 text-[#3182f6] dark:text-white shadow-sm font-black'
                  : 'text-[#8b95a1] hover:text-[#4e5968] dark:hover:text-gray-300'
              }`}
            >
              <Upload size={15} />
              <span>엑셀 업로드 ({fileNames.length})</span>
            </button>
            <button
              onClick={() => handleSubTabChange('category_rules')}
              className={`flex-1 md:flex-initial flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'category_rules'
                  ? 'bg-white dark:bg-slate-700 text-[#3182f6] dark:text-white shadow-sm font-black'
                  : 'text-[#8b95a1] hover:text-[#4e5968] dark:hover:text-gray-300'
              }`}
            >
              <Tag size={15} />
              <span>카테고리 매핑</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── 클라우드 동기화 중 배너 ── */}
      {isSyncing && (
        <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/40 rounded-2xl px-4 py-2.5 flex items-center justify-between text-xs text-[#3182f6] font-bold">
          <div className="flex items-center gap-2">
            <RefreshCw size={14} className="animate-spin" />
            <span>클라우드에서 최신 쿠팡 2P 데이터를 안전하게 동기화 중입니다...</span>
          </div>
          <span className="text-[11px] text-[#8b95a1] font-normal">Spark Free DB 실시간 캐싱</span>
        </div>
      )}

      {/* ── 선택된 기간에 데이터가 없고 전체 데이터는 있을 때의 스마트 안내 배너 ── */}
      {(activeTab === 'dashboard' || activeTab === 'table') && filteredRecords.length === 0 && records.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold">
            <AlertCircle size={16} className="text-amber-600 shrink-0" />
            <span>
              현재 선택된 기간({periodPreset === 'CUSTOM' ? `${dateRange?.from || '시작'} ~ ${dateRange?.to || '종료'}` : periodPreset === 'THIS_MONTH' ? '이번 달' : '지난 달'})에는 쿠팡 2P 판매 내역이 없습니다. (전체 누적 적재: {records.length.toLocaleString()}건)
            </span>
          </div>
          <button
            onClick={() => setPeriodPreset('ALL')}
            className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shrink-0 transition-all cursor-pointer shadow-xs"
          >
            전체 기간 데이터 보기
          </button>
        </div>
      )}

      {/* ── 공통 필터 바 (대시보드 / 테이블 탭 전용) ── */}
      {(activeTab === 'dashboard' || activeTab === 'table') && (
        <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* 기간 프리셋 */}
            <div className="flex bg-[#f2f4f6] dark:bg-slate-800 p-1 rounded-xl gap-1">
              {[
                { id: 'ALL', label: `전체 기간 (${records.length.toLocaleString()}건)` },
                { 
                  id: 'CUSTOM', 
                  label: dateRange?.from && dateRange?.to 
                    ? `상단 기간 (${dateRange.from} ~ ${dateRange.to})` 
                    : '상단 기간 연동' 
                },
                { id: 'THIS_MONTH', label: '이번 달' },
                { id: 'LAST_MONTH', label: '지난 달' }
              ].map(p => (
                <button
                  key={p.id}
                  onClick={() => setPeriodPreset(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    periodPreset === p.id 
                      ? 'bg-white dark:bg-slate-700 text-[#3182f6] dark:text-white shadow-xs' 
                      : 'text-[#8b95a1] hover:text-[#4e5968]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* 카테고리 필터 */}
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-[#f2f4f6] dark:bg-slate-800 text-xs font-bold border border-transparent focus:border-[#3182f6] outline-none cursor-pointer"
            >
              <option value="ALL">전체 카테고리 ({availableCategories.length})</option>
              {availableCategories.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            {/* 거래유형 필터 */}
            <select
              value={selectedTradeType}
              onChange={e => setSelectedTradeType(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-[#f2f4f6] dark:bg-slate-800 text-xs font-bold border border-transparent focus:border-[#3182f6] outline-none cursor-pointer"
            >
              <option value="ALL">전체 거래유형</option>
              <option value="주문 정산">주문 정산만</option>
              <option value="주문 정산취소">취소/반품만</option>
            </select>
          </div>

          {/* 우측 검색 및 엑셀 다운로드 */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="주문ID, 상품명 검색..."
                className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-[#f2f4f6] dark:bg-slate-800 text-xs font-semibold border border-transparent focus:border-[#3182f6] outline-none"
              />
              {searchTerm && (
                <button onClick={() => setSearchTerm('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400">
                  <X size={13} />
                </button>
              )}
            </div>

            <button
              onClick={handleExportExcel}
              disabled={filteredRecords.length === 0}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white shadow-xs transition-all flex items-center gap-1.5 shrink-0 disabled:opacity-50"
            >
              <Download size={14} />
              <span>엑셀 추출</span>
            </button>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* ── 탭 1. 2P 실적 대시보드 ───────────────────────────────── */}
      {/* ────────────────────────────────────────────────────────── */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          
          {/* 핵심 KPI 카드 4종 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            {/* 총 매출액 */}
            <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-5 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-[#8b95a1] mb-2">
                <span>2P 총 매출액</span>
                <span className="w-2 h-2 rounded-full bg-[#3182f6]" />
              </div>
              <p className="text-2xl md:text-3xl font-black text-[#191f28] dark:text-white tracking-tight">
                {summaryMetrics.totalRevenue.toLocaleString()}
                <span className="text-sm font-bold text-[#8b95a1] ml-1">원</span>
              </p>
              <p className="text-xs text-[#8b95a1] font-medium mt-2 flex items-center justify-between">
                <span>정산 건수: {summaryMetrics.normalOrderCount}건</span>
                {summaryMetrics.cancelAmount > 0 && (
                  <span className="text-rose-500 font-bold">취소 -{summaryMetrics.cancelAmount.toLocaleString()}원</span>
                )}
              </p>
            </div>

            {/* 순 정산대상액 */}
            <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-5 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-[#8b95a1] mb-2">
                <span>실 정산대상액 (입금예정)</span>
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
              </div>
              <p className="text-2xl md:text-3xl font-black text-emerald-600 tracking-tight">
                {summaryMetrics.totalSettlement.toLocaleString()}
                <span className="text-sm font-bold text-[#8b95a1] ml-1">원</span>
              </p>
              <p className="text-xs text-[#8b95a1] font-medium mt-2">
                매출액 - 쿠팡 수수료 차감 후 실수령액
              </p>
            </div>

            {/* 쿠팡 판매수수료 총액 */}
            <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-5 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-[#8b95a1] mb-2">
                <span>쿠팡 판매수수료 (VAT포함)</span>
                <span className="w-2 h-2 rounded-full bg-rose-500" />
              </div>
              <p className="text-2xl md:text-3xl font-black text-rose-500 tracking-tight">
                {summaryMetrics.totalFee.toLocaleString()}
                <span className="text-sm font-bold text-[#8b95a1] ml-1">원</span>
              </p>
              <p className="text-xs text-[#8b95a1] font-medium mt-2 flex items-center justify-between">
                <span>실효 수수료율</span>
                <span className="text-rose-500 font-bold">{summaryMetrics.effectiveFeeRate}%</span>
              </p>
            </div>

            {/* 총 판매수량 */}
            <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-5 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-[#8b95a1] mb-2">
                <span>순 판매수량</span>
                <span className="w-2 h-2 rounded-full bg-purple-500" />
              </div>
              <p className="text-2xl md:text-3xl font-black text-[#191f28] dark:text-white tracking-tight">
                {summaryMetrics.totalQty.toLocaleString()}
                <span className="text-sm font-bold text-[#8b95a1] ml-1">개</span>
              </p>
              <p className="text-xs text-[#8b95a1] font-medium mt-2 flex items-center justify-between">
                <span>취소/반품 {summaryMetrics.cancelOrderCount}건</span>
                <span className="text-amber-600 font-bold">취소율 {summaryMetrics.cancelRate}%</span>
              </p>
            </div>

          </div>

          {/* ── 카테고리별 실적 & 일자별 매출 추이 ── */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* 카테고리별 실적 (Col 5) */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-6 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Tag size={17} className="text-[#3182f6]" />
                  <h3 className="font-bold text-[#191f28] dark:text-white text-base">카테고리별 매출 비중</h3>
                </div>
                <span className="text-xs text-[#8b95a1] font-semibold">{categoryStats.length}개 분류</span>
              </div>

              <div className="space-y-3.5">
                {categoryStats.map(cat => {
                  const share = summaryMetrics.totalRevenue > 0 
                    ? Math.round((cat.revenue / summaryMetrics.totalRevenue) * 100) 
                    : 0;
                  return (
                    <div key={cat.category} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-[#191f28] dark:text-white flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-[#3182f6]" />
                          {cat.category}
                          <span className="text-[10px] text-[#8b95a1] font-normal">({cat.quantity}개)</span>
                        </span>
                        <span className="text-[#191f28] dark:text-white">
                          {cat.revenue.toLocaleString()}원 <span className="text-[#8b95a1] font-normal">({share}%)</span>
                        </span>
                      </div>
                      <div className="w-full bg-[#f2f4f6] dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                        <div className="bg-[#3182f6] h-full rounded-full transition-all duration-300" style={{ width: `${share}%` }} />
                      </div>
                    </div>
                  );
                })}

                {categoryStats.length === 0 && (
                  <div className="py-12 text-center text-[#8b95a1] text-xs font-medium">
                    조회된 카테고리 데이터가 없습니다.
                  </div>
                )}
              </div>
            </div>

            {/* 일자별 매출 추이 (Col 7) */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-6 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <TrendingUp size={17} className="text-[#3182f6]" />
                  <h3 className="font-bold text-[#191f28] dark:text-white text-base">최근 일자별 매출 추이</h3>
                </div>
                <span className="text-xs text-[#8b95a1]">최근 {dailyTrends.length}일간</span>
              </div>

              {dailyTrends.length > 0 ? (
                <div className="space-y-3">
                  {(() => {
                    const maxDaily = Math.max(...dailyTrends.map(d => Math.max(0, d.revenue)), 10000);
                    return (
                      <>
                        <div className="h-44 flex items-end gap-2 pt-6 pb-2 border-b border-[#e5e8eb] dark:border-slate-800 overflow-x-auto custom-scrollbar">
                          {dailyTrends.map(d => {
                            const safeRev = Math.max(0, d.revenue);
                            const hRatio = maxDaily > 0 ? Math.max(Math.min((safeRev / maxDaily) * 100, 100), safeRev > 0 ? 6 : 2) : 2;
                            return (
                              <div key={d.date} className="flex-1 min-w-[36px] h-full flex flex-col justify-end items-center group relative cursor-pointer">
                                {/* 툴팁 */}
                                <div className="absolute top-0 opacity-0 group-hover:opacity-100 transition-all duration-150 bg-slate-900/95 backdrop-blur-md text-white text-[10px] font-bold px-2.5 py-1.5 rounded-xl pointer-events-none whitespace-nowrap z-20 shadow-xl border border-slate-700">
                                  <span className="font-mono text-orange-400">{d.date}</span>: {d.revenue.toLocaleString()}원 ({d.quantity}개)
                                </div>
                                
                                {/* 막대 배경 트랙 및 채우기 바 */}
                                <div className="w-full max-w-[28px] bg-[#f2f4f6] dark:bg-slate-800 rounded-t-lg flex-1 flex items-end overflow-hidden mt-6">
                                  <div 
                                    className="w-full bg-[#3182f6] group-hover:bg-[#2272eb] rounded-t-lg transition-all duration-300 shadow-2xs"
                                    style={{ height: `${hRatio}%` }}
                                  />
                                </div>

                                {/* 날짜 라벨 */}
                                <span className="text-[10px] font-bold text-[#8b95a1] truncate w-full text-center mt-1.5 shrink-0">
                                  {d.date.slice(5)}
                                </span>
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-between text-xs text-[#8b95a1] pt-1">
                          <span>💡 막대에 마우스를 올리면 상세 일자별 매출액이 표시됩니다.</span>
                          <span className="text-[11px] font-bold text-[#191f28] dark:text-gray-300 hidden sm:inline">
                            최고 일매출: <span className="font-black text-[#3182f6]">{maxDaily.toLocaleString()}원</span>
                          </span>
                        </div>
                      </>
                    );
                  })()}
                </div>
              ) : (
                <div className="py-20 text-center text-[#8b95a1] text-xs font-medium">
                  조회된 일자별 추이 데이터가 없습니다.
                </div>
              )}
            </div>

          </div>

          {/* ── 인기 판매 상품 TOP 10 ── */}
          <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 p-6 rounded-2xl shadow-sm">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-2">
                <Package size={18} className="text-[#3182f6]" />
                <div>
                  <h3 className="font-bold text-[#191f28] dark:text-white text-base">2P 베스트셀러 상품 TOP 10</h3>
                  <p className="text-xs text-[#8b95a1]">선택한 기간 동안 가장 많이 판매된 상품 순위</p>
                </div>
              </div>

              <div className="flex bg-[#f2f4f6] dark:bg-slate-800 p-1 rounded-xl gap-1">
                <button
                  onClick={() => setRankingSortBy('revenue')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    rankingSortBy === 'revenue' 
                      ? 'bg-white dark:bg-slate-700 text-[#3182f6] dark:text-white shadow-xs' 
                      : 'text-[#8b95a1]'
                  }`}
                >
                  매출액 순
                </button>
                <button
                  onClick={() => setRankingSortBy('quantity')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    rankingSortBy === 'quantity' 
                      ? 'bg-white dark:bg-slate-700 text-[#3182f6] dark:text-white shadow-xs' 
                      : 'text-[#8b95a1]'
                  }`}
                >
                  판매수량 순
                </button>
              </div>
            </div>

            <div className="divide-y divide-[#e5e8eb] dark:divide-slate-800">
              {topProducts.map((prod, idx) => (
                <div key={prod.productName} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`w-6 h-6 rounded-lg text-xs font-black flex items-center justify-center shrink-0 ${
                      idx === 0 ? 'bg-amber-100 text-amber-700 font-extrabold' :
                      idx === 1 ? 'bg-slate-200 text-slate-700 font-extrabold' :
                      idx === 2 ? 'bg-amber-50 text-amber-600' :
                      'text-[#8b95a1]'
                    }`}>
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#191f28] dark:text-white truncate">
                        {prod.productName}
                      </p>
                      <span className="inline-block mt-0.5 px-2 py-0.2 rounded text-[10px] font-bold bg-[#e8f3ff] text-[#1b64da]">
                        {prod.category}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-xs font-black text-[#191f28] dark:text-white">
                      {prod.revenue.toLocaleString()}원
                    </p>
                    <p className="text-[11px] text-[#8b95a1]">
                      {prod.quantity.toLocaleString()}개 · 정산 {prod.settlement.toLocaleString()}원
                    </p>
                  </div>
                </div>
              ))}

              {topProducts.length === 0 && (
                <div className="py-12 text-center text-[#8b95a1] text-xs font-medium">
                  데이터가 없습니다.
                </div>
              )}
            </div>
          </div>

        </div>
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* ── 탭 2. 2P 판매 상세 내역 테이블 ──────────────────────── */}
      {/* ────────────────────────────────────────────────────────── */}
      {activeTab === 'table' && (
        <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4 animate-in fade-in duration-200">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="font-bold text-[#191f28] dark:text-white text-base flex items-center gap-2">
                <FileSpreadsheet size={18} className="text-[#3182f6]" />
                <span>전체 주문/정산 상세 내역 ({filteredRecords.length.toLocaleString()}건)</span>
              </h3>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold border border-emerald-200/80 dark:border-emerald-800/40">
                <ShieldCheck size={13} />
                <span>주문ID 기준 중복 검증 완료</span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-[#8b95a1]">
              <span>페이지당:</span>
              <select
                value={pageSize}
                onChange={e => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
                className="px-2 py-1 rounded-lg bg-[#f2f4f6] dark:bg-slate-800 font-bold border-0 outline-none cursor-pointer"
              >
                <option value={25}>25건</option>
                <option value={50}>50건</option>
                <option value={100}>100건</option>
              </select>
            </div>
          </div>

          <ResponsiveTable className="w-full text-left text-xs">
              <thead className="bg-[#f2f4f6] dark:bg-slate-800 text-[#4e5968] dark:text-gray-300 font-bold uppercase">
                <tr>
                  <th className="p-3">매출인식일</th>
                  <th className="p-3">주문ID</th>
                  <th className="p-3">거래유형</th>
                  <th className="p-3">카테고리</th>
                  <th className="p-3 min-w-[200px]">등록상품명</th>
                  <th className="p-3">옵션</th>
                  <th className="p-3 text-right">수량</th>
                  <th className="p-3 text-right">판매단가</th>
                  <th className="p-3 text-right">매출금액</th>
                  <th className="p-3 text-right">수수료(VAT)</th>
                  <th className="p-3 text-right">정산대상액</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e8eb] dark:divide-slate-800">
                {filteredRecords.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((r, i) => (
                  <tr key={r.id || i} className={`hover:bg-gray-50 dark:hover:bg-slate-800/50 transition-colors ${r.isCancel ? 'bg-rose-50/30' : ''}`}>
                    <td className="p-3 font-mono text-[#8b95a1] whitespace-nowrap">{r.orderDate}</td>
                    <td className="p-3 font-mono font-medium text-[#4e5968] dark:text-gray-300 whitespace-nowrap">{r.orderId}</td>
                    <td className="p-3 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        r.isCancel 
                          ? 'bg-rose-100 text-rose-700' 
                          : 'bg-blue-50 text-[#1b64da]'
                      }`}>
                        {r.tradeType}
                      </span>
                    </td>
                    <td className="p-3 whitespace-nowrap font-bold text-[#191f28] dark:text-white">{r.category}</td>
                    <td className="p-3 font-medium text-[#191f28] dark:text-white truncate max-w-xs" title={r.productName}>
                      {r.productName}
                    </td>
                    <td className="p-3 text-[#8b95a1] truncate max-w-[120px]">{r.optionName || '-'}</td>
                    <td className={`p-3 text-right font-bold ${r.quantity < 0 ? 'text-rose-600' : 'text-[#191f28] dark:text-white'}`}>
                      {r.quantity}
                    </td>
                    <td className="p-3 text-right text-[#8b95a1] whitespace-nowrap">{(r.unitPrice || 0).toLocaleString()}원</td>
                    <td className={`p-3 text-right font-black whitespace-nowrap ${r.revenue < 0 ? 'text-rose-600' : 'text-[#191f28] dark:text-white'}`}>
                      {(r.revenue || 0).toLocaleString()}원
                    </td>
                    <td className={`p-3 text-right font-medium whitespace-nowrap ${r.totalFee < 0 ? 'text-rose-600' : 'text-rose-500'}`}>
                      {(r.totalFee || 0).toLocaleString()}원
                    </td>
                    <td className={`p-3 text-right font-bold whitespace-nowrap ${r.settlementAmount < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {(r.settlementAmount || 0).toLocaleString()}원
                    </td>
                  </tr>
                ))}

                {filteredRecords.length === 0 && (
                  <tr>
                    <td colSpan={11} className="py-16 text-center text-[#8b95a1] text-xs">
                      조건에 맞는 2P 판매 데이터가 없습니다.
                    </td>
                  </tr>
                )}
              </tbody>
            </ResponsiveTable>

          {/* 페이징 컨트롤 */}
          {filteredRecords.length > pageSize && (
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-[#8b95a1]">
                {((currentPage - 1) * pageSize) + 1} - {Math.min(currentPage * pageSize, filteredRecords.length)} / 총 {filteredRecords.length.toLocaleString()}건
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-3 py-1 rounded-lg border border-[#e5e8eb] dark:border-slate-800 text-xs font-bold disabled:opacity-40"
                >
                  이전
                </button>
                <span className="text-xs font-bold px-2">
                  {currentPage} / {Math.ceil(filteredRecords.length / pageSize)}
                </span>
                <button
                  onClick={() => setCurrentPage(p => Math.min(Math.ceil(filteredRecords.length / pageSize), p + 1))}
                  disabled={currentPage >= Math.ceil(filteredRecords.length / pageSize)}
                  className="px-3 py-1 rounded-lg border border-[#e5e8eb] dark:border-slate-800 text-xs font-bold disabled:opacity-40"
                >
                  다음
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* ── 탭 3. 엑셀 업로드 및 파일 관리 ───────────────────────── */}
      {/* ────────────────────────────────────────────────────────── */}
      {activeTab === 'upload' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          
          {/* 드래그 앤 드롭 & 폴더/파일 업로더 */}
          <div 
            onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragOver(true); }}
            onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragOver(false); }}
            onDrop={handleDrop}
            className={`bg-white dark:bg-slate-900 border-2 border-dashed rounded-2xl p-8 shadow-sm transition-all duration-200 ${
              isDragOver 
                ? 'border-[#3182f6] bg-blue-50/50 dark:bg-blue-950/30 scale-[1.01]' 
                : 'border-[#e5e8eb] dark:border-slate-800'
            }`}
          >
            <div className="max-w-xl mx-auto text-center space-y-4">
              <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto shadow-inner transition-colors ${
                isDragOver 
                  ? 'bg-[#3182f6] text-white' 
                  : 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400'
              }`}>
                {isDragOver ? <FolderUp size={30} className="animate-bounce" /> : <Upload size={28} />}
              </div>

              <div>
                <h3 className="text-lg font-black text-[#191f28] dark:text-white">
                  쿠팡 2P 정산 엑셀 파일 / 폴더 업로드
                </h3>
                <p className="text-xs text-[#8b95a1] font-medium mt-1">
                  쿠팡 정산 엑셀 파일 또는 <strong>폴더를 통째로 드래그</strong>하거나 아래 버튼을 클릭하세요.
                </p>
                <p className="text-[11px] text-[#3182f6] dark:text-blue-400 font-semibold mt-1 flex items-center justify-center gap-1">
                  <ShieldCheck size={13} />
                  <span>주문ID 기준 100% 자동 중복 필터링 (취소건/복수품목 보존 & 이중 매출 방지)</span>
                </p>
              </div>

              {/* 폴더 & 개별 파일 업로드 버튼 2종 */}
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                {/* 1. 폴더 채로 업로드 버튼 */}
                <button
                  type="button"
                  onClick={handleOpenFolderDialog}
                  disabled={isUploading}
                  className="px-5 py-3 rounded-2xl bg-[#191f28] hover:bg-black dark:bg-slate-800 dark:hover:bg-slate-700 active:scale-95 text-white font-bold text-xs shadow-md transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50"
                  title="쿠팡 정산 엑셀 폴더 선택 창 열기"
                >
                  <FolderUp size={16} className="text-amber-400" />
                  <span>폴더 채로 업로드</span>
                </button>

                {/* 2. 엑셀 파일 개별 선택 버튼 */}
                <button
                  type="button"
                  onClick={handleOpenFileDialog}
                  disabled={isUploading}
                  className="px-5 py-3 rounded-2xl bg-[#3182f6] hover:bg-[#2272eb] active:scale-95 text-white font-bold text-xs shadow-md shadow-[#3182f6]/20 transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50"
                  title="쿠팡 정산 엑셀 파일 선택 창 열기"
                >
                  <FileSpreadsheet size={16} />
                  <span>엑셀 파일 개별 선택</span>
                </button>
              </div>

              {/* 업로드 진행 상태 */}
              {isUploading && (
                <div className="flex flex-col items-center gap-2 py-2">
                  <div className="w-6 h-6 border-2 border-[#3182f6] border-t-transparent rounded-full animate-spin" />
                  <p className="text-xs font-bold text-[#3182f6] animate-pulse">
                    {uploadProgressText || '엑셀 파일을 고속 파싱 및 중복 검증 중입니다...'}
                  </p>
                </div>
              )}

              {/* 업로드 결과 피드백 카드 */}
              {uploadFeedback && (
                <div className={`p-4.5 rounded-2xl text-xs space-y-2.5 text-left border ${
                  uploadFeedback.type === 'success' 
                    ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/40' 
                    : 'bg-rose-50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/40'
                }`}>
                  <div className="flex items-center gap-2 font-bold text-sm">
                    {uploadFeedback.type === 'success' ? <CheckCircle2 size={18} className="text-emerald-600 shrink-0" /> : <AlertTriangle size={18} className="text-rose-600 shrink-0" />}
                    <span>{uploadFeedback.message}</span>
                  </div>

                  {uploadFeedback.stats && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-semibold">
                      <div className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-900/50 border border-emerald-200/50">
                        <span className="text-[10px] text-[#8b95a1] block">검사 파일</span>
                        <span className="font-extrabold text-[#191f28] dark:text-white">{uploadFeedback.stats.totalFilesScanned}개</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-900/50 border border-emerald-200/50">
                        <span className="text-[10px] text-[#8b95a1] block">신규 적재 파일</span>
                        <span className="font-extrabold text-emerald-600">{uploadFeedback.stats.addedFilesCount}개</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-900/50 border border-emerald-200/50">
                        <span className="text-[10px] text-[#8b95a1] block">신규 등록 주문</span>
                        <span className="font-extrabold text-[#3182f6]">{uploadFeedback.stats.newRecordsAdded.toLocaleString()}건</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-900/50 border border-emerald-200/50">
                        <span className="text-[10px] text-[#8b95a1] block">주문ID 중복 차단</span>
                        <span className="font-extrabold text-amber-600 dark:text-amber-400">{uploadFeedback.stats.duplicatesExcluded.toLocaleString()}건 보호</span>
                      </div>
                    </div>
                  )}

                  {uploadFeedback.stats?.skippedFiles?.length > 0 && (
                    <div className="pt-2 border-t border-emerald-200/60 dark:border-emerald-800/40 text-[11px] space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-bold text-[#191f28] dark:text-gray-200 flex items-center gap-1.5">
                          <CheckCircle2 size={14} className="text-emerald-500" />
                          <span>주문ID 중복 확인된 파일 ({uploadFeedback.stats.skippedFiles.length}개)</span>
                        </span>
                        <span className="text-[10px] text-[#8b95a1]">※ 선행 파일과 주문ID가 100% 일치하여 이중 합산되지 않도록 안전하게 제외되었습니다.</span>
                      </div>
                      <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                        {uploadFeedback.stats.skippedFiles.map((sf, i) => (
                          <div key={i} className="flex items-center justify-between text-[10px] p-1.5 rounded-lg bg-white/60 dark:bg-slate-900/40 border border-emerald-100 dark:border-slate-800">
                            <span className="font-mono text-[#4e5968] dark:text-gray-300 truncate max-w-[70%]">{sf.fileName}</span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium shrink-0">{sf.reason}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {uploadFeedback.type === 'success' && (
                    <div className="pt-3 border-t border-emerald-200/60 dark:border-emerald-800/40 flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => {
                          handleSubTabChange('dashboard');
                        }}
                        className="px-4 py-2 rounded-xl bg-[#3182f6] hover:bg-[#2272eb] active:scale-95 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                      >
                        <BarChart3 size={14} />
                        <span>2P 실적 대시보드 바로가기</span>
                      </button>
                      <button
                        onClick={() => {
                          handleSubTabChange('table');
                        }}
                        className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-gray-50 dark:hover:bg-slate-700 active:scale-95 text-[#191f28] dark:text-white border border-[#e5e8eb] dark:border-slate-700 font-bold text-xs flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                      >
                        <FileSpreadsheet size={14} />
                        <span>판매 상세 내역 확인하기</span>
                      </button>
                      {uploadFeedback.minDate && (
                        <button
                          onClick={() => {
                            setPeriodPreset('ALL');
                            handleSubTabChange('dashboard');
                          }}
                          className="px-3.5 py-2 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
                        >
                          <span>전체 누적 기간으로 보기</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 업로드된 파일 관리 목록 */}
          <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-[#191f28] dark:text-white text-base flex items-center gap-2">
                  <Folder size={17} className="text-[#3182f6]" />
                  <span>적재된 2P 엑셀 파일 이력 ({fileNames.length}개)</span>
                </h3>
                <p className="text-xs text-[#8b95a1] mt-0.5">동일한 파일을 다시 업로드하면 자동으로 기존 데이터를 덮어써 최신 상태를 유지합니다.</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleOpenFileDialog}
                  disabled={isUploading}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-[#3182f6] hover:bg-[#2272eb] transition-all flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                  title="새 엑셀 파일 선택 창 열기"
                >
                  <Plus size={14} />
                  <span>새 파일 추가</span>
                </button>

                {records.length > 0 && (
                  <button
                    onClick={handleCleanDuplicates}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#3182f6] hover:bg-blue-50 dark:hover:bg-blue-950/30 border border-blue-200 dark:border-blue-800/40 transition-all flex items-center gap-1.5"
                    title="전체 적재 데이터 중복 거래 점검"
                  >
                    <ShieldCheck size={14} />
                    <span>중복 정밀 점검</span>
                  </button>
                )}

                {fileNames.length > 0 && (
                  <button
                    onClick={() => {
                      if (window.confirm('적재된 모든 쿠팡 2P 판매 데이터를 완전히 삭제하시겠습니까?')) {
                        clearAllCoupang2pData();
                        setDataState({ fileNames: [], records: [] });
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 border border-rose-200 transition-all flex items-center gap-1"
                  >
                    <Trash2 size={13} />
                    <span>전체 초기화</span>
                  </button>
                )}
              </div>
            </div>

            <div className="divide-y divide-[#e5e8eb] dark:divide-slate-800">
              {fileNames.map(fName => {
                const fileRecords = records.filter(r => r.fileName === fName);
                const fileSales = fileRecords.reduce((sum, r) => sum + (Number(r.revenue) || 0), 0);
                return (
                  <div key={fName} className="py-3.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileSpreadsheet size={16} className="text-emerald-600 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#191f28] dark:text-white truncate" title={fName}>
                          {fName}
                        </p>
                        <p className="text-[11px] text-[#8b95a1]">
                          {fileRecords.length.toLocaleString()}건의 고유 레코드
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <span className="text-xs font-black text-[#191f28] dark:text-white">
                        {fileSales.toLocaleString()}원
                      </span>
                      <button
                        onClick={() => {
                          if (window.confirm(`"${fName}" 파일의 모든 2P 데이터를 삭제할까요?`)) {
                            const updated = deleteCoupang2pFile(fName, dataState);
                            if (updated) setDataState(updated);
                          }
                        }}
                        className="p-1.5 rounded-lg text-[#8b95a1] hover:text-rose-600 hover:bg-rose-50 transition-all"
                        title="파일 데이터 삭제"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}

              {fileNames.length === 0 && (
                <div className="py-12 text-center text-[#8b95a1] text-xs font-medium">
                  아직 업로드된 2P 파일이 없습니다. 위에서 엑셀 파일 또는 폴더를 업로드해주세요.
                </div>
              )}
            </div>
          </div>

        </div>
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* ── 탭 4. 카테고리 매핑 설정 ─────────────────────────────── */}
      {/* ────────────────────────────────────────────────────────── */}
      {activeTab === 'category_rules' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          
          {/* 매핑 규칙 추가 폼 */}
          <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[#191f28] dark:text-white text-base flex items-center gap-2">
                  <Tag size={17} className="text-[#3182f6]" />
                  <span>쿠팡 2P 카테고리 변환 규칙 추가</span>
                </h3>
                <p className="text-xs text-[#8b95a1] mt-0.5">
                  쿠팡 정산서에 적힌 카테고리명을 표준 카테고리명으로 자동 변환합니다.
                </p>
              </div>

              <button
                onClick={handleResetDefaultCategoryRules}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#8b95a1] hover:text-[#4e5968] bg-[#f2f4f6] dark:bg-slate-800 transition-all flex items-center gap-1"
                title="기본 매핑 규칙(PC파워->파워서플라이, PC케이스->케이스 등)으로 복원"
              >
                <RefreshCw size={13} />
                <span>기본 규칙 복원</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-bold text-[#8b95a1] mb-1">쿠팡 원본 카테고리명</label>
                <input
                  type="text"
                  placeholder="예: PC파워, PC케이스, PC쿨러"
                  value={newRawCategoryInput}
                  onChange={e => setNewRawCategoryInput(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#f2f4f6] dark:bg-slate-800 text-xs font-bold outline-none border border-transparent focus:border-[#3182f6]"
                />
              </div>

              <div className="sm:col-span-2 flex justify-center pt-4">
                <ArrowLeftRight size={18} className="text-gray-400 rotate-90 sm:rotate-0" />
              </div>

              <div className="sm:col-span-5">
                <label className="block text-[11px] font-bold text-[#8b95a1] mb-1">변경할 FulfillFlow 표준명</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="예: 파워서플라이, 케이스, 쿨러"
                    value={newMappedCategoryInput}
                    onChange={e => setNewMappedCategoryInput(e.target.value)}
                    className="flex-1 px-3.5 py-2 rounded-xl bg-[#f2f4f6] dark:bg-slate-800 text-xs font-bold outline-none border border-transparent focus:border-[#3182f6]"
                  />
                  <button
                    onClick={handleAddCategoryRule}
                    className="px-4 py-2 bg-[#3182f6] hover:bg-[#2272eb] active:scale-95 text-white font-bold text-xs rounded-xl shadow-xs transition-all shrink-0"
                  >
                    규칙 추가
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 현재 등록된 매핑 규칙 목록 */}
          <div className="bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
            <h3 className="font-bold text-[#191f28] dark:text-white text-base">
              현재 활성화된 카테고리 매핑 규칙 ({Object.keys(categoryRules).length}개)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {Object.entries(categoryRules).map(([raw, mapped]) => (
                <div
                  key={raw}
                  className="p-3.5 rounded-xl border border-[#e5e8eb] dark:border-slate-800 bg-[#f2f4f6]/50 dark:bg-slate-800/40 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-bold text-[#4e5968] dark:text-gray-300 truncate">{raw}</span>
                    <span className="text-[#8b95a1] text-xs">➡️</span>
                    <span className="text-xs font-black text-[#3182f6] truncate">{mapped}</span>
                  </div>

                  <button
                    onClick={() => handleDeleteCategoryRule(raw)}
                    className="p-1 rounded-md text-[#8b95a1] hover:text-rose-600 transition-colors"
                    title="규칙 삭제"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>

        </div>
      )}

    </div>
  );
}
