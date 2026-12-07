import React, { useState, useMemo, useEffect } from 'react';
import { Database, Download, Trash2, Search, Filter, RefreshCw, FileSpreadsheet, CheckCircle2, Calendar, ShoppingBag, Upload, Zap, X, Folder, Settings, Plus } from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  getSavedOpenMarketData,
  clearSavedOpenMarketData,
  saveOpenMarketData,
  parseOpenMarketExcel,
  categorizeProduct,
  getCustomCategoryList,
  addCustomCategory,
  deleteCustomCategory,
  getCustomCategoryRules,
  saveCustomCategoryRules,
  isEligibleOpenMarketFile,
  mergeAndDeduplicateOpenMarketData
} from '../utils/openMarketParser';

export default function OpenMarketRawDataVault() {
  const [savedVault, setSavedVault] = useState(() => getSavedOpenMarketData());
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFileFilter, setSelectedFileFilter] = useState('ALL');
  const [selectedMarketFilter, setSelectedMarketFilter] = useState('ALL');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('ALL');
  const [quickMapTarget, setQuickMapTarget] = useState(null);

  // 클라우드 서버 DB 실시간 동기화 수신
  useEffect(() => {
    const handleCloudSync = (e) => {
      if (e.detail && Array.isArray(e.detail.records)) {
        setSavedVault({
          fileNames: e.detail.fileNames || [],
          records: e.detail.records,
          savedAt: e.detail.savedAt || new Date().toISOString()
        });
      }
    };
    window.addEventListener('openmarket_data_cloud_synced', handleCloudSync);
    return () => window.removeEventListener('openmarket_data_cloud_synced', handleCloudSync);
  }, []);


  // 사용자 정의 카테고리 목록 상태
  const [categoryList, setCategoryList] = useState(() => getCustomCategoryList());
  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
  const [categoryRules, setCategoryRules] = useState(() => getCustomCategoryRules());
  const [selectedCategoryForRule, setSelectedCategoryForRule] = useState('파워서플라이');
  const [newCategoryNameInput, setNewCategoryNameInput] = useState('');
  const [newKeywordInput, setNewKeywordInput] = useState('');

  const dynamicCategories = useMemo(() => {
    return categoryList.map(c => ({ id: c, name: c }));
  }, [categoryList]);

  const records = savedVault?.records || [];
  const fileNames = savedVault?.fileNames || [];

  // 파일 목록 최신 파일명 역순 정렬 (항상 최신 업로드 파일이 1번 상단에 노출되도록 보장)
  const sortedFileNames = useMemo(() => {
    return [...fileNames].sort((a, b) => String(b).localeCompare(String(a), undefined, { numeric: true }));
  }, [fileNames]);

  // 샘플 데모 데이터 로드
  const handleLoadSampleData = () => {
    const rules = getCustomCategoryRules();
    const sample = [
      { id: 's1', fileName: '20260102 오전 오픈마켓.xlsx', orderDate: '2026-01-02', year: 2026, month: '2026-01', weekStr: '2026년 01월 1주차', batch: '오전', market: '네이버 스마트스토어', buyerName: '홍길동', productName: 'Sample PSU 700W 풀체인지 700W 80PLUS BRONZE', category: categorizeProduct('Sample PSU 700W 풀체인지 700W 80PLUS BRONZE', rules), quantity: 15, amount: 1125000, unitPrice: 75000 },
      { id: 's2', fileName: '20260102 오전 오픈마켓.xlsx', orderDate: '2026-01-02', year: 2026, month: '2026-01', weekStr: '2026년 01월 1주차', batch: '오전', market: '네이버 스마트스토어', buyerName: '김철수', productName: 'FulfillFlow Master M60 메쉬 (블랙)', category: categorizeProduct('FulfillFlow Master M60 메쉬 (블랙)', rules), quantity: 20, amount: 960000, unitPrice: 48000 },
      { id: 's3', fileName: '20260102 오전 오픈마켓.xlsx', orderDate: '2026-01-02', year: 2026, month: '2026-01', weekStr: '2026년 01월 1주차', batch: '오전', market: '지마켓', buyerName: '이영희', productName: 'WIZMAX W101 PBT 기계식 키보드', category: categorizeProduct('WIZMAX W101 PBT 기계식 키보드', rules), quantity: 8, amount: 552000, unitPrice: 69000 },
      { id: 's4', fileName: '20260102 오전 오픈마켓.xlsx', orderDate: '2026-01-02', year: 2026, month: '2026-01', weekStr: '2026년 01월 1주차', batch: '오전', market: '토스', buyerName: '박민수', productName: 'WARP GX1 NVMe SSD 1TB', category: categorizeProduct('WARP GX1 NVMe SSD 1TB', rules), quantity: 12, amount: 1188000, unitPrice: 99000 },
      { id: 's5', fileName: '20260102 오전 오픈마켓.xlsx', orderDate: '2026-01-02', year: 2026, month: '2026-01', weekStr: '2026년 01월 1주차', batch: '오전', market: '알리익스프레스', buyerName: '최재훈', productName: 'GAMDIAS HERMES M5 게이밍 키보드', category: categorizeProduct('GAMDIAS HERMES M5 게이밍 키보드', rules), quantity: 10, amount: 450000, unitPrice: 45000 },
      { id: 's6', fileName: '20260102 오후 오픈마켓.xlsx', orderDate: '2026-01-02', year: 2026, month: '2026-01', weekStr: '2026년 01월 1주차', batch: '오후', market: '네이버 스마트스토어', buyerName: '정수진', productName: 'FulfillFlow ICEMAGE 240 ARGB 수랭쿨러', category: categorizeProduct('FulfillFlow ICEMAGE 240 ARGB 수랭쿨러', rules), quantity: 5, amount: 395000, unitPrice: 79000 },
      { id: 's7', fileName: '20260102 오후 오픈마켓.xlsx', orderDate: '2026-01-02', year: 2026, month: '2026-01', weekStr: '2026년 01월 1주차', batch: '오후', market: '지마켓', buyerName: '강태양', productName: 'EZDIY-FAB 수직 GPU 브라켓 ARGB', category: categorizeProduct('EZDIY-FAB 수직 GPU 브라켓 ARGB', rules), quantity: 14, amount: 588000, unitPrice: 42000 },
      { id: 's8', fileName: '20260102 오후 오픈마켓.xlsx', orderDate: '2026-01-02', year: 2026, month: '2026-01', weekStr: '2026년 01월 1주차', batch: '오후', market: '쿠팡', buyerName: '윤서준', productName: '[리퍼] Classic II 600W 80PLUS', category: categorizeProduct('[리퍼] Classic II 600W 80PLUS', rules), quantity: 6, amount: 240000, unitPrice: 40000 },
    ];
    const names = ['20260102 오전 오픈마켓.xlsx', '20260102 오후 오픈마켓.xlsx'];
    saveOpenMarketData(names, sample);
    setSavedVault({ fileNames: names, records: sample, savedAt: new Date().toISOString() });
  };

  // 엑셀 파일/폴더 업로드 핸들러 (스마트 조건 검증)
  const handleFileUpload = async (event) => {
    const inputEl = event.target;
    const files = Array.from(inputEl.files || []);
    if (!files || files.length === 0) return;

    try {
      // 오픈마켓 정식 발주 파일만 조건 필터링
      const eligibleFiles = files.filter(f => isEligibleOpenMarketFile(f.name));

      if (eligibleFiles.length === 0) {
        alert(`선택된 ${files.length}개 파일 중 처리 가능한 엑셀 파일(.xlsx, .xls)이 없습니다.`);
        return;
      }

      const rules = getCustomCategoryRules();
      let newParsed = [];
      const newNames = [];

      for (const file of eligibleFiles) {
        newNames.push(file.name);
        const buffer = await file.arrayBuffer();
        const parsedRecords = parseOpenMarketExcel(buffer, file.name);
        newParsed = [...newParsed, ...parsedRecords];
      }

      if (newParsed.length === 0) {
        alert(`선택된 ${eligibleFiles.length}개 엑셀 파일에서 유효한 주문/매출 데이터를 추출하지 못했습니다.\n엑셀 파일 내의 시트명이나 컬럼 헤더(상품명, 수량, 판매금액 등)를 확인해주세요.`);
        return;
      }

      const refreshedNew = newParsed.map(r => ({
        ...r,
        category: categorizeProduct(r.productName, rules)
      }));

      // 중복 방지 및 기존 동일 파일 덮어쓰기(수정사항 반영) 병합 수행
      const { mergedNames, mergedRecords } = mergeAndDeduplicateOpenMarketData(records, fileNames, refreshedNew, newNames);

      saveOpenMarketData(mergedNames, mergedRecords);
      setSavedVault({ fileNames: mergedNames, records: mergedRecords, savedAt: new Date().toISOString() });
      setSelectedFileFilter('ALL');
      setSearchTerm('');

      alert(`[업로드 완료] 총 ${eligibleFiles.length}개 파일 (${newParsed.length.toLocaleString()}건)이 정상적으로 반영되었습니다!`);
    } catch (err) {
      console.error('로우 데이터 업로드 오류:', err);
      alert(`[업로드 오류] 파일 처리 중 문제가 발생했습니다:\n${err.message}`);
    } finally {
      inputEl.value = '';
    }
  };

  // 1초 퀵 매핑 & 카테고리 수정 알고리즘 (자동 규칙 학습 저장)
  const handleApplyQuickMap = (targetCat) => {
    if (!quickMapTarget || !quickMapTarget.productName) return;

    const pName = quickMapTarget.productName.trim();
    const words = pName.split(/\s+/);
    // 제품 모델명 핵심 단어 추출 (예: "우드리안", "AURORA", "Classic II 1050W" 등)
    const keyword = words.length > 1 ? words.slice(0, 2).join(' ') : pName;

    // 1. 커스텀 규칙에 새 키워드 저장
    const currentRules = getCustomCategoryRules();
    const updatedRules = { ...currentRules };
    if (!updatedRules[targetCat]) updatedRules[targetCat] = [];
    if (!updatedRules[targetCat].includes(keyword)) {
      updatedRules[targetCat] = [...updatedRules[targetCat], keyword];
    }
    saveCustomCategoryRules(updatedRules);

    // 2. 현재 보관된 모든 레코드 카테고리 재계산 및 즉시 반영
    const updatedRecords = records.map(r => ({
      ...r,
      category: categorizeProduct(r.productName, updatedRules)
    }));

    saveOpenMarketData(fileNames, updatedRecords);
    setSavedVault({ fileNames, records: updatedRecords, savedAt: new Date().toISOString() });
    setQuickMapTarget(null);
  };

  // 필터링된 로우 데이터
  const filteredRecords = useMemo(() => {
    return records.filter(r => {
      const matchFile = selectedFileFilter === 'ALL' || r.fileName === selectedFileFilter;
      const matchMarket = selectedMarketFilter === 'ALL' || r.market === selectedMarketFilter;
      const matchSearch = !searchTerm ||
        r.productName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.buyerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.fileName.toLowerCase().includes(searchTerm.toLowerCase());
      return matchFile && matchMarket && matchSearch;
    });
  }, [records, selectedFileFilter, selectedMarketFilter, searchTerm]);

  // 마켓 종류 리스트
  const marketList = useMemo(() => {
    const set = new Set(records.map(r => r.market));
    return Array.from(set);
  }, [records]);

  // 개별 파일 삭제
  const handleDeleteFile = (targetFileName) => {
    if (!window.confirm(`'${targetFileName}' 엑셀 파일 데이터를 로우 데이터 보관함에서 삭제하시겠습니까?`)) return;

    const remainingRecords = records.filter(r => r.fileName !== targetFileName);
    const remainingFiles = fileNames.filter(f => f !== targetFileName);

    if (remainingFiles.length === 0) {
      clearSavedOpenMarketData();
      setSavedVault(null);
    } else {
      saveOpenMarketData(remainingFiles, remainingRecords);
      setSavedVault({ fileNames: remainingFiles, records: remainingRecords, savedAt: new Date().toISOString() });
    }
  };

  // 단일 로우 레코드 삭제
  const handleDeleteRecord = (recordId) => {
    const remainingRecords = records.filter(r => r.id !== recordId);
    saveOpenMarketData(fileNames, remainingRecords);
    setSavedVault({ fileNames, records: remainingRecords, savedAt: new Date().toISOString() });
  };

  // 전체 로우 데이터 초기화
  const handleClearAll = () => {
    if (!window.confirm('보관된 전체 오픈마켓 로우 데이터를 영구히 삭제하시겠습니까?')) return;
    clearSavedOpenMarketData();
    setSavedVault(null);
  };

  // 로우 데이터 엑셀 내보내기
  const handleExportExcel = () => {
    if (filteredRecords.length === 0) {
      alert('내보낼 로우 데이터가 없습니다.');
      return;
    }

    const exportData = filteredRecords.map(r => ({
      '고유ID': r.id,
      '원본파일명': r.fileName,
      '수집일자': r.orderDate,
      '연도': r.year,
      '월': r.month,
      '주차': r.weekStr,
      '차수': r.batch,
      '마켓명': r.market,
      '구매자명': r.buyerName,
      '상품명': r.productName,
      '분류카테고리': r.category,
      '수량': r.quantity,
      '결제금액': r.amount,
      '결제단가': r.unitPrice,
      '정산가': r.settlementAmount || r.amount,
      '정산단가': r.settlementUnitPrice || r.unitPrice
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "오픈마켓_RAW_데이터");
    XLSX.writeFile(wb, `OpenMarket_RawData_${new Date().toISOString().slice(0,10)}.xlsx`);
  };

  const formatKrw = (val) => new Intl.NumberFormat('ko-KR', { style: 'currency', currency: 'KRW' }).format(val || 0);

  return (
    <div className="space-y-4 pb-16 max-w-[1600px] mx-auto font-sans px-2 sm:px-4">
      {/* ── 1. TDS 컴팩트 헤더 바 (전사 표준 규격) ── */}
      <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl shadow-md border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
            <Database size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                OPENMARKET RAW DATA VAULT
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                {records.length.toLocaleString()}건 보관 중
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-white mt-0.5">
              오픈마켓 원본 발주 엑셀 로우 데이터 보관함
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-[#3182f6] hover:bg-[#2272eb] text-white font-bold text-xs cursor-pointer shadow-lg shadow-indigo-600/30 transition-all active:scale-95">
            <Upload size={16} />
            <span>엑셀 개별 업로드</span>
            <input type="file" multiple accept=".xlsx, .xls" onClick={(e) => { e.target.value = null; }} onChange={handleFileUpload} className="hidden" />
          </label>

          <label className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs cursor-pointer shadow-lg shadow-slate-800/30 transition-all active:scale-95">
            <Folder size={16} className="text-indigo-400" />
            <span>폴더 채로 업로드</span>
            <input type="file" webkitdirectory="" directory="" multiple onClick={(e) => { e.target.value = null; }} onChange={handleFileUpload} className="hidden" />
          </label>

          {records.length === 0 && (
            <button
              onClick={handleLoadSampleData}
              className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs shadow-sm transition-all active:scale-95"
            >
              <Zap size={16} className="text-amber-400" />
              <span>샘플 데이터 로드</span>
            </button>
          )}

          {records.length > 0 && (
            <>
              <button
                onClick={handleExportExcel}
                className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-lg shadow-emerald-600/30 transition-all active:scale-95"
              >
                <Download size={16} />
                <span>RAW 엑셀 내보내기</span>
              </button>

              <button
                onClick={handleClearAll}
                className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-red-50 hover:bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-300 font-bold text-xs border border-red-200 dark:border-red-800 transition-all active:scale-95"
              >
                <Trash2 size={16} />
                <span>전체 비우기</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── 2. 보관 중인 엑셀 파일 관리 목록 ── */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-6 shadow-sm space-y-4">
        <h3 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
          <FileSpreadsheet size={18} className="text-indigo-600 dark:text-indigo-400" />
          <span>보관 중인 오픈마켓 엑셀 파일 목록 ({fileNames.length}개)</span>
        </h3>

        {fileNames.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400 font-bold bg-slate-50 dark:bg-slate-800/40 rounded-xl space-y-3">
            <p>현재 보관함에 저장된 오픈마켓 RAW 데이터가 없습니다.</p>
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3182f6] hover:bg-[#2272eb] text-white font-bold text-xs cursor-pointer shadow-sm transition-all active:scale-95">
              <Upload size={14} />
              <span>지금 엑셀 파일 업로드하기</span>
              <input type="file" multiple accept=".xlsx, .xls" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {sortedFileNames.map(fName => {
              const fRecords = records.filter(r => r.fileName === fName);
              const fileCount = fRecords.length;
              const fileAmount = fRecords.reduce((a, b) => a + (b.amount || 0), 0);
              const fileSettlement = fRecords.reduce((a, b) => a + (b.settlementAmount || b.amount || 0), 0);

              return (
                <div key={fName} className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex items-center justify-between">
                  <div className="min-w-0 flex-1 pr-2">
                    <div className="text-xs font-black text-slate-800 dark:text-white truncate" title={fName}>{fName}</div>
                    <div className="text-[11px] text-indigo-600 dark:text-indigo-400 font-bold mt-1 flex items-center gap-2">
                      <span>{fileCount}건</span>
                      <span>• 매출 {formatKrw(fileAmount)}</span>
                    </div>
                    <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold mt-0.5">
                      정산 {formatKrw(fileSettlement)}
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteFile(fName)}
                    className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                    title="이 파일 데이터 삭제"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>


      {/* ── 퀵 카테고리 수정 & 규칙 학습 팝업 모달 ── */}
      {quickMapTarget && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-sm w-full shadow-2xl space-y-4 border border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black text-slate-900 dark:text-white">카테고리 변경 & 매핑 규칙 학습</h4>
              <button onClick={() => setQuickMapTarget(null)} className="text-slate-400"><X size={16} /></button>
            </div>
            <p className="text-xs text-slate-500 font-medium truncate">{quickMapTarget.productName}</p>
            <p className="text-[11px] text-indigo-600 font-bold">카테고리를 선택하면 기존 및 향후 업로드되는 모든 동일 품목에 자동 적용됩니다.</p>
            <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto no-scrollbar">
              {dynamicCategories.map(c => (
                <button
                  key={c.id}
                  onClick={() => handleApplyQuickMap(c.id)}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-xs font-bold text-slate-700 dark:text-slate-200 text-left transition-colors"
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── 카테고리 & 규칙 관리 모달 ── */}
      {isRuleModalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-xl w-full shadow-2xl space-y-5 border border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Settings size={18} className="text-indigo-600" />
                <span>카테고리 및 분류 규칙 관리</span>
              </h3>
              <button onClick={() => setIsRuleModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            {/* 새 카테고리 생성 섹션 */}
            <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50 space-y-2.5">
              <label className="text-xs font-black text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                <Plus size={14} className="text-indigo-600" />
                <span>내가 원하는 새 카테고리 만들기</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="새 카테고리명 입력 (예: 모니터, 완제품PC, 게이밍체어)"
                  value={newCategoryNameInput}
                  onChange={e => setNewCategoryNameInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      if (!newCategoryNameInput.trim()) return;
                      const updated = addCustomCategory(newCategoryNameInput.trim());
                      setCategoryList(updated);
                      setSelectedCategoryForRule(newCategoryNameInput.trim());
                      setNewCategoryNameInput('');
                    }
                  }}
                  className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 text-xs font-bold focus:outline-none"
                />
                <button
                  onClick={() => {
                    if (!newCategoryNameInput.trim()) return;
                    const updated = addCustomCategory(newCategoryNameInput.trim());
                    setCategoryList(updated);
                    setSelectedCategoryForRule(newCategoryNameInput.trim());
                    setNewCategoryNameInput('');
                  }}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 shadow-sm"
                >
                  카테고리 생성
                </button>
              </div>

              {/* 등록된 카테고리 칩 */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {dynamicCategories.map(c => (
                  <span
                    key={c.id}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                  >
                    <span>{c.name}</span>
                    {c.id !== '주변기기기타' && (
                      <button
                        onClick={() => {
                          if (!window.confirm(`'${c.id}' 카테고리를 삭제하시겠습니까?`)) return;
                          const updated = deleteCustomCategory(c.id);
                          setCategoryList(updated);
                        }}
                        className="text-slate-400 hover:text-red-500 ml-0.5"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>

            {/* 자동 분류 키워드 규칙 등록 */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                자동 분류 키워드 규칙 등록
              </label>
              <div className="flex gap-2">
                <select
                  value={selectedCategoryForRule}
                  onChange={e => setSelectedCategoryForRule(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border-0 text-xs font-bold focus:outline-none max-w-[140px]"
                >
                  {dynamicCategories.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="포함될 키워드 입력 (예: WIZMAX, 27인치, 700W)"
                  value={newKeywordInput}
                  onChange={e => setNewKeywordInput(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border-0 text-xs font-bold focus:outline-none"
                />
                <button
                  onClick={() => {
                    if (!newKeywordInput.trim()) return;
                    const kw = newKeywordInput.trim();
                    const updated = { ...categoryRules };
                    if (!updated[selectedCategoryForRule]) updated[selectedCategoryForRule] = [];
                    if (!updated[selectedCategoryForRule].includes(kw)) {
                      updated[selectedCategoryForRule] = [...updated[selectedCategoryForRule], kw];
                    }
                    setCategoryRules(updated);
                    saveCustomCategoryRules(updated);
                    setNewKeywordInput('');
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white font-bold text-xs hover:bg-slate-800"
                >
                  규칙 등록
                </button>
              </div>
            </div>

            {/* 등록된 규칙 목록 */}
            <div className="max-h-48 overflow-y-auto space-y-2 no-scrollbar pr-1">
              {Object.entries(categoryRules).map(([cat, keywords]) => (
                <div key={cat} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-black text-indigo-600 dark:text-indigo-400 mr-2">[{cat}]</span>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {keywords.map(kw => (
                        <span key={kw} className="px-2 py-0.5 rounded bg-white dark:bg-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600 flex items-center gap-1">
                          <span>{kw}</span>
                          <button
                            onClick={() => {
                              const updated = { ...categoryRules };
                              if (updated[cat]) {
                                updated[cat] = updated[cat].filter(k => k !== kw);
                                if (updated[cat].length === 0) delete updated[cat];
                              }
                              setCategoryRules(updated);
                              saveCustomCategoryRules(updated);
                            }}
                            className="text-slate-400 hover:text-red-500"
                          >
                            <X size={10} />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={() => setIsRuleModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
