import React, { useState, useMemo, useEffect } from 'react';
import ResponsiveTable from '../components/ResponsiveTable';
import {
  ShoppingBag, Upload, TrendingUp, Filter, Calendar, Layers, Download, CheckCircle2,
  ChevronRight, ChevronLeft, BarChart3, Zap, Tag, Box, Settings, X, Plus, Search, AlertTriangle,
  HelpCircle, SlidersHorizontal, Eye, Folder, DollarSign, PieChart, Store, ArrowUpRight,
  ArrowLeftRight, Check, Trash2, RefreshCw
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  parseOpenMarketExcel,
  aggregateMarketData,
  categorizeProduct,
  getCustomCategoryList,
  saveCustomCategoryList,
  addCustomCategory,
  deleteCustomCategory,
  getCustomCategoryRules,
  saveCustomCategoryRules,
  getSavedOpenMarketData,
  saveOpenMarketData,
  clearSavedOpenMarketData,
  isEligibleOpenMarketFile,
  mergeAndDeduplicateOpenMarketData
} from '../utils/openMarketParser';
import {
  getOneDriveConfig,
  saveOneDriveConfig,
  syncOneDriveFolderData,
  connectOneDriveFolder
} from '../utils/oneDriveSyncService';
import { Cloud, Edit3, Clock, FolderGit2 } from 'lucide-react';

export default function MarketReport() {
  const savedData = useMemo(() => getSavedOpenMarketData(), []);
  const [loadedRecords, setLoadedRecords] = useState(() => savedData?.records || []);
  const [fileNames, setFileNames] = useState(() => savedData?.fileNames || []);

  // ── OneDrive 클라우드 자동 동기화 상태 ──
  const [oneDriveConfig, setOneDriveConfig] = useState(() => getOneDriveConfig());
  const [isEditingFolderName, setIsEditingFolderName] = useState(false);
  const [folderNameInput, setFolderNameInput] = useState(() => oneDriveConfig.targetFolderName || '2026년');
  const [syncStatus, setSyncStatus] = useState(null); // { status, message, total, current }
  const [isOneDriveSyncing, setIsOneDriveSyncing] = useState(false);

  // OneDrive 설정 변경 감지 리스너
  useEffect(() => {
    const handleConfigUpdate = (e) => {
      if (e.detail) {
        setOneDriveConfig(e.detail);
        setFolderNameInput(e.detail.targetFolderName || '2026년');
      }
    };
    window.addEventListener('onedrive_config_updated', handleConfigUpdate);
    return () => window.removeEventListener('onedrive_config_updated', handleConfigUpdate);
  }, []);

  // 사용자 정의 카테고리 목록 상태
  const [categoryList, setCategoryList] = useState(() => getCustomCategoryList());
  const [newCategoryNameInput, setNewCategoryNameInput] = useState('');

  // 1:1 제품 개별 매핑 상태 (로컬저장소 연동)
  const [productMappings, setProductMappings] = useState(() => {
    try {
      const saved = localStorage.getItem('erp_openmarket_exact_product_mappings_v1');
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  });

  // 동적 카테고리 목록 객체
  const dynamicCategories = useMemo(() => {
    return categoryList.map(c => ({ id: c, name: c }));
  }, [categoryList]);

  // 메인 활성 탭: 'report' (정식 경영 보고서), 'monthly_compare' (월별 비교), 'matrix' (교차 매트릭스), 'markets' (마켓별), 'categories' (카테고리 종합/관리), 'table' (세부내역), 'unmapped' (미매칭)
  const [activeTab, setActiveTab] = useState('report');

  // 카테고리 통합 탭 내부 서브탭: 'performance' (카테고리 매출 실적), 'product_master' (개별 제품 매핑), 'rules' (규칙 관리)
  const [categorySubTab, setCategorySubTab] = useState('performance');

  // 기간 필터 단위: 'weekly' (주차별), 'monthly' (월별), 'yearly' (연별)
  const [timeGranularity, setTimeGranularity] = useState('weekly');
  const [selectedYear, setSelectedYear] = useState('ALL');
  const [selectedMonth, setSelectedMonth] = useState('ALL');
  const [selectedWeek, setSelectedWeek] = useState('ALL');
  const [quickPeriodPreset, setQuickPeriodPreset] = useState('ALL'); // 'ALL', 'THIS_WEEK', 'LAST_WEEK', 'THIS_MONTH', 'LAST_MONTH'

  // 다차원 세분화 필터 상태
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('ALL');
  const [selectedMarketFilter, setSelectedMarketFilter] = useState('ALL');
  const [priceTierFilter, setPriceTierFilter] = useState('ALL'); // 'ALL', 'HIGH' (10만 이상), 'MID' (3만~10만), 'LOW' (3만 미만)
  const [batchFilter, setBatchFilter] = useState('ALL'); // 'ALL', '오전', '오후'
  const [searchTerm, setSearchTerm] = useState('');

  // 제품 마스터 관리 전용 필터
  const [masterCategoryFilter, setMasterCategoryFilter] = useState('ALL');
  const [masterSearchTerm, setMasterSearchTerm] = useState('');

  // 금액 표시 기준: 'revenue' (결제매출액) | 'settlement' (정산가/입금예정액)
  const [amountMetricMode, setAmountMetricMode] = useState('revenue');

  // 매트릭스 피벗 모드 & 실적 있는 항목만 보기
  const [matrixPivotMode, setMatrixPivotMode] = useState('category_row');
  const [hideEmptyMatrixRows, setHideEmptyMatrixRows] = useState(true);

  // 필터 바 접기/펴기 토글 (스크롤 최소화용)
  const [isFilterPanelExpanded, setIsFilterPanelExpanded] = useState(true);

  // 규칙 설정 모달 상태
  const [categoryRules, setCategoryRules] = useState(() => getCustomCategoryRules());
  const [selectedCategoryForRule, setSelectedCategoryForRule] = useState('파워서플라이');
  const [newKeywordInput, setNewKeywordInput] = useState('');

  // 퀵 매핑 팝업 상태
  const [quickMapTarget, setQuickMapTarget] = useState(null);

  // ── 월별 비교 뷰 전용 1:1 맞대결 선택 상태 ──
  const availableChronMonths = useMemo(() => {
    const months = Array.from(new Set(loadedRecords.map(r => r.month || '2026-01'))).sort();
    return months.length > 0 ? months : ['2026-01'];
  }, [loadedRecords]);

  const [compareMonthA, setCompareMonthA] = useState(() => availableChronMonths[availableChronMonths.length - 1] || '2026-01');
  const [compareMonthB, setCompareMonthB] = useState(() => availableChronMonths[Math.max(0, availableChronMonths.length - 2)] || '2026-01');

  // 클라우드 서버 DB & 규칙 & 매핑 실시간 동기화 수신
  useEffect(() => {
    const handleDataSync = (e) => {
      if (e.detail && Array.isArray(e.detail.records)) {
        setLoadedRecords(e.detail.records);
        if (e.detail.fileNames) setFileNames(e.detail.fileNames);
      }
    };
    const handleRulesSync = () => {
      setCategoryRules(getCustomCategoryRules());
      setCategoryList(getCustomCategoryList());
    };
    const handleMappingsSync = () => {
      setProductMappings(getCustomProductMappings());
    };

    window.addEventListener('openmarket_data_cloud_synced', handleDataSync);
    window.addEventListener('openmarket_rules_updated', handleRulesSync);
    window.addEventListener('openmarket_mappings_updated', handleMappingsSync);

    return () => {
      window.removeEventListener('openmarket_data_cloud_synced', handleDataSync);
      window.removeEventListener('openmarket_rules_updated', handleRulesSync);
      window.removeEventListener('openmarket_mappings_updated', handleMappingsSync);
    };
  }, []);

  // 1:1 제품별 카테고리 직접 지정 핸들러
  const handleDirectProductMapping = (productName, targetCategory) => {
    if (!productName || !targetCategory) return;
    const trimmedName = productName.trim();

    const updatedMappings = { ...productMappings, [trimmedName]: targetCategory };
    setProductMappings(updatedMappings);
    try {
      localStorage.setItem('erp_openmarket_exact_product_mappings_v1', JSON.stringify(updatedMappings));
    } catch (e) {}

    setLoadedRecords(prevRecords => {
      const updated = prevRecords.map(r => {
        if (r.productName.trim() === trimmedName) {
          return { ...r, category: targetCategory };
        }
        return r;
      });
      saveOpenMarketData(fileNames, updated);
      return updated;
    });

    setQuickMapTarget(null);
  };

  // 새 카테고리 직접 등록 핸들러
  const handleAddNewCategory = (name) => {
    if (!name || !name.trim()) return;
    const updated = addCustomCategory(name.trim());
    setCategoryList(updated);
    setSelectedCategoryForRule(name.trim());
    setNewCategoryNameInput('');
  };

  // 카테고리 삭제 핸들러
  const handleDeleteCategory = (catName) => {
    if (catName === '주변기기기타') {
      alert('기본 분류용 [주변기기기타]는 삭제할 수 없습니다.');
      return;
    }
    if (!window.confirm(`'${catName}' 카테고리를 삭제하시겠습니까? 연결된 키워드 규칙도 함께 삭제됩니다.`)) return;
    const updated = deleteCustomCategory(catName);
    setCategoryList(updated);
    if (selectedCategoryForRule === catName) {
      setSelectedCategoryForRule(updated[0] || '주변기기기타');
    }
  };

  // 샘플 데이터 로드 (데모용)
  const handleLoadSampleData = () => {
    const sample = [
      { id: 's1', fileName: '20260102 오전 오픈마켓.xlsx', orderDate: '2026-01-02', year: 2026, month: '2026-01', weekStr: '2026년 01월 1주차', batch: '오전', market: '네이버 스마트스토어', buyerName: 'Customer 01', productName: 'Sample PSU 700W 풀체인지 700W 80PLUS BRONZE', category: '파워서플라이', quantity: 15, amount: 1125000, settlementAmount: 1046250, unitPrice: 75000, settlementUnitPrice: 69750 },
      { id: 's2', fileName: '20260102 오전 오픈마켓.xlsx', orderDate: '2026-01-02', year: 2026, month: '2026-01', weekStr: '2026년 01월 1주차', batch: '오전', market: '네이버 스마트스토어', buyerName: 'Customer 02', productName: 'FulfillFlow Airflow Mesh Mid-Tower Case (Black)', category: 'PC CASE', quantity: 20, amount: 960000, settlementAmount: 892800, unitPrice: 48000, settlementUnitPrice: 44640 },
      { id: 's3', fileName: '20260102 오전 오픈마켓.xlsx', orderDate: '2026-01-02', year: 2026, month: '2026-01', weekStr: '2026년 01월 1주차', batch: '오전', market: '지마켓', buyerName: 'Customer 03', productName: 'Mechanical Keyboard PBT', category: '키보드', quantity: 8, amount: 552000, settlementAmount: 496800, unitPrice: 69000, settlementUnitPrice: 62100 },
      { id: 's4', fileName: '20260102 오전 오픈마켓.xlsx', orderDate: '2026-01-02', year: 2026, month: '2026-01', weekStr: '2026년 01월 1주차', batch: '오전', market: '토스', buyerName: 'Customer 04', productName: 'NVMe Gen4 SSD 1TB', category: 'SSD', quantity: 12, amount: 1188000, settlementAmount: 1104840, unitPrice: 99000, settlementUnitPrice: 92070 },
      { id: 's5', fileName: '20260102 오전 오픈마켓.xlsx', orderDate: '2026-01-02', year: 2026, month: '2026-01', weekStr: '2026년 01월 1주차', batch: '오전', market: '알리익스프레스', buyerName: 'Customer 05', productName: 'Gaming Mechanical Keyboard M5', category: 'GAMDIAS', quantity: 10, amount: 450000, settlementAmount: 405000, unitPrice: 45000, settlementUnitPrice: 40500 },
      { id: 's6', fileName: '20260102 오후 오픈마켓.xlsx', orderDate: '2026-01-02', year: 2026, month: '2026-01', weekStr: '2026년 01월 1주차', batch: '오후', market: '네이버 스마트스토어', buyerName: 'Customer 06', productName: 'FulfillFlow Liquid Cooler 240 ARGB', category: '쿨러', quantity: 5, amount: 395000, settlementAmount: 367350, unitPrice: 79000, settlementUnitPrice: 73470 },
      { id: 's7', fileName: '20260102 오후 오픈마켓.xlsx', orderDate: '2026-01-02', year: 2026, month: '2026-01', weekStr: '2026년 01월 1주차', batch: '오후', market: '지마켓', buyerName: 'Customer 07', productName: 'Vertical GPU Bracket ARGB', category: 'EZDIY', quantity: 14, amount: 588000, settlementAmount: 529200, unitPrice: 42000, settlementUnitPrice: 37800 },
      { id: 's8', fileName: '20260102 오후 오픈마켓.xlsx', orderDate: '2026-01-02', year: 2026, month: '2026-01', weekStr: '2026년 01월 1주차', batch: '오후', market: '쿠팡', buyerName: 'Customer 08', productName: '[리퍼] Standard PSU 600W 80PLUS', category: '리퍼비시', quantity: 6, amount: 240000, settlementAmount: 216000, unitPrice: 40000, settlementUnitPrice: 36000 },
      { id: 's9', fileName: '20260102 오후 오픈마켓.xlsx', orderDate: '2026-01-02', year: 2026, month: '2026-01', weekStr: '2026년 01월 1주차', batch: '오후', market: '11번가', buyerName: 'Customer 09', productName: '신규 커스텀 수랭 조립 키트 ML-360', category: '주변기기기타', quantity: 3, amount: 450000, settlementAmount: 405000, unitPrice: 150000, settlementUnitPrice: 135000 },
      { id: 's10', fileName: '20260205 오전 오픈마켓.xlsx', orderDate: '2026-02-05', year: 2026, month: '2026-02', weekStr: '2026년 02월 1주차', batch: '오전', market: '네이버 스마트스토어', buyerName: 'Customer 10', productName: 'Sample PSU 700W 풀체인지 800W 80PLUS BRONZE', category: '파워서플라이', quantity: 22, amount: 1980000, settlementAmount: 1841400, unitPrice: 90000, settlementUnitPrice: 83700 },
      { id: 's11', fileName: '20260205 오전 오픈마켓.xlsx', orderDate: '2026-02-05', year: 2026, month: '2026-02', weekStr: '2026년 02월 1주차', batch: '오전', market: '쿠팡', buyerName: 'Customer 11', productName: 'FulfillFlow Airflow Mesh Mid-Tower Case (White)', category: 'PC CASE', quantity: 30, amount: 1500000, settlementAmount: 1350000, unitPrice: 50000, settlementUnitPrice: 45000 },
      { id: 's12', fileName: '20260205 오후 오픈마켓.xlsx', orderDate: '2026-02-05', year: 2026, month: '2026-02', weekStr: '2026년 02월 1주차', batch: '오후', market: '지마켓', buyerName: 'Customer 12', productName: 'Mechanical Keyboard PBT', category: '키보드', quantity: 15, amount: 1035000, settlementAmount: 931500, unitPrice: 69000, settlementUnitPrice: 62100 },
      { id: 's13', fileName: '20260205 오후 카카오선물하기.xlsx', orderDate: '2026-02-05', year: 2026, month: '2026-02', weekStr: '2026년 02월 1주차', batch: '오후', market: '카카오 쇼핑/선물하기', buyerName: 'Customer 13', productName: 'Mechanical Keyboard PBT (Pink)', category: '키보드', quantity: 18, amount: 1242000, settlementAmount: 1117800, unitPrice: 69000, settlementUnitPrice: 62100 },
      { id: 's14', fileName: '20260205 오후 카카오선물하기.xlsx', orderDate: '2026-02-05', year: 2026, month: '2026-02', weekStr: '2026년 02월 1주차', batch: '오후', market: '카카오 쇼핑/선물하기', buyerName: 'Customer 14', productName: 'FulfillFlow Liquid Cooler 240 ARGB', category: '쿨러', quantity: 10, amount: 790000, settlementAmount: 711000, unitPrice: 79000, settlementUnitPrice: 71100 },
      { id: 's15', fileName: '20260205 오전 SSG.xlsx', orderDate: '2026-02-05', year: 2026, month: '2026-02', weekStr: '2026년 02월 1주차', batch: '오전', market: 'SSG닷컴/신세계', buyerName: 'Customer 15', productName: 'Sample PSU 700W 풀체인지 700W 80PLUS BRONZE', category: '파워서플라이', quantity: 12, amount: 900000, settlementAmount: 837000, unitPrice: 75000, settlementUnitPrice: 69750 }
    ];
    const names = ['20260102 오전 오픈마켓.xlsx', '20260102 오후 오픈마켓.xlsx', '20260205 오전 오픈마켓.xlsx', '20260205 오후 카카오선물하기.xlsx', '20260205 오전 SSG.xlsx'];
    setLoadedRecords(sample);
    setFileNames(names);
    saveOpenMarketData(names, sample);
  };

  // 규칙 변경 시 레코드 카테고리 재계산
  useEffect(() => {
    if (loadedRecords.length > 0) {
      setLoadedRecords(prev => {
        const updated = prev.map(r => ({
          ...r,
          category: categorizeProduct(r.productName, categoryRules, productMappings)
        }));
        saveOpenMarketData(fileNames, updated);
        return updated;
      });
    }
  }, [categoryRules, productMappings]);

  // 키워드 규칙 추가
  const handleAddKeywordRule = (catName, keyword) => {
    if (!keyword.trim()) return;
    const kw = keyword.trim();
    const updated = { ...categoryRules };
    if (!updated[catName]) updated[catName] = [];
    if (!updated[catName].includes(kw)) {
      updated[catName] = [...updated[catName], kw];
    }
    setCategoryRules(updated);
    saveCustomCategoryRules(updated);
    setNewKeywordInput('');
  };

  // 키워드 규칙 삭제
  const handleRemoveKeywordRule = (catName, keyword) => {
    const updated = { ...categoryRules };
    if (updated[catName]) {
      updated[catName] = updated[catName].filter(k => k !== keyword);
      if (updated[catName].length === 0) delete updated[catName];
    }
    setCategoryRules(updated);
    saveCustomCategoryRules(updated);
  };

  // ── OneDrive 대상 폴더명 변경 저장 핸들러 ──
  const handleSaveFolderName = () => {
    if (!folderNameInput.trim()) {
      alert('대상 폴더명을 입력해주세요.');
      return;
    }
    const updated = saveOneDriveConfig({ targetFolderName: folderNameInput.trim() });
    setOneDriveConfig(updated);
    setIsEditingFolderName(false);
  };

  // ── OneDrive 즉시 동기화 실행 핸들러 ──
  const handleTriggerOneDriveSync = async () => {
    if (isOneDriveSyncing) return;
    setIsOneDriveSyncing(true);
    setSyncStatus({ status: 'starting', message: '원드라이브 연결 준비 중...' });

    try {
      const result = await syncOneDriveFolderData(folderNameInput.trim(), (prog) => {
        setSyncStatus(prog);
      });

      // 최신 데이터 상태 갱신
      const updatedData = getSavedOpenMarketData();
      if (updatedData) {
        setLoadedRecords(updatedData.records || []);
        setFileNames(updatedData.fileNames || []);
      }

      setSyncStatus({
        status: 'completed',
        message: `'${folderNameInput.trim()}' 폴더 동기화 완료! (${result.fileCount}개 파일, ${result.recordCount}건 반영)`
      });

      setTimeout(() => {
        setSyncStatus(null);
      }, 5000);
    } catch (err) {
      console.error('OneDrive sync error:', err);
      setSyncStatus({
        status: 'error',
        message: `동기화 실패: ${err.message}`
      });
      alert(`[OneDrive 동기화 오류]\n${err.message}`);
    } finally {
      setIsOneDriveSyncing(false);
    }
  };

  // ── OneDrive 폴더 재선택 핸들러 ──
  const handleConnectNewFolder = async () => {
    try {
      const { dirHandle, config } = await connectOneDriveFolder();
      setOneDriveConfig(config);
      setFolderNameInput(dirHandle.name);
      alert(`'${dirHandle.name}' 폴더가 성공적으로 연결되었습니다.\n이제 [지금 동기화]를 누르시면 해당 폴더의 자료를 즉시 임포트합니다.`);
    } catch (e) {
      if (e.name !== 'AbortError') {
        alert(`폴더 연결 실패: ${e.message}`);
      }
    }
  };

  // 엑셀 업로드 핸들러
  const handleFileUpload = async (event) => {
    const inputEl = event.target;
    const files = Array.from(inputEl.files || []);
    if (!files || files.length === 0) return;

    try {
      const eligibleFiles = files.filter(f => isEligibleOpenMarketFile(f.name));
      if (eligibleFiles.length === 0) {
        alert(`선택된 ${files.length}개 파일 중 처리 가능한 엑셀 파일(.xlsx, .xls)이 없습니다.`);
        return;
      }

      let allParsed = [];
      const names = [];

      for (const file of eligibleFiles) {
        names.push(file.name);
        const buffer = await file.arrayBuffer();
        const records = parseOpenMarketExcel(buffer, file.name);
        allParsed = [...allParsed, ...records];
      }

      if (allParsed.length === 0) {
        alert(`선택된 ${eligibleFiles.length}개 파일에서 읽을 수 있는 데이터 행을 찾지 못했습니다.\n엑셀 파일의 시트명이나 컬럼 헤더(상품명, 수량, 판매금액 등)를 확인해주세요.`);
        return;
      }

      const refreshed = allParsed.map(r => ({
        ...r,
        category: categorizeProduct(r.productName, categoryRules, productMappings)
      }));

      // 중복 방지 및 기존 동일 파일 덮어쓰기(수정사항 반영) 병합 수행
      const { mergedNames, mergedRecords } = mergeAndDeduplicateOpenMarketData(loadedRecords, fileNames, refreshed, names);

      setFileNames(mergedNames);
      setLoadedRecords(mergedRecords);
      saveOpenMarketData(mergedNames, mergedRecords);

      alert(`[업로드 완료] 총 ${eligibleFiles.length}개 파일 (${allParsed.length.toLocaleString()}건)이 정상적으로 반영되었습니다!`);
    } catch (err) {
      console.error('파일 업로드 처리 오류:', err);
      alert(`[업로드 오류] 파일 처리 중 문제가 발생했습니다:\n${err.message}`);
    } finally {
      inputEl.value = '';
    }
  };

  // 이용 가능한 옵션 목록
  const availableYears = useMemo(() => {
    const years = Array.from(new Set(loadedRecords.map(r => String(r.year || '2026')))).sort().reverse();
    return years.length > 0 ? years : ['2026'];
  }, [loadedRecords]);

  const availableMonths = useMemo(() => {
    const months = Array.from(new Set(loadedRecords.map(r => r.month || '2026-01'))).sort().reverse();
    return months.length > 0 ? months : ['2026-01'];
  }, [loadedRecords]);

  const availableWeeks = useMemo(() => {
    const weeks = Array.from(new Set(loadedRecords.map(r => r.weekStr || '2026년 01월 1주차'))).sort().reverse();
    return weeks.length > 0 ? weeks : ['2026년 01월 1주차'];
  }, [loadedRecords]);

  const availableMarkets = useMemo(() => {
    return Array.from(new Set(loadedRecords.map(r => r.market))).filter(Boolean);
  }, [loadedRecords]);

  // 주차 이전/다음 버튼
  const handlePrevWeek = () => {
    if (selectedWeek === 'ALL') {
      if (availableWeeks.length > 0) setSelectedWeek(availableWeeks[0]);
    } else {
      const idx = availableWeeks.indexOf(selectedWeek);
      if (idx !== -1 && idx < availableWeeks.length - 1) {
        setSelectedWeek(availableWeeks[idx + 1]);
      }
    }
  };

  const handleNextWeek = () => {
    if (selectedWeek === 'ALL') {
      if (availableWeeks.length > 0) setSelectedWeek(availableWeeks[availableWeeks.length - 1]);
    } else {
      const idx = availableWeeks.indexOf(selectedWeek);
      if (idx !== -1 && idx > 0) {
        setSelectedWeek(availableWeeks[idx - 1]);
      }
    }
  };

  // 기간 네비게이션 필터링
  const timeFilteredRecords = useMemo(() => {
    return loadedRecords.filter(r => {
      if (quickPeriodPreset === 'THIS_WEEK' && availableWeeks.length > 0) {
        if (r.weekStr !== availableWeeks[0]) return false;
      } else if (quickPeriodPreset === 'LAST_WEEK' && availableWeeks.length > 1) {
        if (r.weekStr !== availableWeeks[1]) return false;
      } else if (quickPeriodPreset === 'THIS_MONTH' && availableMonths.length > 0) {
        if (r.month !== availableMonths[0]) return false;
      } else if (quickPeriodPreset === 'LAST_MONTH' && availableMonths.length > 1) {
        if (r.month !== availableMonths[1]) return false;
      } else {
        if (timeGranularity === 'yearly') {
          if (selectedYear !== 'ALL' && String(r.year) !== selectedYear) return false;
        } else if (timeGranularity === 'monthly') {
          if (selectedMonth !== 'ALL' && r.month !== selectedMonth) return false;
        } else if (timeGranularity === 'weekly') {
          if (selectedWeek !== 'ALL' && r.weekStr !== selectedWeek) return false;
        }
      }
      return true;
    });
  }, [loadedRecords, timeGranularity, selectedYear, selectedMonth, selectedWeek, quickPeriodPreset, availableWeeks, availableMonths]);

  // 최종 다차원 세분화 필터 레코드 리스트
  const filteredRecords = useMemo(() => {
    return timeFilteredRecords.filter(r => {
      const matchCat = selectedCategoryFilter === 'ALL' || r.category === selectedCategoryFilter;
      const matchMkt = selectedMarketFilter === 'ALL' || r.market === selectedMarketFilter;

      let matchPrice = true;
      const unitPrice = r.unitPrice || r.amount || 0;
      if (priceTierFilter === 'HIGH') {
        matchPrice = unitPrice >= 100000;
      } else if (priceTierFilter === 'MID') {
        matchPrice = unitPrice >= 30000 && unitPrice < 100000;
      } else if (priceTierFilter === 'LOW') {
        matchPrice = unitPrice < 30000;
      }

      const matchBatch = batchFilter === 'ALL' || r.batch === batchFilter;

      const matchSearch = !searchTerm ||
        r.productName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.buyerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (r.fileName && r.fileName.toLowerCase().includes(searchTerm.toLowerCase()));

      return matchCat && matchMkt && matchPrice && matchBatch && matchSearch;
    });
  }, [timeFilteredRecords, selectedCategoryFilter, selectedMarketFilter, priceTierFilter, batchFilter, searchTerm]);

  // 미매칭 (미분류) 항목
  const unmappedRecords = useMemo(() => {
    return timeFilteredRecords.filter(r => r.category === '미분류' || !r.category);
  }, [timeFilteredRecords]);

  const unmappedGrouped = useMemo(() => {
    const map = {};
    unmappedRecords.forEach(r => {
      if (!map[r.productName]) {
        map[r.productName] = {
          productName: r.productName,
          count: 0,
          amount: 0,
          settlementAmount: 0,
          quantity: 0,
          sampleMarket: r.market
        };
      }
      map[r.productName].count += 1;
      map[r.productName].amount += (r.amount || 0);
      map[r.productName].settlementAmount += (r.settlementAmount || r.amount || 0);
      map[r.productName].quantity += (r.quantity || 1);
    });
    return Object.values(map);
  }, [unmappedRecords]);

  // 중복 없는 전체 제품 목록 마스터 산출
  const uniqueProductsMasterList = useMemo(() => {
    const map = {};
    loadedRecords.forEach(r => {
      const pName = r.productName.trim();
      const currentCat = categorizeProduct(pName, categoryRules, productMappings);
      if (!map[pName]) {
        map[pName] = {
          productName: pName,
          category: currentCat,
          count: 0,
          totalAmount: 0,
          totalQuantity: 0,
          isManuallyMapped: !!productMappings[pName]
        };
      }
      map[pName].count += 1;
      map[pName].totalAmount += (r.amount || 0);
      map[pName].totalQuantity += (r.quantity || 1);
    });

    return Object.values(map).filter(p => {
      const matchCat = masterCategoryFilter === 'ALL' || p.category === masterCategoryFilter;
      const matchSearch = !masterSearchTerm || p.productName.toLowerCase().includes(masterSearchTerm.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [loadedRecords, productMappings, categoryRules, masterCategoryFilter, masterSearchTerm]);

  // 집계 통계 계산
  const aggregated = useMemo(() => {
    return aggregateMarketData(filteredRecords);
  }, [filteredRecords]);

  // ── 월별 비교 전용 데이터 마스터 집계 (월별 오름차순) ──
  const monthlyDataMaster = useMemo(() => {
    const map = {};
    availableChronMonths.forEach(m => {
      map[m] = {
        month: m,
        totalRevenue: 0,
        totalSettlement: 0,
        totalQuantity: 0,
        totalOrders: 0,
        byMarket: {},
        byCategory: {}
      };
    });

    loadedRecords.forEach(r => {
      const m = r.month || '2026-01';
      if (!map[m]) {
        map[m] = {
          month: m,
          totalRevenue: 0,
          totalSettlement: 0,
          totalQuantity: 0,
          totalOrders: 0,
          byMarket: {},
          byCategory: {}
        };
      }

      const rev = r.amount || 0;
      const set = r.settlementAmount || rev;
      const qty = r.quantity || 1;

      map[m].totalRevenue += rev;
      map[m].totalSettlement += set;
      map[m].totalQuantity += qty;
      map[m].totalOrders += 1;

      // 마켓
      if (!map[m].byMarket[r.market]) map[m].byMarket[r.market] = { amount: 0, settlement: 0, qty: 0 };
      map[m].byMarket[r.market].amount += rev;
      map[m].byMarket[r.market].settlement += set;
      map[m].byMarket[r.market].qty += qty;

      // 카테고리
      if (!map[m].byCategory[r.category]) map[m].byCategory[r.category] = { amount: 0, settlement: 0, qty: 0 };
      map[m].byCategory[r.category].amount += rev;
      map[m].byCategory[r.category].settlement += set;
      map[m].byCategory[r.category].qty += qty;
    });

    return map;
  }, [loadedRecords, availableChronMonths]);

  // 선택된 기간 한글 명칭 라벨 생성
  const activePeriodLabel = useMemo(() => {
    if (quickPeriodPreset === 'THIS_WEEK') return '최신 주차';
    if (quickPeriodPreset === 'LAST_WEEK') return '직전 주차';
    if (quickPeriodPreset === 'THIS_MONTH') return '당월 실적';
    if (quickPeriodPreset === 'LAST_MONTH') return '전월 실적';

    if (timeGranularity === 'monthly' && selectedMonth !== 'ALL') {
      const [y, m] = selectedMonth.split('-');
      return `${y}년 ${m}월`;
    }
    if (timeGranularity === 'yearly' && selectedYear !== 'ALL') {
      return `${selectedYear}년 연간`;
    }
    if (timeGranularity === 'weekly' && selectedWeek !== 'ALL') {
      return selectedWeek;
    }
    return '전체 기간 통합';
  }, [quickPeriodPreset, timeGranularity, selectedMonth, selectedYear, selectedWeek]);

  // 상위 마켓 & 카테고리 metrics
  const topMetrics = useMemo(() => {
    let topMarket = { name: '-', amount: 0, settlement: 0 };
    let topCat = { name: '-', amount: 0, settlement: 0 };

    Object.entries(aggregated.byMarket).forEach(([m, val]) => {
      if (val.amount > topMarket.amount) {
        topMarket = { name: m, amount: val.amount, settlement: val.settlementAmount };
      }
    });

    Object.entries(aggregated.byCategory).forEach(([c, val]) => {
      if (val.amount > topCat.amount) {
        topCat = { name: c, amount: val.amount, settlement: val.settlementAmount };
      }
    });

    const feeAmount = Math.max(0, aggregated.totalRevenue - aggregated.totalSettlement);
    const feeRatio = aggregated.totalRevenue > 0
      ? ((feeAmount / aggregated.totalRevenue) * 100).toFixed(1)
      : '0.0';
    const settlementRatio = aggregated.totalRevenue > 0
      ? ((aggregated.totalSettlement / aggregated.totalRevenue) * 100).toFixed(1)
      : '0.0';

    return { topMarket, topCat, feeAmount, feeRatio, settlementRatio };
  }, [aggregated]);

  // 매트릭스용 활성 카테고리
  const activeCategoriesForMatrix = useMemo(() => {
    if (!hideEmptyMatrixRows) return dynamicCategories;
    return dynamicCategories.filter(cat => {
      const data = aggregated.byCategory[cat.id];
      return data && data.amount > 0;
    });
  }, [hideEmptyMatrixRows, aggregated.byCategory, dynamicCategories]);

  // 필터 리셋
  const handleResetFilters = () => {
    setSelectedYear('ALL');
    setSelectedMonth('ALL');
    setSelectedWeek('ALL');
    setQuickPeriodPreset('ALL');
    setSelectedCategoryFilter('ALL');
    setSelectedMarketFilter('ALL');
    setPriceTierFilter('ALL');
    setBatchFilter('ALL');
    setSearchTerm('');
  };

  // Active Filter Count
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedCategoryFilter !== 'ALL') count++;
    if (selectedMarketFilter !== 'ALL') count++;
    if (priceTierFilter !== 'ALL') count++;
    if (batchFilter !== 'ALL') count++;
    if (quickPeriodPreset !== 'ALL') count++;
    if (selectedMonth !== 'ALL') count++;
    if (selectedYear !== 'ALL') count++;
    if (selectedWeek !== 'ALL') count++;
    if (searchTerm) count++;
    return count;
  }, [selectedCategoryFilter, selectedMarketFilter, priceTierFilter, batchFilter, quickPeriodPreset, selectedMonth, selectedYear, selectedWeek, searchTerm]);

  // Excel 내보내기
  const handleExportExcel = () => {
    if (filteredRecords.length === 0) {
      alert('내보낼 데이터가 없습니다.');
      return;
    }

    const exportData = filteredRecords.map(r => ({
      '파일명': r.fileName,
      '주문일자': r.orderDate,
      '연도': r.year,
      '월': r.month,
      '주차': r.weekStr,
      '발주차수': r.batch || '-',
      '마켓구분': r.market,
      '구매자명': r.buyerName,
      '제품명': r.productName,
      '세부카테고리': r.category,
      '수량': r.quantity,
      '결제매출액': r.amount,
      '결제단가': r.unitPrice,
      '정산가': r.settlementAmount || r.amount,
      '정산단가': r.settlementUnitPrice || r.unitPrice
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '오픈마켓_매출보고서');
    XLSX.writeFile(wb, `오픈마켓_매출보고서_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const formatKrw = (val) => new Intl.NumberFormat('ko-KR', { style: 'currency', currency: 'KRW' }).format(val || 0);

  // 저장된 전체 데이터 1클릭 일괄 재분류 핸들러
  const handleReclassifyAllData = () => {
    if (loadedRecords.length === 0) return;
    const reclassified = loadedRecords.map(r => {
      let market = r.market;
      if (r.fileName) {
        const mFromFile = detectMarketFromText(r.fileName);
        if (mFromFile) market = mFromFile;
      }
      return {
        ...r,
        market,
        category: categorizeProduct(r.productName, categoryRules, productMappings)
      };
    });
    setLoadedRecords(reclassified);
    saveOpenMarketData(fileNames, reclassified);
    alert(`기존 저장 데이터 (${reclassified.length}건)를 최신 파싱 규칙으로 즉시 재분류하여 카카오 쇼핑/선물하기 등 마켓 분리를 완료했습니다!`);
  };

  return (
    <div className="space-y-4 pb-12 max-w-[1600px] mx-auto font-sans px-2 sm:px-4">
      
      {/* ── 1. 컴팩트 헤더 바 ── */}
      <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl shadow-md border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-600/30 text-indigo-400 border border-indigo-500/30">
            <ShoppingBag size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                {activePeriodLabel} EXECUTIVE REPORT
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                {fileNames.length > 0 ? `${fileNames.length}개 엑셀 클라우드 연동됨` : '데이터 미로드'}
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-white mt-0.5">
              오픈마켓 매출 및 정산 분석 보고서
            </h1>
          </div>
        </div>

        {/* 액션 버튼 그룹 */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveTab('monthly_compare')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-all active:scale-95 shadow-sm"
          >
            <Calendar size={14} />
            <span>월별 추이 비교</span>
          </button>

          <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs cursor-pointer shadow-sm transition-all active:scale-95">
            <Upload size={14} />
            <span>엑셀 업로드</span>
            <input type="file" multiple accept=".xlsx, .xls" onClick={(e) => { e.target.value = null; }} onChange={handleFileUpload} className="hidden" />
          </label>

          <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs cursor-pointer shadow-sm transition-all active:scale-95">
            <Folder size={14} className="text-indigo-400" />
            <span>폴더 업로드</span>
            <input type="file" webkitdirectory="" directory="" multiple onClick={(e) => { e.target.value = null; }} onChange={handleFileUpload} className="hidden" />
          </label>

          {loadedRecords.length === 0 && (
            <button
              onClick={handleLoadSampleData}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs shadow-sm transition-all active:scale-95 animate-pulse"
            >
              <Zap size={14} />
              <span>데모 데이터 로드</span>
            </button>
          )}

          {loadedRecords.length > 0 && (
            <button
              onClick={handleExportExcel}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm transition-all active:scale-95"
            >
              <Download size={14} />
              <span>엑셀 추출</span>
            </button>
          )}
        </div>
      </div>

      {/* ── 1.5. OneDrive 특정 폴더 새벽 4시 자동 동기화 제어 패널 (Toss TDS Clean Panel) ── */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-[#e5e8eb] dark:border-slate-800 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          
          {/* 좌측: 폴더 설정 & 자동 스케줄 상태 */}
          <div className="flex flex-wrap items-center gap-3 md:gap-4">
            <div className="w-10 h-10 rounded-xl bg-[#e8f3ff] text-[#3182f6] flex items-center justify-center shrink-0">
              <Cloud size={20} />
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-[#8b95a1]">OneDrive 대상 폴더:</span>
                
                {isEditingFolderName ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={folderNameInput}
                      onChange={(e) => setFolderNameInput(e.target.value)}
                      placeholder="폴더명 (예: 2026년)"
                      className="px-2.5 py-1 text-xs font-bold bg-[#f2f4f6] dark:bg-slate-800 border border-[#3182f6] rounded-lg outline-none w-36 text-[#191f28] dark:text-white"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveFolderName();
                        if (e.key === 'Escape') {
                          setFolderNameInput(oneDriveConfig.targetFolderName || '2026년');
                          setIsEditingFolderName(false);
                        }
                      }}
                    />
                    <button
                      onClick={handleSaveFolderName}
                      className="px-2.5 py-1 bg-[#3182f6] hover:bg-[#2272eb] text-white text-xs font-bold rounded-lg transition-all"
                    >
                      저장
                    </button>
                    <button
                      onClick={() => {
                        setFolderNameInput(oneDriveConfig.targetFolderName || '2026년');
                        setIsEditingFolderName(false);
                      }}
                      className="px-2 py-1 bg-[#f2f4f6] text-[#4e5968] text-xs font-bold rounded-lg hover:bg-gray-200"
                    >
                      취소
                    </button>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f2f4f6] dark:bg-slate-800 border border-[#e5e8eb] dark:border-slate-700">
                    <span className="text-xs font-extrabold text-[#191f28] dark:text-white">
                      📁 {oneDriveConfig.targetFolderName || '2026년'}
                    </span>
                    <button
                      onClick={() => setIsEditingFolderName(true)}
                      className="text-[#8b95a1] hover:text-[#3182f6] transition-colors p-0.5"
                      title="동기화 대상 폴더명 변경"
                    >
                      <Edit3 size={13} />
                    </button>
                  </div>
                )}

                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  매일 새벽 04:00 자동 동기화 ON
                </span>
              </div>

              <div className="flex items-center gap-3 text-xs text-[#8b95a1]">
                <span className="flex items-center gap-1">
                  <Clock size={12} />
                  마지막 동기화: {oneDriveConfig.lastSyncTime 
                    ? `${new Date(oneDriveConfig.lastSyncTime).toLocaleDateString()} ${new Date(oneDriveConfig.lastSyncTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                    : '동기화 이력 없음'}
                </span>
                {oneDriveConfig.lastSyncFileCount > 0 && (
                  <span>
                    ({oneDriveConfig.lastSyncFileCount}개 파일 동기화됨)
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 우측: 즉시 동기화 및 폴더 재선택 버튼 */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleConnectNewFolder}
              className="px-3 py-2.5 rounded-xl border border-[#e5e8eb] dark:border-slate-700 bg-[#f2f4f6] dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 text-[#4e5968] dark:text-gray-200 font-bold text-xs transition-all flex items-center gap-1.5"
              title="원드라이브 내 다른 폴더로 변경"
            >
              <Folder size={14} className="text-[#3182f6]" />
              <span>폴더 변경</span>
            </button>

            <button
              onClick={handleTriggerOneDriveSync}
              disabled={isOneDriveSyncing}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs text-white shadow-sm transition-all active:scale-95 ${
                isOneDriveSyncing 
                  ? 'bg-gray-400 cursor-not-allowed' 
                  : 'bg-[#3182f6] hover:bg-[#2272eb]'
              }`}
            >
              <Cloud size={16} className={isOneDriveSyncing ? 'animate-spin' : ''} />
              <span>{isOneDriveSyncing ? '동기화 진행 중...' : `OneDrive '${oneDriveConfig.targetFolderName || '2026년'}' 지금 동기화`}</span>
            </button>
          </div>

        </div>

        {/* 실시간 동기화 진행 상태 바 */}
        {syncStatus && (
          <div className="mt-3 pt-3 border-t border-[#e5e8eb] dark:border-slate-800">
            <div className="flex items-center justify-between text-xs font-semibold mb-1">
              <span className={`flex items-center gap-1.5 ${syncStatus.status === 'error' ? 'text-[#e42939]' : 'text-[#3182f6]'}`}>
                {syncStatus.status === 'downloading' || syncStatus.status === 'parsing' ? (
                  <RefreshCw size={13} className="animate-spin" />
                ) : (
                  <CheckCircle2 size={13} />
                )}
                {syncStatus.message}
              </span>
              {syncStatus.total && syncStatus.current ? (
                <span className="text-[#8b95a1] font-mono">
                  {syncStatus.current} / {syncStatus.total} ({Math.round((syncStatus.current / syncStatus.total) * 100)}%)
                </span>
              ) : null}
            </div>

            {syncStatus.total && syncStatus.current ? (
              <div className="w-full bg-[#f2f4f6] dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-[#3182f6] h-full transition-all duration-300"
                  style={{ width: `${Math.round((syncStatus.current / syncStatus.total) * 100)}%` }}
                />
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* ── 2. 슬림형 2-Tier 스마트 필터 바 ── */}
      <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5">
        
        {/* [1차 기본 슬림 필터 바] */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          
          {/* 좌측: 기간(주/월/연) + 마켓 + 카테고리 + 검색 (1열 컴팩트 배치) */}
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[320px]">
            
            {/* 주기 토글 (주/월/연) */}
            <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-bold shrink-0">
              <button
                onClick={() => { setTimeGranularity('weekly'); setQuickPeriodPreset('ALL'); setSelectedMonth('ALL'); setSelectedYear('ALL'); }}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  timeGranularity === 'weekly' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                주차별
              </button>
              <button
                onClick={() => { setTimeGranularity('monthly'); setQuickPeriodPreset('ALL'); setSelectedWeek('ALL'); setSelectedYear('ALL'); }}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  timeGranularity === 'monthly' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                월별
              </button>
              <button
                onClick={() => { setTimeGranularity('yearly'); setQuickPeriodPreset('ALL'); setSelectedWeek('ALL'); setSelectedMonth('ALL'); }}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  timeGranularity === 'yearly' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                연별
              </button>
            </div>

            {/* 주기별 상세 선택 (콤팩트 셀렉터) */}
            {timeGranularity === 'weekly' && (
              <div className="flex items-center gap-1 shrink-0">
                <select
                  value={quickPeriodPreset !== 'ALL' ? quickPeriodPreset : selectedWeek}
                  onChange={e => {
                    const v = e.target.value;
                    if (v === 'THIS_WEEK' || v === 'LAST_WEEK') {
                      setQuickPeriodPreset(v);
                      setSelectedWeek('ALL');
                    } else {
                      setQuickPeriodPreset('ALL');
                      setSelectedWeek(v);
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border-0 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none"
                >
                  <option value="ALL">전체 주차 누적 ({availableWeeks.length}개)</option>
                  <option value="THIS_WEEK">⭐ 최신 주차</option>
                  <option value="LAST_WEEK">직전 주차</option>
                  {availableWeeks.map(w => (
                    <option key={w} value={w}>{w}</option>
                  ))}
                </select>
              </div>
            )}

            {timeGranularity === 'monthly' && (
              <select
                value={selectedMonth}
                onChange={e => { setSelectedMonth(e.target.value); setQuickPeriodPreset('ALL'); }}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border-0 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none shrink-0"
              >
                <option value="ALL">전체 월 누적 ({availableMonths.length}개)</option>
                {availableMonths.map(m => (
                  <option key={m} value={m}>{m}월</option>
                ))}
              </select>
            )}

            {timeGranularity === 'yearly' && (
              <select
                value={selectedYear}
                onChange={e => { setSelectedYear(e.target.value); setQuickPeriodPreset('ALL'); }}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border-0 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none shrink-0"
              >
                <option value="ALL">전체 연도 ({availableYears.length}개)</option>
                {availableYears.map(y => (
                  <option key={y} value={y}>{y}년</option>
                ))}
              </select>
            )}

            <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 hidden sm:block" />

            {/* 마켓 채널 셀렉트 */}
            <select
              value={selectedMarketFilter}
              onChange={e => setSelectedMarketFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border-0 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none max-w-[140px] shrink-0"
            >
              <option value="ALL">전체 마켓 ({availableMarkets.length})</option>
              {availableMarkets.map(m => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>

            {/* 카테고리 셀렉트 */}
            <select
              value={selectedCategoryFilter}
              onChange={e => setSelectedCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border-0 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none max-w-[140px] shrink-0"
            >
              <option value="ALL">전체 카테고리 ({dynamicCategories.length})</option>
              {dynamicCategories.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>

            {/* 통합 검색창 */}
            <div className="relative flex-1 min-w-[130px] max-w-[200px]">
              <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="제품명/구매자..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-7 pr-6 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border-0 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none"
              />
              {searchTerm && (
                <button onClick={() => setSearchTerm('')} className="absolute right-2 top-2 text-slate-400 hover:text-slate-600">
                  <X size={12} />
                </button>
              )}
            </div>

          </div>

          {/* 우측: 결제매출/정산가 토글 & 상세필터 버튼 & 초기화 */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-bold">
              <button
                onClick={() => setAmountMetricMode('revenue')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  amountMetricMode === 'revenue' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                결제매출
              </button>
              <button
                onClick={() => setAmountMetricMode('settlement')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  amountMetricMode === 'settlement' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                정산가
              </button>
            </div>

            <button
              onClick={() => setIsFilterPanelExpanded(prev => !prev)}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                isFilterPanelExpanded || priceTierFilter !== 'ALL' || batchFilter !== 'ALL'
                  ? 'bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
              }`}
              title="단가구간, 발주차수 등 상세 필터"
            >
              <SlidersHorizontal size={13} />
              <span>상세</span>
              {(priceTierFilter !== 'ALL' || batchFilter !== 'ALL') && (
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" />
              )}
            </button>

            {activeFilterCount > 0 && (
              <button
                onClick={handleResetFilters}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-100 transition-all"
                title="모든 필터를 기본 상태로 리셋"
              >
                <RefreshCw size={12} />
                <span>초기화</span>
              </button>
            )}
          </div>
        </div>

        {/* [2차 상세 필터 (펼치기 시 노출)] */}
        {isFilterPanelExpanded && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-400 text-[11px]">제품 단가 구간:</span>
              <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg font-bold">
                {[
                  { id: 'ALL', label: '전체' },
                  { id: 'HIGH', label: '고가(10만+)' },
                  { id: 'MID', label: '중가(3~10만)' },
                  { id: 'LOW', label: '저가(~3만)' }
                ].map(tier => (
                  <button
                    key={tier.id}
                    onClick={() => setPriceTierFilter(tier.id)}
                    className={`px-2 py-0.5 rounded-md transition-all text-[11px] ${
                      priceTierFilter === tier.id ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    {tier.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-400 text-[11px]">발주 차수:</span>
              <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg font-bold">
                {[
                  { id: 'ALL', label: '전체' },
                  { id: '오전', label: '오전건' },
                  { id: '오후', label: '오후건' }
                ].map(b => (
                  <button
                    key={b.id}
                    onClick={() => setBatchFilter(b.id)}
                    className={`px-2 py-0.5 rounded-md transition-all text-[11px] ${
                      batchFilter === b.id ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* [활성 필터 태그 뱃지 바 (조건 적용 시에만 노출)] */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
            <span className="text-slate-400 font-bold text-[10px]">적용 조건:</span>
            
            {selectedMarketFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-200 dark:border-indigo-800">
                마켓: {selectedMarketFilter}
                <button onClick={() => setSelectedMarketFilter('ALL')} className="hover:text-rose-500"><X size={10} /></button>
              </span>
            )}

            {selectedCategoryFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-200 dark:border-indigo-800">
                카테고리: {selectedCategoryFilter}
                <button onClick={() => setSelectedCategoryFilter('ALL')} className="hover:text-rose-500"><X size={10} /></button>
              </span>
            )}

            {priceTierFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold">
                단가: {priceTierFilter === 'HIGH' ? '고가' : priceTierFilter === 'MID' ? '중가' : '저가'}
                <button onClick={() => setPriceTierFilter('ALL')} className="hover:text-rose-500"><X size={10} /></button>
              </span>
            )}

            {batchFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold">
                차수: {batchFilter}
                <button onClick={() => setBatchFilter('ALL')} className="hover:text-rose-500"><X size={10} /></button>
              </span>
            )}

            {searchTerm && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-bold border border-amber-200 dark:border-amber-800">
                검색: "{searchTerm}"
                <button onClick={() => setSearchTerm('')} className="hover:text-rose-500"><X size={10} /></button>
              </span>
            )}
          </div>
        )}

      </div>

      {/* ── 3. KPI 요약 5종 바 ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <span className="text-[10px] font-bold text-slate-400">[{activePeriodLabel}] 결제 매출액</span>
          <div className="text-lg font-black text-slate-900 dark:text-white tracking-tight mt-0.5">
            {formatKrw(aggregated.totalRevenue)}
          </div>
          <div className="text-[10px] text-slate-500 font-semibold mt-1">
            주문 {aggregated.totalOrders}건 ({aggregated.totalQuantity.toLocaleString()}개)
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/20 dark:bg-emerald-950/10 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">[{activePeriodLabel}] 정산가(실입금)</span>
            <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50">
              수수료율 {topMetrics.feeRatio}%
            </span>
          </div>
          <div className="text-lg font-black text-emerald-600 dark:text-emerald-400 tracking-tight mt-0.5">
            {formatKrw(aggregated.totalSettlement)}
          </div>
          <div className="text-[10px] text-slate-500 font-semibold mt-1">
            공제 수수료 <span className="font-bold text-rose-500">{formatKrw(topMetrics.feeAmount)}</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <span className="text-[10px] font-bold text-slate-400">[{activePeriodLabel}] 1위 마켓</span>
          <div className="text-sm font-black text-slate-900 dark:text-white truncate mt-0.5">
            {topMetrics.topMarket.name}
          </div>
          <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold mt-1">
            {formatKrw(amountMetricMode === 'revenue' ? topMetrics.topMarket.amount : topMetrics.topMarket.settlement)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <span className="text-[10px] font-bold text-slate-400">[{activePeriodLabel}] 1위 카테고리</span>
          <div className="text-sm font-black text-slate-900 dark:text-white truncate mt-0.5">
            {topMetrics.topCat.name}
          </div>
          <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold mt-1">
            {formatKrw(amountMetricMode === 'revenue' ? topMetrics.topCat.amount : topMetrics.topCat.settlement)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/20 dark:bg-amber-950/10 shadow-sm flex flex-col justify-between">
          <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">미분류 / 미매칭</span>
          <div className="text-lg font-black text-amber-600 dark:text-amber-400 mt-0.5">
            {unmappedGrouped.length} <span className="text-xs font-bold text-slate-400">종</span>
          </div>
          <div className="text-[10px] text-slate-500 font-semibold mt-1">
            {unmappedRecords.length}건 ({formatKrw(unmappedGrouped.reduce((a, b) => a + b.amount, 0))})
          </div>
        </div>
      </div>

      {/* ── 4. 메인 탭 네비게이션 바 ── */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex flex-wrap items-center gap-1">
          
          <button
            onClick={() => setActiveTab('report')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
              activeTab === 'report' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Eye size={14} />
            <span>📄 {activePeriodLabel} 정식 보고서</span>
          </button>

          <button
            onClick={() => setActiveTab('monthly_compare')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
              activeTab === 'monthly_compare' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Calendar size={14} />
            <span>📅 월별 추이 및 비교 분석</span>
          </button>

          <button
            onClick={() => setActiveTab('matrix')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
              activeTab === 'matrix' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <BarChart3 size={14} />
            <span>📊 마켓 x 카테고리 교차 표</span>
          </button>

          <button
            onClick={() => setActiveTab('markets')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
              activeTab === 'markets' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Store size={14} />
            <span>🏪 마켓 채널별 분석</span>
          </button>

          <button
            onClick={() => setActiveTab('categories')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
              activeTab === 'categories' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Layers size={14} />
            <span>🏷️ 카테고리 분석 & 관리 센터</span>
          </button>

          <button
            onClick={() => setActiveTab('table')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
              activeTab === 'table' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Filter size={14} />
            <span>📑 세부 내역 장부</span>
          </button>

          {unmappedGrouped.length > 0 && (
            <button
              onClick={() => setActiveTab('unmapped')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                activeTab === 'unmapped' ? 'bg-amber-500 text-white shadow-sm' : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
              }`}
            >
              <AlertTriangle size={14} />
              <span>미매칭 ({unmappedGrouped.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* ── 뷰 1: 📄 [TDS 리디자인] 최고급 경영 성과 총괄 브리핑 보고서 ── */}
      {activeTab === 'report' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#e5e8eb] dark:border-slate-800 shadow-sm overflow-hidden animate-in fade-in duration-300">
          
          {/* 1. 보고서 커버 헤더 바 */}
          <div className="p-6 md:p-8 bg-slate-900 text-white border-b border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded bg-[#3182f6]/20 text-[#3182f6] border border-[#3182f6]/30">
                  EXECUTIVE BRIEFING REPORT
                </span>
                <span className="text-[10px] text-slate-400 font-mono">
                  {activePeriodLabel} 실적 결산
                </span>
              </div>
              <h2 className="text-xl md:text-2xl font-black tracking-tight text-white">
                오픈마켓 채널별 판매 실적 및 정산 총괄 보고서
              </h2>
              <p className="text-xs text-slate-400 font-medium">
                온라인 마켓플레이스 결제 매출액, 플랫폼 공제 수수료 및 카테고리별 성과 종합 분석
              </p>
            </div>

            <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-3 text-right shrink-0">
              <div className="text-[10px] font-bold text-slate-400">보고서 작성일: {new Date().toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })}</div>
              <div className="text-[11px] font-black text-slate-200 mt-0.5">영업마케팅본부 E-Commerce팀</div>
              <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-emerald-400 font-bold">
                <CheckCircle2 size={12} />
                <span>데이터 정합성 검증 완료</span>
              </div>
            </div>
          </div>

          <div className="p-6 md:p-8 space-y-6">
            {/* 2. 4대 핵심 경영 지표 카드 (TDS KPI Metrics) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* 총 발주 건수 */}
              <div className="p-4 rounded-2xl bg-[#f9fafb] dark:bg-slate-800/50 border border-[#e5e8eb] dark:border-slate-800">
                <span className="text-xs font-bold text-[#8b95a1]">총 수집 발주 건수</span>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-[#191f28] dark:text-white">
                    {aggregated.totalOrders.toLocaleString()}
                  </span>
                  <span className="text-xs font-bold text-[#8b95a1]">건</span>
                </div>
                <div className="mt-1 text-[11px] text-[#3182f6] font-bold">
                  판매 수량: {aggregated.totalQuantity.toLocaleString()}개
                </div>
              </div>

              {/* 총 결제 매출액 */}
              <div className="p-4 rounded-2xl bg-[#f9fafb] dark:bg-slate-800/50 border border-[#e5e8eb] dark:border-slate-800">
                <span className="text-xs font-bold text-[#8b95a1]">고객 총 결제매출</span>
                <div className="mt-1">
                  <span className="text-2xl font-black text-[#3182f6]">
                    {formatKrw(aggregated.totalRevenue)}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-[#8b95a1]">
                  VAT 포함 결제 총액
                </div>
              </div>

              {/* 공제 수수료 & 수수료율 */}
              <div className="p-4 rounded-2xl bg-[#f9fafb] dark:bg-slate-800/50 border border-[#e5e8eb] dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#8b95a1]">오픈마켓 공제 수수료</span>
                  <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
                    평균 {topMetrics.feeRatio}%
                  </span>
                </div>
                <div className="mt-1">
                  <span className="text-2xl font-black text-rose-500">
                    {formatKrw(topMetrics.feeAmount)}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-rose-500 font-bold">
                  플랫폼 수수료 차감
                </div>
              </div>

              {/* 실제 입금 정산액 */}
              <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40">
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">실 입금 예상 정산액</span>
                <div className="mt-1">
                  <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                    {formatKrw(aggregated.totalSettlement)}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-emerald-600 font-bold">
                  수수료 공제 후 최종 수취액
                </div>
              </div>
            </div>

            {/* 3. 본문 2컬럼 레이아웃: 채널별 점유율 vs 카테고리 TOP 5 & 추이 차트 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* 좌측: 오픈마켓 채널별 매출 기여도 */}
              <div className="p-5 sm:p-6 rounded-2xl bg-[#f9fafb] dark:bg-slate-800/40 border border-[#e5e8eb] dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-[#191f28] dark:text-white flex items-center gap-2">
                    <Store size={17} className="text-[#3182f6]" />
                    <span>오픈마켓 채널별 매출 점유율</span>
                  </h3>
                  <span className="text-[11px] font-bold text-[#8b95a1]">
                    총 {Object.keys(aggregated.byMarket).length}개 판매처
                  </span>
                </div>

                <div className="space-y-3.5">
                  {Object.entries(aggregated.byMarket)
                    .sort((a, b) => (amountMetricMode === 'revenue' ? b[1].amount - a[1].amount : b[1].settlementAmount - a[1].settlementAmount))
                    .map(([mkt, data], idx) => {
                      const val = amountMetricMode === 'revenue' ? data.amount : data.settlementAmount;
                      const totalVal = amountMetricMode === 'revenue' ? aggregated.totalRevenue : aggregated.totalSettlement;
                      const pct = totalVal > 0 ? ((val / totalVal) * 100).toFixed(1) : 0;

                      return (
                        <div key={mkt} className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-[#e5e8eb] dark:border-slate-800 shadow-sm space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2">
                              <span className={`w-4 h-4 rounded-full flex items-center justify-center font-mono text-[9px] font-black ${
                                idx === 0 ? 'bg-amber-400 text-slate-950 font-extrabold' : 'bg-[#f2f4f6] dark:bg-slate-800 text-[#8b95a1]'
                              }`}>
                                {idx + 1}
                              </span>
                              <span className="font-extrabold text-[#191f28] dark:text-white">{mkt}</span>
                            </div>
                            <div className="flex items-center gap-2 font-mono">
                              <span className="font-black text-[#191f28] dark:text-white">{formatKrw(val)}</span>
                              <span className="font-bold text-[#3182f6] text-[11px] bg-blue-50 dark:bg-blue-950/40 px-1.5 py-0.5 rounded">
                                {pct}%
                              </span>
                            </div>
                          </div>
                          <div className="w-full bg-[#f2f4f6] dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                            <div 
                              className="h-full bg-gradient-to-r from-[#3182f6] to-[#2272eb] rounded-full transition-all duration-700" 
                              style={{ width: `${Math.min(100, pct)}%` }} 
                            />
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* 우측: 카테고리 TOP 5 & 기간 추이 미니 차트 */}
              <div className="space-y-6">
                
                {/* 3-1. 카테고리별 매출 TOP 5 (토스 랭킹 카드) */}
                <div className="p-5 sm:p-6 rounded-2xl bg-[#f9fafb] dark:bg-slate-800/40 border border-[#e5e8eb] dark:border-slate-800 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-[#191f28] dark:text-white flex items-center gap-2">
                      <Layers size={17} className="text-[#3182f6]" />
                      <span>핵심 카테고리 기여도 TOP 5</span>
                    </h3>
                    <span className="text-[11px] font-bold text-[#8b95a1]">상위 5대 품목군</span>
                  </div>

                  <div className="space-y-2">
                    {Object.entries(aggregated.byCategory)
                      .sort((a, b) => b[1].amount - a[1].amount)
                      .slice(0, 5)
                      .map(([catName, data], idx) => {
                        const val = amountMetricMode === 'revenue' ? data.amount : data.settlementAmount;
                        const totalVal = amountMetricMode === 'revenue' ? aggregated.totalRevenue : aggregated.totalSettlement;
                        const pct = totalVal > 0 ? ((val / totalVal) * 100).toFixed(1) : 0;

                        return (
                          <div key={catName} className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-[#e5e8eb] dark:border-slate-800 text-xs shadow-sm">
                            <div className="flex items-center gap-2.5">
                              <span className={`w-5 h-5 rounded-lg flex items-center justify-center font-mono text-[10px] font-black ${
                                idx === 0 ? 'bg-amber-400 text-slate-950 font-black shadow-sm' :
                                idx === 1 ? 'bg-slate-300 text-slate-800' :
                                idx === 2 ? 'bg-amber-700/30 text-amber-900 dark:text-amber-300' :
                                'bg-[#f2f4f6] dark:bg-slate-800 text-[#8b95a1]'
                              }`}>
                                {idx + 1}
                              </span>
                              <span className="font-black text-[#191f28] dark:text-white">{catName}</span>
                            </div>
                            <div className="flex items-center gap-3 font-mono">
                              <span className="text-[11px] text-[#8b95a1]">{data.quantity.toLocaleString()}개</span>
                              <span className="font-black text-[#191f28] dark:text-white">{formatKrw(val)}</span>
                              <span className="text-[11px] font-bold text-[#3182f6]">({pct}%)</span>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* 3-2. 기간 추이 비교 미니 차트 (짤림 방지: 최근 10개 구간만 슬라이딩 표시) */}
                <div className="p-5 sm:p-6 rounded-2xl bg-[#f9fafb] dark:bg-slate-800/40 border border-[#e5e8eb] dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-[#191f28] dark:text-white flex items-center gap-2">
                      <BarChart3 size={17} className="text-[#3182f6]" />
                      <span>기간별 매출 및 정산 추이 비교</span>
                    </h3>
                    <div className="flex items-center gap-3 text-[10px] font-bold">
                      <span className="flex items-center gap-1 text-[#3182f6]">
                        <span className="w-2 h-2 rounded-sm bg-[#3182f6]" /> 매출액
                      </span>
                      <span className="flex items-center gap-1 text-emerald-500">
                        <span className="w-2 h-2 rounded-sm bg-emerald-500" /> 정산액
                      </span>
                    </div>
                  </div>

                  {/* 짤림 방지: 시간 간격별 최근 10개 데이터만 슬림하게 렌더링 */}
                  {(() => {
                    const rawEntries = Object.entries(
                      timeGranularity === 'weekly' ? aggregated.byWeek :
                      timeGranularity === 'monthly' ? aggregated.byMonth : aggregated.byYear
                    );
                    // 라벨 겹침 방지를 위해 최대 10개 구간으로 스마트 슬라이스
                    const displayEntries = rawEntries.length > 10 ? rawEntries.slice(-10) : rawEntries;
                    const maxVal = Math.max(1, ...displayEntries.map(v => Math.max(v[1].amount, v[1].settlementAmount)));

                    return (
                      <div className="flex h-36 items-end gap-2.5 pt-4 pb-1 bg-white dark:bg-slate-900 rounded-xl p-3 border border-[#e5e8eb] dark:border-slate-800 overflow-x-auto no-scrollbar">
                        {displayEntries.map(([tKey, d]) => {
                          const hRev = Math.max(6, Math.min(100, (d.amount / maxVal) * 100));
                          const hSet = Math.max(6, Math.min(100, (d.settlementAmount / maxVal) * 100));
                          const shortLabel = tKey.replace(/^\d{4}년\s*/, '').replace('주차', '주');

                          return (
                            <div key={tKey} className="flex-1 flex flex-col justify-end items-center group relative min-w-[36px] h-full">
                              <div className="w-full flex items-end justify-center gap-1 h-full">
                                <div 
                                  style={{ height: `${hRev}%` }} 
                                  className="w-1/2 max-w-[12px] bg-[#3182f6] rounded-t-sm transition-all duration-300 group-hover:bg-[#2272eb]" 
                                  title={`매출: ${formatKrw(d.amount)}`}
                                />
                                <div 
                                  style={{ height: `${hSet}%` }} 
                                  className="w-1/2 max-w-[12px] bg-emerald-500 rounded-t-sm transition-all duration-300 group-hover:bg-emerald-400" 
                                  title={`정산: ${formatKrw(d.settlementAmount)}`}
                                />
                              </div>
                              <span className="mt-1.5 text-[10px] font-bold text-[#8b95a1] truncate max-w-[42px] text-center">
                                {shortLabel}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

              </div>
            </div>

            {/* 4. 하단 시스템 승인 & 권장 안내 바 */}
            <div className="p-4 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 flex flex-col sm:flex-row items-center justify-between text-xs text-blue-950 dark:text-blue-200">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-[#3182f6]" />
                <span className="font-black">공식 분석 요약:</span>
                <span>
                  {unmappedGrouped.length > 0 
                    ? `미매칭 품목 ${unmappedGrouped.length}건이 발견되어 보정이 필요합니다.`
                    : '모든 발주 데이터의 카테고리 매핑 및 정산 검증이 정상 완료되었습니다.'}
                </span>
              </div>
              <span className="font-mono text-[10px] text-blue-600 dark:text-blue-400 font-bold mt-1 sm:mt-0">
                fulfillflow E-COMMERCE INTELLIGENCE
              </span>
            </div>

          </div>
        </div>
      )}

      {/* ── 뷰 2: 📅 월별 추이 및 비교 분석 (신규 전용 뷰!) ── */}
      {activeTab === 'monthly_compare' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 md:p-6 space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Calendar size={18} className="text-indigo-600" />
                <span>월별 실적 추이 및 나란히 비교 분석 (총 {availableChronMonths.length}개 월 데이터)</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                월별 총 매출액, 정산가, 마켓별 및 카테고리별 실적 변동을 나란히 교차 비교합니다.
              </p>
            </div>

            {/* 1:1 월 선택 맞대결 피벗 */}
            <div className="flex flex-wrap items-center gap-2 bg-slate-50 dark:bg-slate-800 p-2 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-xs font-bold text-slate-500">1:1 맞대결 정밀 비교:</span>
              <select
                value={compareMonthA}
                onChange={e => setCompareMonthA(e.target.value)}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border text-xs font-bold text-indigo-600 focus:outline-none"
              >
                {availableChronMonths.map(m => (
                  <option key={m} value={m}>기준: {m}</option>
                ))}
              </select>
              <span className="text-xs font-bold text-slate-400">VS</span>
              <select
                value={compareMonthB}
                onChange={e => setCompareMonthB(e.target.value)}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                {availableChronMonths.map(m => (
                  <option key={m} value={m}>비교: {m}</option>
                ))}
              </select>
            </div>
          </div>

          {/* 1. 월별 전체 실적 요약 카드 그리드 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {availableChronMonths.map((mKey, idx) => {
              const currentData = monthlyDataMaster[mKey] || { totalRevenue: 0, totalSettlement: 0, totalOrders: 0 };
              const prevMonthKey = idx > 0 ? availableChronMonths[idx - 1] : null;
              const prevData = prevMonthKey ? monthlyDataMaster[prevMonthKey] : null;

              const revDiff = prevData ? currentData.totalRevenue - prevData.totalRevenue : 0;
              const revPct = prevData && prevData.totalRevenue > 0 ? ((revDiff / prevData.totalRevenue) * 100).toFixed(1) : 0;

              return (
                <div key={mKey} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-indigo-600 dark:text-indigo-400 font-mono">{mKey} 실적</span>
                    {prevData && (
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded ${
                        revDiff >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                      }`}>
                        {revDiff >= 0 ? `+${revPct}% ▲` : `${revPct}% ▼`}
                      </span>
                    )}
                  </div>

                  <div className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                    {formatKrw(amountMetricMode === 'revenue' ? currentData.totalRevenue : currentData.totalSettlement)}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium border-t border-slate-200 dark:border-slate-700/60 pt-2">
                    <span>주문 {currentData.totalOrders}건</span>
                    <span>정산 {formatKrw(currentData.totalSettlement)}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 2. 1:1 월 맞대결 심층 비교 섹션 */}
          {monthlyDataMaster[compareMonthA] && monthlyDataMaster[compareMonthB] && (
            <div className="p-4 rounded-2xl bg-indigo-50/40 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/50 space-y-3">
              <h4 className="text-xs font-black text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                <ArrowLeftRight size={14} className="text-indigo-600" />
                <span>1:1 선택 월 성과 맞대결 ({compareMonthA} vs {compareMonthB})</span>
              </h4>

              {(() => {
                const dataA = monthlyDataMaster[compareMonthA];
                const dataB = monthlyDataMaster[compareMonthB];
                const diffRev = dataA.totalRevenue - dataB.totalRevenue;
                const diffPct = dataB.totalRevenue > 0 ? ((diffRev / dataB.totalRevenue) * 100).toFixed(1) : 0;
                const diffSet = dataA.totalSettlement - dataB.totalSettlement;

                return (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-indigo-100 dark:border-indigo-900">
                      <div className="text-slate-400 font-bold">결제 매출액 격차</div>
                      <div className={`text-base font-black mt-1 ${diffRev >= 0 ? 'text-indigo-600' : 'text-red-500'}`}>
                        {diffRev >= 0 ? '+' : ''}{formatKrw(diffRev)} ({diffRev >= 0 ? '+' : ''}{diffPct}%)
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {compareMonthA}: {formatKrw(dataA.totalRevenue)} vs {compareMonthB}: {formatKrw(dataB.totalRevenue)}
                      </div>
                    </div>

                    <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-indigo-100 dark:border-indigo-900">
                      <div className="text-slate-400 font-bold">정산가(입금액) 격차</div>
                      <div className={`text-base font-black mt-1 ${diffSet >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                        {diffSet >= 0 ? '+' : ''}{formatKrw(diffSet)}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {compareMonthA}: {formatKrw(dataA.totalSettlement)} vs {compareMonthB}: {formatKrw(dataB.totalSettlement)}
                      </div>
                    </div>

                    <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-indigo-100 dark:border-indigo-900">
                      <div className="text-slate-400 font-bold">주문 수량 차이</div>
                      <div className="text-base font-black text-slate-900 dark:text-white mt-1">
                        {dataA.totalQuantity - dataB.totalQuantity > 0 ? '+' : ''}{dataA.totalQuantity - dataB.totalQuantity}개
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {compareMonthA}: {dataA.totalQuantity}개 vs {compareMonthB}: {dataB.totalQuantity}개
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* 3. 오픈마켓 채널별 월별 교차 비교 매트릭스 표 */}
          <div className="space-y-3">
            <h4 className="text-xs font-black text-slate-800 dark:text-white flex items-center gap-1.5">
              <Store size={15} className="text-indigo-600" />
              <span>오픈마켓 채널별 월별 실적 교차 비교 표</span>
            </h4>

            <div className="max-h-[450px] overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 font-bold sticky top-0 z-20">
                  <tr>
                    <th className="p-2.5 min-w-[140px] sticky left-0 bg-slate-100 dark:bg-slate-800 z-30 border-r border-slate-200 dark:border-slate-700">오픈마켓 채널</th>
                    {availableChronMonths.map(m => (
                      <th key={m} className="p-2.5 text-right font-mono min-w-[110px]">{m}</th>
                    ))}
                    <th className="p-2.5 text-right font-bold text-indigo-600 min-w-[120px]">전월 대비 증감(MoM)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                  {availableMarkets.map(mkt => {
                    const latestMonth = availableChronMonths[availableChronMonths.length - 1];
                    const prevMonth = availableChronMonths.length > 1 ? availableChronMonths[availableChronMonths.length - 2] : null;

                    const valLatest = monthlyDataMaster[latestMonth]?.byMarket[mkt]?.amount || 0;
                    const valPrev = prevMonth ? (monthlyDataMaster[prevMonth]?.byMarket[mkt]?.amount || 0) : 0;
                    const momDiff = valLatest - valPrev;
                    const momPct = valPrev > 0 ? ((momDiff / valPrev) * 100).toFixed(1) : 0;

                    return (
                      <tr key={mkt} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="p-2.5 font-bold text-slate-800 dark:text-slate-200 sticky left-0 bg-white dark:bg-slate-900 z-10 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                          {mkt}
                        </td>
                        {availableChronMonths.map(m => {
                          const mData = monthlyDataMaster[m]?.byMarket[mkt] || { amount: 0, settlement: 0, qty: 0 };
                          const val = amountMetricMode === 'revenue' ? mData.amount : mData.settlement;
                          return (
                            <td key={m} className="p-2.5 text-right font-mono">
                              {val > 0 ? (
                                <div>
                                  <div className="font-bold text-slate-900 dark:text-slate-100">{formatKrw(val)}</div>
                                  <div className="text-[9px] text-slate-400">{mData.qty}개</div>
                                </div>
                              ) : (
                                <span className="text-slate-300 dark:text-slate-700">-</span>
                              )}
                            </td>
                          );
                        })}
                        <td className="p-2.5 text-right font-mono font-bold">
                          {prevMonth ? (
                            <span className={momDiff >= 0 ? 'text-emerald-600' : 'text-red-500'}>
                              {momDiff >= 0 ? '+' : ''}{formatKrw(momDiff)} ({momDiff >= 0 ? '+' : ''}{momPct}%)
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {/* 오픈마켓 채널별 월별 전체 합계 행 */}
                  <tr className="bg-slate-100 dark:bg-slate-800 font-black sticky bottom-0 z-20 border-t-2 border-slate-300 dark:border-slate-600 shadow-sm">
                    <td className="p-2.5 sticky left-0 bg-slate-100 dark:bg-slate-800 z-30 text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-700 whitespace-nowrap">
                      월별 전체 합계 (Total)
                    </td>
                    {availableChronMonths.map(m => {
                      const mData = monthlyDataMaster[m] || { totalRevenue: 0, totalSettlement: 0, totalQuantity: 0 };
                      const val = amountMetricMode === 'revenue' ? mData.totalRevenue : mData.totalSettlement;
                      return (
                        <td key={m} className="p-2.5 text-right font-mono text-slate-900 dark:text-white">
                          <div className="font-bold text-indigo-700 dark:text-indigo-300">{formatKrw(val)}</div>
                          <div className="text-[9px] text-slate-500 font-normal">{mData.totalQuantity.toLocaleString()}개</div>
                        </td>
                      );
                    })}
                    <td className="p-2.5 text-right font-mono font-black text-indigo-700 dark:text-indigo-300 bg-indigo-50/60 dark:bg-indigo-950/40">
                      {(() => {
                        const latestMonth = availableChronMonths[availableChronMonths.length - 1];
                        const prevMonth = availableChronMonths.length > 1 ? availableChronMonths[availableChronMonths.length - 2] : null;
                        const valLatest = amountMetricMode === 'revenue' ? (monthlyDataMaster[latestMonth]?.totalRevenue || 0) : (monthlyDataMaster[latestMonth]?.totalSettlement || 0);
                        const valPrev = prevMonth ? (amountMetricMode === 'revenue' ? (monthlyDataMaster[prevMonth]?.totalRevenue || 0) : (monthlyDataMaster[prevMonth]?.totalSettlement || 0)) : 0;
                        const momDiff = valLatest - valPrev;
                        const momPct = valPrev > 0 ? ((momDiff / valPrev) * 100).toFixed(1) : 0;

                        return prevMonth ? (
                          <span className={momDiff >= 0 ? 'text-emerald-600' : 'text-red-500'}>
                            {momDiff >= 0 ? '+' : ''}{formatKrw(momDiff)} ({momDiff >= 0 ? '+' : ''}{momPct}%)
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        );
                      })()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 4. 카테고리별 월별 교차 비교 매트릭스 표 */}
          <div className="space-y-3">
            <h4 className="text-xs font-black text-slate-800 dark:text-white flex items-center gap-1.5">
              <Layers size={15} className="text-indigo-600" />
              <span>제품 카테고리별 월별 실적 교차 비교 표</span>
            </h4>

            <div className="max-h-[450px] overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 font-bold sticky top-0 z-20">
                  <tr>
                    <th className="p-2.5 min-w-[140px] sticky left-0 bg-slate-100 dark:bg-slate-800 z-30 border-r border-slate-200 dark:border-slate-700">제품 카테고리</th>
                    {availableChronMonths.map(m => (
                      <th key={m} className="p-2.5 text-right font-mono min-w-[110px]">{m}</th>
                    ))}
                    <th className="p-2.5 text-right font-bold text-indigo-600 min-w-[120px]">전월 대비 증감(MoM)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                  {dynamicCategories.map(cat => {
                    const latestMonth = availableChronMonths[availableChronMonths.length - 1];
                    const prevMonth = availableChronMonths.length > 1 ? availableChronMonths[availableChronMonths.length - 2] : null;

                    const valLatest = monthlyDataMaster[latestMonth]?.byCategory[cat.id]?.amount || 0;
                    const valPrev = prevMonth ? (monthlyDataMaster[prevMonth]?.byCategory[cat.id]?.amount || 0) : 0;
                    const momDiff = valLatest - valPrev;
                    const momPct = valPrev > 0 ? ((momDiff / valPrev) * 100).toFixed(1) : 0;

                    return (
                      <tr key={cat.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="p-2.5 font-bold text-slate-800 dark:text-slate-200 sticky left-0 bg-white dark:bg-slate-900 z-10 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                          {cat.name}
                        </td>
                        {availableChronMonths.map(m => {
                          const cData = monthlyDataMaster[m]?.byCategory[cat.id] || { amount: 0, settlement: 0, qty: 0 };
                          const val = amountMetricMode === 'revenue' ? cData.amount : cData.settlement;
                          return (
                            <td key={m} className="p-2.5 text-right font-mono">
                              {val > 0 ? (
                                <div>
                                  <div className="font-bold text-slate-900 dark:text-slate-100">{formatKrw(val)}</div>
                                  <div className="text-[9px] text-slate-400">{cData.qty}개</div>
                                </div>
                              ) : (
                                <span className="text-slate-300 dark:text-slate-700">-</span>
                              )}
                            </td>
                          );
                        })}
                        <td className="p-2.5 text-right font-mono font-bold">
                          {prevMonth ? (
                            <span className={momDiff >= 0 ? 'text-emerald-600' : 'text-red-500'}>
                              {momDiff >= 0 ? '+' : ''}{formatKrw(momDiff)} ({momDiff >= 0 ? '+' : ''}{momPct}%)
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {/* 제품 카테고리별 월별 전체 합계 행 */}
                  <tr className="bg-slate-100 dark:bg-slate-800 font-black sticky bottom-0 z-20 border-t-2 border-slate-300 dark:border-slate-600 shadow-sm">
                    <td className="p-2.5 sticky left-0 bg-slate-100 dark:bg-slate-800 z-30 text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-700 whitespace-nowrap">
                      월별 전체 합계 (Total)
                    </td>
                    {availableChronMonths.map(m => {
                      const mData = monthlyDataMaster[m] || { totalRevenue: 0, totalSettlement: 0, totalQuantity: 0 };
                      const val = amountMetricMode === 'revenue' ? mData.totalRevenue : mData.totalSettlement;
                      return (
                        <td key={m} className="p-2.5 text-right font-mono text-slate-900 dark:text-white">
                          <div className="font-bold text-indigo-700 dark:text-indigo-300">{formatKrw(val)}</div>
                          <div className="text-[9px] text-slate-500 font-normal">{mData.totalQuantity.toLocaleString()}개</div>
                        </td>
                      );
                    })}
                    <td className="p-2.5 text-right font-mono font-black text-indigo-700 dark:text-indigo-300 bg-indigo-50/60 dark:bg-indigo-950/40">
                      {(() => {
                        const latestMonth = availableChronMonths[availableChronMonths.length - 1];
                        const prevMonth = availableChronMonths.length > 1 ? availableChronMonths[availableChronMonths.length - 2] : null;
                        const valLatest = amountMetricMode === 'revenue' ? (monthlyDataMaster[latestMonth]?.totalRevenue || 0) : (monthlyDataMaster[latestMonth]?.totalSettlement || 0);
                        const valPrev = prevMonth ? (amountMetricMode === 'revenue' ? (monthlyDataMaster[prevMonth]?.totalRevenue || 0) : (monthlyDataMaster[prevMonth]?.totalSettlement || 0)) : 0;
                        const momDiff = valLatest - valPrev;
                        const momPct = valPrev > 0 ? ((momDiff / valPrev) * 100).toFixed(1) : 0;

                        return prevMonth ? (
                          <span className={momDiff >= 0 ? 'text-emerald-600' : 'text-red-500'}>
                            {momDiff >= 0 ? '+' : ''}{formatKrw(momDiff)} ({momDiff >= 0 ? '+' : ''}{momPct}%)
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        );
                      })()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── 뷰 3: 📊 마켓 x 카테고리 교차 매트릭스 ── */}
      {activeTab === 'matrix' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                <BarChart3 size={16} className="text-indigo-600" />
                <span>
                  [{activePeriodLabel}] 마켓 x 카테고리 교차 집계표 (
                  <span className="text-indigo-600">
                    {amountMetricMode === 'revenue' ? '결제매출액 기준' : '정산가 기준'}
                  </span>
                  )
                </span>
              </h3>
            </div>

            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideEmptyMatrixRows}
                  onChange={e => setHideEmptyMatrixRows(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-0"
                />
                <span>실적 있는 품목만</span>
              </label>

              <button
                onClick={() => setMatrixPivotMode(prev => prev === 'category_row' ? 'market_row' : 'category_row')}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 font-bold text-xs border border-indigo-200 dark:border-indigo-800"
              >
                <ArrowLeftRight size={13} />
                <span>{matrixPivotMode === 'category_row' ? '마켓 기준 보기' : '품목 기준 보기'}</span>
              </button>
            </div>
          </div>

          <div className="max-h-[500px] overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
            {matrixPivotMode === 'category_row' ? (
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 font-bold sticky top-0 z-20">
                  <tr>
                    <th className="p-2.5 sticky left-0 bg-slate-100 dark:bg-slate-800 z-30 border-r border-slate-200 dark:border-slate-700 min-w-[140px]">
                      제품 카테고리
                    </th>
                    {availableMarkets.map(mkt => (
                      <th key={mkt} className="p-2.5 text-right whitespace-nowrap min-w-[100px]">{mkt}</th>
                    ))}
                    <th className="p-2.5 text-right bg-indigo-100 dark:bg-indigo-950 text-indigo-900 dark:text-indigo-200 font-black min-w-[110px]">
                      카테고리 합계
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                  {activeCategoriesForMatrix.length === 0 ? (
                    <tr>
                      <td colSpan={availableMarkets.length + 2} className="p-8 text-center text-slate-400 font-bold">
                        선택된 필터 조건에 해당하는 데이터가 없습니다.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {activeCategoriesForMatrix.map(cat => {
                        const catData = aggregated.byCategory[cat.id] || { amount: 0, settlementAmount: 0, quantity: 0 };
                        const catTotal = amountMetricMode === 'revenue' ? catData.amount : catData.settlementAmount;

                        return (
                          <tr key={cat.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="p-2.5 font-bold text-slate-800 dark:text-slate-200 sticky left-0 bg-white dark:bg-slate-900 z-10 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                              {cat.name}
                            </td>
                            {availableMarkets.map(mkt => {
                              const cellData = aggregated.marketCategoryMatrix[mkt]?.[cat.id] || { amount: 0, settlementAmount: 0, quantity: 0 };
                              const cellVal = amountMetricMode === 'revenue' ? cellData.amount : cellData.settlementAmount;

                              return (
                                <td key={mkt} className="p-2.5 text-right font-mono">
                                  {cellVal > 0 ? (
                                    <div>
                                      <div className="font-bold text-slate-900 dark:text-slate-100">{formatKrw(cellVal)}</div>
                                      <div className="text-[9px] text-slate-400 font-normal">{cellData.quantity}개</div>
                                    </div>
                                  ) : (
                                    <span className="text-slate-300 dark:text-slate-700">-</span>
                                  )}
                                </td>
                              );
                            })}
                            <td className="p-2.5 text-right font-mono font-black text-indigo-600 dark:text-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/20">
                              <div>{formatKrw(catTotal)}</div>
                              <div className="text-[9px] text-slate-400 font-normal">{catData.quantity}개</div>
                            </td>
                          </tr>
                        );
                      })}

                      <tr className="bg-slate-100 dark:bg-slate-800 font-black sticky bottom-0 z-20 border-t-2 border-slate-300 dark:border-slate-600">
                        <td className="p-2.5 sticky left-0 bg-slate-100 dark:bg-slate-800 z-30 text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-700">
                          오픈마켓 총계
                        </td>
                        {availableMarkets.map(mkt => {
                          const mktData = aggregated.byMarket[mkt] || { amount: 0, settlementAmount: 0, quantity: 0 };
                          const mktTotal = amountMetricMode === 'revenue' ? mktData.amount : mktData.settlementAmount;
                          return (
                            <td key={mkt} className="p-2.5 text-right font-mono text-slate-900 dark:text-white">
                              <div>{formatKrw(mktTotal)}</div>
                              <div className="text-[9px] text-slate-500 font-normal">{mktData.quantity}개</div>
                            </td>
                          );
                        })}
                        <td className="p-2.5 text-right font-mono text-indigo-700 dark:text-indigo-300 bg-indigo-100 dark:bg-indigo-950">
                          <div>{formatKrw(amountMetricMode === 'revenue' ? aggregated.totalRevenue : aggregated.totalSettlement)}</div>
                          <div className="text-[9px] font-normal">{aggregated.totalQuantity}개</div>
                        </td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 font-bold sticky top-0 z-20">
                  <tr>
                    <th className="p-2.5 sticky left-0 bg-slate-100 dark:bg-slate-800 z-30 border-r border-slate-200 dark:border-slate-700 min-w-[130px]">오픈마켓 명</th>
                    {activeCategoriesForMatrix.map(c => (
                      <th key={c.id} className="p-2.5 text-right whitespace-nowrap min-w-[90px]">{c.name}</th>
                    ))}
                    <th className="p-2.5 text-right bg-indigo-100 dark:bg-indigo-950 text-indigo-900 dark:text-indigo-200 font-black min-w-[100px]">
                      마켓 합계
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                  {Object.entries(aggregated.byMarket).map(([mkt, mktVal]) => {
                    const totalVal = amountMetricMode === 'revenue' ? mktVal.amount : mktVal.settlementAmount;
                    return (
                      <tr key={mkt} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="p-2.5 font-bold text-slate-800 dark:text-slate-200 sticky left-0 bg-white dark:bg-slate-900 z-10 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                          {mkt}
                        </td>
                        {activeCategoriesForMatrix.map(c => {
                          const cellData = aggregated.marketCategoryMatrix[mkt]?.[c.id] || { amount: 0, settlementAmount: 0, quantity: 0 };
                          const cellVal = amountMetricMode === 'revenue' ? cellData.amount : cellData.settlementAmount;
                          return (
                            <td key={c.id} className="p-2.5 text-right font-mono">
                              {cellVal > 0 ? (
                                <div>
                                  <div className="font-bold text-slate-900 dark:text-slate-100">{formatKrw(cellVal)}</div>
                                  <div className="text-[9px] text-slate-400 font-normal">{cellData.quantity}개</div>
                                </div>
                              ) : (
                                <span className="text-slate-300 dark:text-slate-700">-</span>
                              )}
                            </td>
                          );
                        })}
                        <td className="p-2.5 text-right font-mono font-black text-indigo-600 dark:text-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/20">
                          <div>{formatKrw(totalVal)}</div>
                          <div className="text-[9px] text-slate-400 font-normal">{mktVal.quantity}개</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ── 뷰 4: 🏪 마켓단위 심층 분석 ── */}
      {activeTab === 'markets' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 space-y-4">
          <h3 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
            <Store size={16} className="text-indigo-600" />
            <span>[{activePeriodLabel}] 오픈마켓 채널별 매출/정산 성과 ({Object.keys(aggregated.byMarket).length}개 채널)</span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 max-h-[550px] overflow-y-auto pr-1">
            {Object.entries(aggregated.byMarket).map(([mkt, data]) => {
              const revPct = aggregated.totalRevenue > 0 ? ((data.amount / aggregated.totalRevenue) * 100).toFixed(1) : 0;
              const mktSettlementRatio = data.amount > 0 ? ((data.settlementAmount / data.amount) * 100).toFixed(1) : 0;
              const avgPrice = data.quantity > 0 ? Math.round(data.amount / data.quantity) : 0;

              return (
                <div key={mkt} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-black text-slate-900 dark:text-white">{mkt}</h4>
                    <span className="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-black text-xs">
                      점유율 {revPct}%
                    </span>
                  </div>

                  <div className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-bold">결제 매출액</span>
                      <span className="font-mono font-black text-slate-900 dark:text-white">{formatKrw(data.amount)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">정산가 (입금액)</span>
                      <span className="font-mono font-black text-emerald-600 dark:text-emerald-400">{formatKrw(data.settlementAmount)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-bold">정산율 (수수료)</span>
                      <span className="font-mono font-bold text-slate-600 dark:text-slate-300">
                        {mktSettlementRatio}% (수수료 {formatKrw(data.amount - data.settlementAmount)})
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-bold">수량 / 건수</span>
                      <span className="font-mono font-bold text-slate-600 dark:text-slate-300">
                        {data.quantity}개 ({data.count}건)
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-bold">평균 단가</span>
                      <span className="font-mono font-bold text-slate-600 dark:text-slate-300">{formatKrw(avgPrice)}</span>
                    </div>
                  </div>

                  <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-600" style={{ width: `${Math.min(100, revPct)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── 뷰 5: 🏷️ 카테고리 분석 & 통합 관리 센터 ── */}
      {activeTab === 'categories' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-indigo-200 dark:border-indigo-900/50 shadow-sm p-5 space-y-4">
          
          {/* 서브 탭 네비게이션 헤더 */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Layers size={18} className="text-indigo-600" />
                <span>카테고리 종합 분석 & 통합 관리 센터</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                카테고리별 매출 실적과 중복 없는 제품 1:1 매핑, 카테고리 생성 및 분류 규칙을 한곳에서 통합 관리합니다.
              </p>
            </div>

            {/* 내부 서브탭 선택 버튼 그룹 */}
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl font-bold text-xs">
              <button
                onClick={() => setCategorySubTab('performance')}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                  categorySubTab === 'performance' ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <BarChart3 size={14} />
                <span>📊 카테고리 매출 실적</span>
              </button>

              <button
                onClick={() => setCategorySubTab('product_master')}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                  categorySubTab === 'product_master' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Box size={14} />
                <span>📦 개별 제품 1:1 지정</span>
              </button>

              <button
                onClick={() => setCategorySubTab('rules')}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                  categorySubTab === 'rules' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Settings size={14} className="text-amber-400" />
                <span>⚙️ 생성 & 규칙 설정</span>
              </button>
            </div>
          </div>

          {/* 서브탭 1: 카테고리별 실적 현황 */}
          {categorySubTab === 'performance' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[500px] overflow-y-auto pr-1">
                {dynamicCategories.map(cat => {
                  const data = aggregated.byCategory[cat.id] || { amount: 0, settlementAmount: 0, quantity: 0, count: 0 };
                  const pct = aggregated.totalRevenue > 0 ? ((data.amount / aggregated.totalRevenue) * 100).toFixed(1) : 0;
                  const setRatio = data.amount > 0 ? ((data.settlementAmount / data.amount) * 100).toFixed(1) : 0;

                  return (
                    <div key={cat.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="text-xs font-bold text-slate-400">{cat.name}</div>
                          <div className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                            {formatKrw(amountMetricMode === 'revenue' ? data.amount : data.settlementAmount)}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5 font-semibold">
                            수량 {data.quantity}개 ({data.count}건)
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-base font-black text-indigo-600 dark:text-indigo-400">{pct}%</span>
                          <div className="text-[10px] text-emerald-600 font-bold">정산율 {setRatio}%</div>
                        </div>
                      </div>

                      <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                        <div className="h-full bg-indigo-600" style={{ width: `${Math.min(100, pct)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 서브탭 2: 중복 없는 개별 제품 카테고리 관리 마스터 */}
          {categorySubTab === 'product_master' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-500">
                  중복 없이 1개씩 분류된 전체 제품 목록 ({uniqueProductsMasterList.length}개 제품)
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={masterCategoryFilter}
                    onChange={e => setMasterCategoryFilter(e.target.value)}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border-0 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none"
                  >
                    <option value="ALL">전체 카테고리 보기</option>
                    {dynamicCategories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>

                  <div className="relative">
                    <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="제품명으로 검색..."
                      value={masterSearchTerm}
                      onChange={e => setMasterSearchTerm(e.target.value)}
                      className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border-0 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="max-h-[500px] overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 font-bold sticky top-0 z-20">
                    <tr>
                      <th className="p-3 min-w-[240px]">중복 없는 제품명</th>
                      <th className="p-3 text-center whitespace-nowrap">현재 카테고리</th>
                      <th className="p-3 text-center whitespace-nowrap">매칭 상태</th>
                      <th className="p-3 text-right whitespace-nowrap">발생 건수 (수량)</th>
                      <th className="p-3 text-right whitespace-nowrap">누적 매출액</th>
                      <th className="p-3 text-center min-w-[200px]">1클릭 카테고리 즉시 변경</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                    {uniqueProductsMasterList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-slate-400 font-bold">
                          검색 조건에 해당되는 제품이 없습니다.
                        </td>
                      </tr>
                    ) : (
                      uniqueProductsMasterList.map((item, idx) => (
                        <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="p-3 font-bold text-slate-900 dark:text-slate-100 max-w-sm truncate" title={item.productName}>
                            {item.productName}
                          </td>
                          <td className="p-3 text-center whitespace-nowrap">
                            <span className={`px-2.5 py-1 rounded-lg font-black text-xs ${
                              item.category === '주변기기기타'
                                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                : 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                            }`}>
                              {item.category}
                            </span>
                          </td>
                          <td className="p-3 text-center whitespace-nowrap">
                            {item.isManuallyMapped ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                                ✓ 1:1 고정 지정됨
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 text-[10px]">
                                자동 규칙 매칭
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {item.count}건 ({item.totalQuantity}개)
                          </td>
                          <td className="p-3 text-right font-mono font-black text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {formatKrw(item.totalAmount)}
                          </td>
                          <td className="p-3 text-center whitespace-nowrap">
                            <select
                              value={item.category}
                              onChange={e => handleDirectProductMapping(item.productName, e.target.value)}
                              className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950 border border-indigo-300 dark:border-indigo-700 text-xs font-bold text-indigo-900 dark:text-indigo-200 focus:outline-none cursor-pointer"
                            >
                              {dynamicCategories.map(c => (
                                <option key={c.id} value={c.id}>➡️ {c.name}</option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 서브탭 3: 카테고리 생성 및 규칙 관리 센터 */}
          {categorySubTab === 'rules' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
              <div className="p-5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50 space-y-4">
                <label className="text-sm font-black text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                  <Plus size={16} className="text-indigo-600" />
                  <span>1. 원하는 새 카테고리 추가하기</span>
                </label>

                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="예: 모니터, 완제품PC, 게이밍체어, 조명기기"
                    value={newCategoryNameInput}
                    onChange={e => setNewCategoryNameInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleAddNewCategory(newCategoryNameInput); }}
                    className="flex-1 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 text-xs font-bold focus:outline-none"
                  />
                  <button
                    onClick={() => handleAddNewCategory(newCategoryNameInput)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 shadow-sm"
                  >
                    카테고리 생성
                  </button>
                </div>

                <div className="space-y-1.5 pt-2">
                  <span className="text-xs font-bold text-slate-500 block">현재 등록된 전체 카테고리 목록 ({dynamicCategories.length}개):</span>
                  <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto">
                    {dynamicCategories.map(c => (
                      <span
                        key={c.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-xs"
                      >
                        <span>{c.name}</span>
                        {c.id !== '주변기기기타' && (
                          <button
                            onClick={() => handleDeleteCategory(c.id)}
                            className="text-slate-400 hover:text-red-500 ml-0.5"
                            title="카테고리 삭제"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-4">
                <label className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Zap size={16} className="text-amber-500" />
                  <span>2. 카테고리별 자동 매핑 키워드 규칙 등록</span>
                </label>

                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={selectedCategoryForRule}
                    onChange={e => setSelectedCategoryForRule(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold focus:outline-none min-w-[140px]"
                  >
                    {dynamicCategories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>

                  <input
                    type="text"
                    placeholder="포함 키워드 (예: WIZMAX, 27인치, 700W, ICEMAGE)"
                    value={newKeywordInput}
                    onChange={e => setNewKeywordInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleAddKeywordRule(selectedCategoryForRule, newKeywordInput); }}
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold focus:outline-none"
                  />

                  <button
                    onClick={() => handleAddKeywordRule(selectedCategoryForRule, newKeywordInput)}
                    className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white font-bold text-xs hover:bg-slate-800"
                  >
                    규칙 등록
                  </button>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {Object.entries(categoryRules).length === 0 ? (
                    <div className="text-center py-6 text-xs text-slate-400 font-bold">
                      등록된 커스텀 키워드 규칙이 없습니다.
                    </div>
                  ) : (
                    Object.entries(categoryRules).map(([cat, keywords]) => (
                      <div key={cat} className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                        <div className="font-black text-indigo-600 dark:text-indigo-400">[{cat}]</div>
                        <div className="flex flex-wrap gap-1">
                          {keywords.map(kw => (
                            <span key={kw} className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 border flex items-center gap-1">
                              <span>{kw}</span>
                              <button onClick={() => handleRemoveKeywordRule(cat, kw)} className="text-slate-400 hover:text-red-500">
                                <X size={11} />
                              </button>
                            </span>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

        </div>
      )}

      {/* ── 뷰 6: 📑 세부 내역 장부 ── */}
      {activeTab === 'table' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
              <Filter size={16} className="text-indigo-600" />
              <span>[{activePeriodLabel}] 오픈마켓 세부 매출/정산 장부 ({filteredRecords.length}건)</span>
            </h3>
            <span className="text-xs text-slate-400 font-mono">최대 200건 표시</span>
          </div>

          <div className="max-h-[500px] overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 font-bold sticky top-0 z-20">
                <tr>
                  <th className="p-2.5 whitespace-nowrap">주문일자</th>
                  <th className="p-2.5 whitespace-nowrap">차수</th>
                  <th className="p-2.5 whitespace-nowrap">마켓</th>
                  <th className="p-2.5 whitespace-nowrap">카테고리</th>
                  <th className="p-2.5 min-w-[200px]">제품 모델명</th>
                  <th className="p-2.5">구매자</th>
                  <th className="p-2.5 text-right">수량</th>
                  <th className="p-2.5 text-right">결제매출액</th>
                  <th className="p-2.5 text-right text-emerald-600">정산가</th>
                  <th className="p-2.5 text-center">직접 매핑</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="p-8 text-center text-slate-400 font-bold">
                      조건에 해당하는 매출 내역이 없습니다.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.slice(0, 200).map((r, idx) => (
                    <tr key={r.id || idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="p-2.5 whitespace-nowrap font-mono text-slate-600">{r.orderDate}</td>
                      <td className="p-2.5 whitespace-nowrap font-bold text-slate-500 text-[11px]">{r.batch || '-'}</td>
                      <td className="p-2.5 font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">{r.market}</td>
                      <td className="p-2.5 whitespace-nowrap">
                        <span
                          onClick={() => setQuickMapTarget({ productName: r.productName, recordId: r.id })}
                          className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 hover:bg-indigo-600 hover:text-white font-bold text-[10px] text-indigo-700 dark:text-indigo-300 cursor-pointer transition-all border border-indigo-200 dark:border-indigo-800"
                        >
                          {r.category}
                        </span>
                      </td>
                      <td className="p-2.5 font-bold text-slate-900 dark:text-slate-100 truncate max-w-xs" title={r.productName}>
                        {r.productName}
                      </td>
                      <td className="p-2.5 text-slate-600">{r.buyerName}</td>
                      <td className="p-2.5 text-right font-mono font-bold">{r.quantity}개</td>
                      <td className="p-2.5 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                        {formatKrw(r.amount)}
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {formatKrw(r.settlementAmount || r.amount)}
                      </td>
                      <td className="p-2.5 text-center whitespace-nowrap">
                        <button
                          onClick={() => setQuickMapTarget({ productName: r.productName, recordId: r.id })}
                          className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px]"
                        >
                          카테고리 변경
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── 뷰 7: ⚠️ 미매칭 품목 관리 (1클릭 즉각 1:1 매핑!) ── */}
      {activeTab === 'unmapped' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200 dark:border-amber-900/50 shadow-sm p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle size={16} className="text-amber-500" />
                <span>미매칭 품목 관리 및 카테고리 1:1 고정 지정 ({unmappedGrouped.length}종)</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                원하시는 카테고리 버튼을 클릭하면 1:1로 즉시 고정 지정되어 미매칭 목록에서 바로 제거되고 해당 카테고리로 이동합니다.
              </p>
            </div>
          </div>

          <div className="max-h-[550px] overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-amber-50 dark:bg-amber-950/40 text-amber-900 font-bold sticky top-0 z-20">
                <tr>
                  <th className="p-2.5 min-w-[200px]">미매칭 상품명</th>
                  <th className="p-2.5 text-right whitespace-nowrap">발생 건수</th>
                  <th className="p-2.5 text-right whitespace-nowrap">총 매출액</th>
                  <th className="p-2.5 text-right text-emerald-600 whitespace-nowrap">총 정산가</th>
                  <th className="p-2.5 text-center">전체 카테고리 선택 (즉시 매핑)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                {unmappedGrouped.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400 font-bold">
                      미매칭된 품목이 없습니다. 모든 제품이 정상 분류되었습니다.
                    </td>
                  </tr>
                ) : (
                  unmappedGrouped.map((item, idx) => (
                    <tr key={idx} className="hover:bg-amber-50/30">
                      <td className="p-2.5 font-bold text-slate-900 dark:text-slate-100 max-w-sm truncate" title={item.productName}>
                        {item.productName}
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold text-amber-600">{item.count}건</td>
                      <td className="p-2.5 text-right font-mono font-bold">{formatKrw(item.amount)}</td>
                      <td className="p-2.5 text-right font-mono font-bold text-emerald-600">{formatKrw(item.settlementAmount)}</td>
                      <td className="p-2.5 text-center">
                        <div className="flex flex-wrap items-center justify-center gap-1 max-w-2xl mx-auto">
                          {dynamicCategories.map(cat => (
                            <button
                              key={cat.id}
                              onClick={() => handleDirectProductMapping(item.productName, cat.id)}
                              className="px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 dark:bg-slate-800 font-bold text-[10px] transition-colors border border-slate-200 dark:border-slate-700"
                            >
                              + {cat.name}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── 퀵 매핑 팝업 모달 ── */}
      {quickMapTarget && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 max-w-md w-full shadow-2xl space-y-3 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <h4 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Zap size={14} className="text-amber-500" />
                <span>카테고리 1:1 고정 지정</span>
              </h4>
              <button onClick={() => setQuickMapTarget(null)} className="text-slate-400 hover:text-slate-600"><X size={14} /></button>
            </div>

            <p className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate bg-slate-50 dark:bg-slate-800 p-2 rounded-lg">
              {quickMapTarget.productName}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-60 overflow-y-auto pr-1">
              {dynamicCategories.map(c => (
                <button
                  key={c.id}
                  onClick={() => handleDirectProductMapping(quickMapTarget.productName, c.id)}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-indigo-600 hover:text-white text-xs font-bold text-slate-800 text-left transition-colors border border-slate-200 dark:border-slate-700"
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
