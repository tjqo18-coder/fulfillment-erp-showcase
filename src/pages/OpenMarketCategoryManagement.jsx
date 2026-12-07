import React, { useState, useMemo, useEffect } from 'react';
import ResponsiveTable from '../components/ResponsiveTable';
import {
  Tag, Box, Settings, Plus, X, Search, Zap, CheckCircle2, RefreshCw, BarChart3, AlertTriangle, Layers, ChevronRight
} from 'lucide-react';
import {
  cleanProductName,
  categorizeProduct,
  getCustomCategoryList,
  addCustomCategory,
  deleteCustomCategory,
  getCustomCategoryRules,
  saveCustomCategoryRules,
  getSavedOpenMarketData,
  saveOpenMarketData,
  getCustomProductMappings,
  saveCustomProductMappings
} from '../utils/openMarketParser';

export default function OpenMarketCategoryManagement() {
  const savedData = useMemo(() => getSavedOpenMarketData(), []);
  const [loadedRecords, setLoadedRecords] = useState(() => savedData?.records || []);
  const [fileNames, setFileNames] = useState(() => savedData?.fileNames || []);

  // 사용자 정의 카테고리 목록 상태
  const [categoryList, setCategoryList] = useState(() => getCustomCategoryList());
  const [newCategoryNameInput, setNewCategoryNameInput] = useState('');

  // 1:1 제품 개별 매핑 상태
  const [productMappings, setProductMappings] = useState(() => getCustomProductMappings());

  // 키워드 규칙 상태
  const [categoryRules, setCategoryRules] = useState(() => getCustomCategoryRules());
  const [selectedCategoryForRule, setSelectedCategoryForRule] = useState('파워서플라이');
  const [newKeywordInput, setNewKeywordInput] = useState('');

  // 활성 내부 탭: 'master' (중복 없는 1:1 제품 관리), 'rules' (카테고리 생성 및 키워드 규칙), 'analytics' (카테고리별 매출 현황)
  const [activeTab, setActiveTab] = useState('master');

  // 검색 및 필터 상태
  const [masterCategoryFilter, setMasterCategoryFilter] = useState('ALL');
  const [masterSearchTerm, setMasterSearchTerm] = useState('');

  // 퀵 매핑 팝업 target
  const [quickMapTarget, setQuickMapTarget] = useState(null);

  // 동적 카테고리 목록
  const dynamicCategories = useMemo(() => {
    return categoryList.map(c => ({ id: c, name: c }));
  }, [categoryList]);

  // 클라우드 동기화 및 규칙/매핑 즉시 수신 (새로고침 없이 0.01초 실시간 반영)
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

    // 1. 매핑 상태 업데이트 및 저장 (로컬 + 클라우드)
    const updatedMappings = { ...productMappings, [trimmedName]: targetCategory };
    setProductMappings(updatedMappings);
    saveCustomProductMappings(updatedMappings);

    // 2. 현재 로드된 레코드들의 카테고리 100% 즉시 변경 반영
    setLoadedRecords(prevRecords => {
      const updated = prevRecords.map(r => ({
        ...r,
        category: categorizeProduct(r.productName, categoryRules, updatedMappings)
      }));
      saveOpenMarketData(fileNames, updated);
      return updated;
    });

    setQuickMapTarget(null);
  };

  // ⚡ [유사 제품명 통일 & 카테고리 일괄 매칭 핸들러]
  const handleStandardizeAndAutoCategorize = () => {
    if (loadedRecords.length === 0) {
      alert("분류할 오픈마켓 데이터가 없습니다.");
      return;
    }
    const rules = getCustomCategoryRules();
    const mappings = getCustomProductMappings();

    let unifiedCount = 0;
    const updatedRecords = loadedRecords.map(r => {
      const cleaned = cleanProductName(r.productName, r.buyerName) || r.productName;
      if (cleaned !== r.productName) unifiedCount++;
      const cat = categorizeProduct(cleaned, rules, mappings);
      return {
        ...r,
        productName: cleaned,
        category: cat
      };
    });

    saveOpenMarketData(fileNames, updatedRecords);
    setLoadedRecords(updatedRecords);
    alert(`⚡ 일괄 통일 및 매칭 완료!\n\n1. 쪼개진 제품명들이 하나의 표준 대표명으로 통합되었습니다.\n2. '고객센터발송' 건은 [주변기기기타]로 분류되었습니다.\n3. '리퍼/리퍼비시' 건은 [리퍼비시]로 분류되었습니다.\n4. 그 외 주력 제품들은 인터넷 규격에 맞춘 각 카테고리로 자동 매칭되었습니다.`);
  };

  // 새 카테고리 추가
  const handleAddNewCategory = (name) => {
    if (!name || !name.trim()) return;
    const updated = addCustomCategory(name.trim());
    setCategoryList(updated);
    setSelectedCategoryForRule(name.trim());
    setNewCategoryNameInput('');
  };

  // 카테고리 삭제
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

  // 키워드 규칙 추가
  const handleAddKeywordRule = (catName, keyword) => {
    if (!keyword || !keyword.trim()) return;
    const kw = keyword.trim();
    const updated = { ...categoryRules };
    if (!updated[catName]) updated[catName] = [];
    if (!updated[catName].includes(kw)) {
      updated[catName] = [...updated[catName], kw];
    }
    setCategoryRules(updated);
    saveCustomCategoryRules(updated);
    setNewKeywordInput('');

    // 레코드 실시간 전체 재분류 및 저장
    setLoadedRecords(prev => {
      const updatedRecs = prev.map(r => ({
        ...r,
        category: categorizeProduct(r.productName, updated, productMappings)
      }));
      saveOpenMarketData(fileNames, updatedRecs);
      return updatedRecs;
    });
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

    // 레코드 실시간 전체 재분류 및 저장
    setLoadedRecords(prev => {
      const updatedRecs = prev.map(r => ({
        ...r,
        category: categorizeProduct(r.productName, updated, productMappings)
      }));
      saveOpenMarketData(fileNames, updatedRecs);
      return updatedRecs;
    });
  };

  // 중복 없는 전체 제품 목록 마스터 산출 (실시간 키워드 매칭 반응 반영)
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

  // 카테고리별 실적 통계
  const categoryStats = useMemo(() => {
    const stats = {};
    dynamicCategories.forEach(c => {
      stats[c.id] = { name: c.name, amount: 0, settlementAmount: 0, quantity: 0, count: 0 };
    });

    loadedRecords.forEach(r => {
      const cat = r.category || '주변기기기타';
      if (!stats[cat]) {
        stats[cat] = { name: cat, amount: 0, settlementAmount: 0, quantity: 0, count: 0 };
      }
      stats[cat].amount += (r.amount || 0);
      stats[cat].settlementAmount += (r.settlementAmount || r.amount || 0);
      stats[cat].quantity += (r.quantity || 1);
      stats[cat].count += 1;
    });

    const totalRevenue = Object.values(stats).reduce((a, b) => a + b.amount, 0);

    return { stats, totalRevenue };
  }, [loadedRecords, dynamicCategories]);

  // 미매칭 제품 (주변기기기타)
  const unmappedCount = useMemo(() => {
    return uniqueProductsMasterList.filter(p => p.category === '주변기기기타').length;
  }, [uniqueProductsMasterList]);

  const formatKrw = (val) => new Intl.NumberFormat('ko-KR', { style: 'currency', currency: 'KRW' }).format(val || 0);

  return (
    <div className="space-y-6 pb-20 max-w-7xl mx-auto font-sans">
      
      {/* ── 1. 헤더 ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 text-white p-6 md:p-8 rounded-2xl shadow-xl border border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-amber-400 mb-1">
            <Tag size={20} />
            <span className="text-xs font-black tracking-widest uppercase">Category & Product Master Hub</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">
            오픈마켓 카테고리 & 제품 통합 관리 마스터
          </h1>
          <p className="text-xs text-slate-400 font-medium mt-1">
            중복 없이 정제된 개별 제품별 카테고리 1:1 매핑, 새 카테고리 생성, 자동 분류 키워드 규칙을 통합 제어합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleStandardizeAndAutoCategorize}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs shadow-lg active:scale-95 transition-all"
            title="유사하게 쪼개진 제품명들을 대표 표준명으로 묶고 카테고리를 자동 매칭합니다"
          >
            <Zap size={15} className="fill-slate-950" />
            <span>유사 제품명 통일 & 카테고리 일괄 매칭</span>
          </button>

          <div className="px-3.5 py-2 rounded-xl bg-slate-800 text-indigo-300 border border-slate-700 text-xs font-bold font-mono">
            {uniqueProductsMasterList.length}개 제품 관리 중
          </div>
          {unmappedCount > 0 && (
            <div className="px-3.5 py-2 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-bold flex items-center gap-1.5">
              <AlertTriangle size={14} />
              <span>미매칭 {unmappedCount}종</span>
            </div>
          )}
        </div>
      </div>

      {/* ── 2. 메인 탭 네비게이션 ── */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          onClick={() => setActiveTab('master')}
          className={`px-5 py-2.5 rounded-2xl text-xs font-black transition-all flex items-center gap-2 ${
            activeTab === 'master' ? 'bg-[#3182f6] text-white shadow-lg shadow-indigo-600/30' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-100 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <Box size={16} />
          <span>📦 중복 없는 제품 1:1 카테고리 매핑 ({uniqueProductsMasterList.length}종)</span>
        </button>

        <button
          onClick={() => setActiveTab('rules')}
          className={`px-5 py-2.5 rounded-2xl text-xs font-black transition-all flex items-center gap-2 ${
            activeTab === 'rules' ? 'bg-slate-900 text-white shadow-lg shadow-slate-900/30' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-100 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <Settings size={16} className="text-amber-400" />
          <span>⚙️ 카테고리 생성 & 키워드 규칙 센터 ({dynamicCategories.length}개 분류)</span>
        </button>

        <button
          onClick={() => setActiveTab('analytics')}
          className={`px-5 py-2.5 rounded-2xl text-xs font-black transition-all flex items-center gap-2 ${
            activeTab === 'analytics' ? 'bg-[#3182f6] text-white shadow-lg shadow-indigo-600/30' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-100 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <BarChart3 size={16} />
          <span>📊 카테고리별 매출 실적 분석</span>
        </button>
      </div>

      {/* ── 탭 1: 📦 중복 없는 전체 제품별 카테고리 1:1 고정 지정 마스터 ── */}
      {activeTab === 'master' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Box size={18} className="text-[#3182f6]" />
                <span>중복 없는 제품별 카테고리 1:1 전용 관리 센터</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                수집된 전체 개별 제품이 중복 없이 1개씩 표시됩니다. 카테고리를 선택하면 1:1로 즉시 고정 매핑됩니다.
              </p>
            </div>

            {/* 필터 및 검색 */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={masterCategoryFilter}
                onChange={e => setMasterCategoryFilter(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border-0 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                <option value="ALL">전체 카테고리 보기 ({dynamicCategories.length}종)</option>
                {dynamicCategories.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>

              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="제품명으로 정밀 검색..."
                  value={masterSearchTerm}
                  onChange={e => setMasterSearchTerm(e.target.value)}
                  className="pl-9 pr-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border-0 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none w-60"
                />
              </div>
            </div>
          </div>

          <div className="max-h-[600px] overflow-auto rounded-2xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 font-bold sticky top-0 z-20">
                <tr>
                  <th className="p-3 min-w-[280px]">중복 없는 고유 제품명</th>
                  <th className="p-3 text-center whitespace-nowrap">현재 지정 카테고리</th>
                  <th className="p-3 text-center whitespace-nowrap">매칭 상태</th>
                  <th className="p-3 text-right whitespace-nowrap">발생 건수 (수량)</th>
                  <th className="p-3 text-right whitespace-nowrap">누적 결제 매출액</th>
                  <th className="p-3 text-center min-w-[220px]">1클릭 카테고리 즉시 변경</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                {uniqueProductsMasterList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-10 text-center text-slate-400 font-bold">
                      선택하신 필터 조건에 해당하는 제품이 없습니다.
                    </td>
                  </tr>
                ) : (
                  uniqueProductsMasterList.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="p-3 font-bold text-slate-900 dark:text-slate-100 max-w-md truncate" title={item.productName}>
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

      {/* ── 탭 2: ⚙️ 카테고리 생성 & 키워드 자동 분류 규칙 센터 ── */}
      {activeTab === 'rules' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Settings size={18} className="text-amber-500" />
                <span>카테고리 생성 & 키워드 자동 분류 규칙 센터</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                새 카테고리를 만들고 자동 키워드를 등록하면 모든 오픈마켓 데이터가 실시간 재분류됩니다.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* 새 카테고리 추가 */}
            <div className="p-5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50 space-y-4">
              <label className="text-sm font-black text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                <Plus size={16} className="text-[#3182f6]" />
                <span>1. 원하는 새 카테고리 추가하기</span>
              </label>

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="예: 모니터, 완제품PC, 게이밍체어, 조명기기"
                  value={newCategoryNameInput}
                  onChange={e => setNewCategoryNameInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleAddNewCategory(newCategoryNameInput); }}
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 text-xs font-bold focus:outline-none"
                />
                <button
                  onClick={() => handleAddNewCategory(newCategoryNameInput)}
                  className="px-4 py-2.5 rounded-xl bg-[#3182f6] text-white font-bold text-xs hover:bg-indigo-700 shadow-sm"
                >
                  카테고리 생성
                </button>
              </div>

              <div className="space-y-1.5 pt-2">
                <span className="text-xs font-bold text-slate-500 block">현재 등록된 전체 카테고리 목록 ({dynamicCategories.length}개):</span>
                <div className="flex flex-wrap gap-1.5 max-h-56 overflow-y-auto">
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

            {/* 키워드 규칙 등록 */}
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-4">
              <label className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Zap size={16} className="text-amber-500" />
                <span>2. 카테고리별 자동 매핑 키워드 규칙 등록</span>
              </label>

              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={selectedCategoryForRule}
                  onChange={e => setSelectedCategoryForRule(e.target.value)}
                  className="px-3 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold focus:outline-none min-w-[140px]"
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
                  className="flex-1 px-3 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold focus:outline-none"
                />

                <button
                  onClick={() => handleAddKeywordRule(selectedCategoryForRule, newKeywordInput)}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-700 text-white font-bold text-xs hover:bg-slate-800"
                >
                  규칙 등록
                </button>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {Object.entries(categoryRules).length === 0 ? (
                  <div className="text-center py-8 text-xs text-slate-400 font-bold">
                    등록된 커스텀 키워드 규칙이 없습니다.
                  </div>
                ) : (
                  Object.entries(categoryRules).map(([cat, keywords]) => (
                    <div key={cat} className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                      <div className="font-black text-[#3182f6] dark:text-indigo-400">[{cat}]</div>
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
        </div>
      )}

      {/* ── 탭 3: 📊 카테고리별 매출 실적 현황 ── */}
      {activeTab === 'analytics' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-4">
          <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 size={18} className="text-[#3182f6]" />
            <span>카테고리별 누적 매출 성과 현황</span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {Object.values(categoryStats.stats).map(cat => {
              const pct = categoryStats.totalRevenue > 0 ? ((cat.amount / categoryStats.totalRevenue) * 100).toFixed(1) : 0;
              const setRatio = cat.amount > 0 ? ((cat.settlementAmount / cat.amount) * 100).toFixed(1) : 0;

              return (
                <div key={cat.name} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2.5">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-xs font-bold text-slate-400">{cat.name}</div>
                      <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                        {formatKrw(cat.amount)}
                      </div>
                      <div className="text-xs text-slate-500 font-semibold mt-0.5">
                        정산가 {formatKrw(cat.settlementAmount)} ({setRatio}%)
                      </div>
                    </div>
                    <span className="text-base font-black text-[#3182f6] dark:text-indigo-400">{pct}%</span>
                  </div>

                  <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                    <div className="h-full bg-[#3182f6] rounded-full" style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

    </div>
  );
}
