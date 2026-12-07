import React, { useState } from 'react';
import {
  LayoutDashboard, Database, ShoppingCart,
  Building2, ClipboardList, Tag, TrendingUp, History, ShieldCheck, LogOut, Calendar,
  Sparkles, BarChart3, Award, Video, Megaphone, Calculator, Download, Monitor, FileText, ShoppingBag, Store,
  Folder, FolderOpen, LayoutGrid, ChevronRight, ChevronDown,
  FileSpreadsheet, UploadCloud, Layers, Menu, X, Cpu, Workflow,
  Boxes, ArrowLeftRight, Package
} from 'lucide-react';

/* ── 1. 온라인 센터 메뉴 (폴더 카드 구조) ── */
const ONLINE_CENTER_MENUS = [
  {
    title: '온라인 실적 관리',
    badge: '실적',
    items: [
      { id: 'dashboard', name: '종합 대시보드', icon: <LayoutDashboard size={17} /> },
      { id: 'monthly_report', name: '월별 리포트', icon: <Calendar size={17} /> },
      { id: 'monthly_platform_report', name: '월별 플랫폼 리포트', icon: <Store size={17} /> }
    ]
  },
  {
    title: '2P 풀필먼트 네이버',
    badge: '네이버',
    items: [
      { id: 'naver_2p', name: '네이버 2P 실적 대시보드', icon: <BarChart3 size={17} /> },
      { id: 'naver_2p_detail', name: '네이버 2P 판매 상세 내역', icon: <FileSpreadsheet size={17} /> },
      { id: 'orders', name: '네이버 2P 주문/반품 등록', icon: <ShoppingCart size={17} /> },
      { id: 'inventory', name: '네이버 2P 입고/재고 관리', icon: <ClipboardList size={17} /> },
      { id: 'portfolio', name: '네이버 2P 포캐스트', icon: <TrendingUp size={17} /> },
      { id: 'fulfillment', name: '네이버 2P 풀필먼트 비용/계약', icon: <Building2 size={17} /> },
      { id: 'history', name: '네이버 2P 통합 판매 데이터', icon: <History size={17} /> }
    ]
  },
  {
    title: '2P 풀필먼트 쿠팡',
    badge: '쿠팡',
    items: [
      { id: 'coupang_2p', name: '쿠팡 2P 실적 대시보드', icon: <BarChart3 size={17} /> },
      { id: 'coupang_2p_detail', name: '쿠팡 2P 판매 상세 내역', icon: <FileSpreadsheet size={17} /> },
      { id: 'coupang_2p_upload', name: '쿠팡 2P 엑셀 업로드/관리', icon: <UploadCloud size={17} /> },
      { id: 'coupang_2p_category', name: '쿠팡 2P 카테고리 매핑', icon: <Layers size={17} /> }
    ]
  },
  {
    title: '오픈마켓 (일반 배송 관리)',
    badge: '일반배송',
    items: [
      { id: 'market_report', name: '오픈마켓 판매 보고서', icon: <ShoppingBag size={17} /> },
      { id: 'open_market_category', name: '카테고리 매핑 관리', icon: <Tag size={17} /> },
      { id: 'open_market_raw', name: '오픈마켓 로우 데이터', icon: <Database size={17} /> }
    ]
  },
  {
    title: '상품 & 가격 기획',
    badge: '기획',
    items: [
      { id: 'products', name: '상품 마스터', icon: <Database size={17} /> },
      { id: 'promotions', name: '프로모션 관리', icon: <Tag size={17} /> },
      { id: 'price_calculator', name: '제품 단가 계산기', icon: <Calculator size={17} /> },
    ]
  },
  {
    title: '시스템 관리',
    badge: '어드민',
    items: [
      { id: 'admin', name: '어드민 관리', icon: <ShieldCheck size={17} /> }
    ]
  }
];

/* ── 2. 데이터 센터 메뉴 (온라인 센터와 100% 동일한 깔끔한 폴더 카드 구조) ── */
const DATACENTER_MENUS = []

// 데이터 센터 탭 ID 목록
const ALL_DATACENTER_IDS = ['data_center_dashboard', ...DATACENTER_MENUS.flatMap(c => c.items.map(i => i.id))];

export default function Sidebar({ currentUserData, activeTab, setActiveTab, handleLogout, openModal }) {
  const [showAppDropdown, setShowAppDropdown] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  
  // ★ 사장님 요청: 기본적으로 모든 폴더는 항상 접혀있게 (빈 객체로 초기화)
  const [openFolders, setOpenFolders] = useState({});

  const [sidebarMode, setSidebarMode] = useState(
    ALL_DATACENTER_IDS.includes(activeTab) ? 'datacenter' : 'fulfillment'
  );

  if (!currentUserData) return null;

  const toggleFolder = (name) => {
    setOpenFolders(prev => ({ ...prev, [name]: !prev[name] }));
  };

  const hasPermission = (tabId) => {
    if (currentUserData?.id === 'admin' || currentUserData?.role === 'admin') return true;
    if (currentUserData?.permissions?.includes('all')) return true;
    if (tabId === 'workflow_map') return true; // 워크플로우 맵은 전체 사용자 편의를 위해 기본 허용
    if (tabId === 'data_center_dashboard') return true; // 데이터 종합 대시보드는 데이터센터 기본 홈 허용
    if (tabId === 'monthly_platform_report' && currentUserData?.permissions?.includes('monthly_report')) return true;
    if (tabId === 'portfolio' && (currentUserData?.permissions?.includes('portfolio') || currentUserData?.permissions?.includes('inventory'))) return true;
    if (tabId.startsWith('coupang_2p')) {
      return currentUserData?.permissions?.includes('coupang_2p') || currentUserData?.permissions?.includes(tabId);
    }
    if (tabId.startsWith('marketing_inventory')) {
      return currentUserData?.permissions?.includes('marketing_inventory') || currentUserData?.permissions?.includes(tabId);
    }
    return currentUserData?.permissions?.includes(tabId);
  };

  const switchMode = (mode) => {
    setSidebarMode(mode);
    if (mode === 'datacenter' && !ALL_DATACENTER_IDS.includes(activeTab)) {
      setActiveTab('data_center_dashboard');
    } else if (mode === 'fulfillment' && ALL_DATACENTER_IDS.includes(activeTab)) {
      setActiveTab('dashboard');
    }
  };

  const currentMenus = sidebarMode === 'fulfillment' ? ONLINE_CENTER_MENUS : DATACENTER_MENUS;
  const isDataCenter = sidebarMode === 'datacenter';

  // 폴더 카드 렌더링 헬퍼 (데스크톱 및 모바일 드로어 공용)
  const renderCategoryItem = (category, isMobile = false) => {
    const isCatOpen = Boolean(openFolders[category.title]);
    const visibleItems = category.items.filter(item => hasPermission(item.id));
    if (visibleItems.length === 0) return null;
    const hasActiveChild = visibleItems.some(it => it.id === activeTab);

    return (
      <div key={category.title} className="w-full">
        <div className={`rounded-2xl border transition-all duration-200 ${
          hasActiveChild
            ? 'border-[#3182f6]/40 bg-[#3182f6]/5 dark:border-[#3182f6]/30 dark:bg-[#3182f6]/10'
            : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/40 hover:border-slate-300 dark:hover:border-slate-700'
        } p-1.5 shadow-xs`}>
          
          {/* 폴더 헤더 버튼 */}
          <button
            onClick={() => toggleFolder(category.title)}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              hasActiveChild 
                ? 'text-[#3182f6] font-black' 
                : 'text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`transition-colors ${hasActiveChild ? 'text-[#3182f6]' : 'text-slate-400'}`}>
                {isCatOpen ? <FolderOpen size={16} /> : <Folder size={16} />}
              </div>
              <span className="text-[12.5px] whitespace-nowrap">{category.title}</span>
              {category.badge && (
                <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold shrink-0 ${
                  category.badge === '1P' || category.badge === '네이버' ? 'bg-[#e8f3ff] text-[#1b64da]' :
                  category.badge === '2P' || category.badge === '쿠팡' ? 'bg-orange-50 text-orange-600' :
                  category.badge === '실적' ? 'bg-indigo-50 text-indigo-600' :
                  category.badge === '일반배송' ? 'bg-emerald-50 text-emerald-600' :
                  category.badge === 'MKT' ? 'bg-rose-50 text-rose-600' :
                  category.badge === '재고' ? 'bg-blue-50 text-[#3182f6]' :
                  'bg-slate-200 text-slate-700'
                }`}>
                  {category.badge}
                </span>
              )}
            </div>

            <div className={`text-slate-400 transition-transform duration-200 ${isCatOpen ? 'rotate-90' : 'rotate-0'}`}>
              <ChevronRight size={14} />
            </div>
          </button>

          {/* 폴더 내부 아이템 목록 */}
          {isCatOpen && (
            <div className="flex flex-col space-y-0.5 mt-1.5 pl-2 border-l-2 border-slate-200 dark:border-slate-700 ml-3.5 py-1 animate-in fade-in slide-in-from-top-1 duration-150">
              {visibleItems.map(tab => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setActiveTab(tab.id);
                      if (isMobile) setIsMobileDrawerOpen(false);
                    }}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-xl transition-all duration-150 w-full text-left cursor-pointer ${
                      isActive
                        ? 'bg-[#3182f6] text-white shadow-sm font-black'
                        : 'text-[#4e5968] dark:text-gray-300 hover:bg-white dark:hover:bg-slate-800 font-medium'
                    }`}
                  >
                    <div className={`transition-transform ${isActive ? 'scale-105 text-white' : 'opacity-70 group-hover:opacity-100'}`}>
                      {tab.icon}
                    </div>
                    <span className="text-[12px] truncate">{tab.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <nav className="w-full md:w-80 bg-white dark:bg-slate-900 border-b md:border-b-0 md:border-r border-[#e5e8eb] dark:border-slate-800 p-3 md:p-5 flex flex-col shrink-0 md:h-full z-20 transition-all">

        {/* ── 모바일 전용 헤더 바 (md 미만 전용) ── */}
        <div className="flex md:hidden items-center justify-between w-full pb-2">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setIsMobileDrawerOpen(true)}
              className="p-2 rounded-xl bg-[#f2f4f6] dark:bg-slate-800 text-gray-700 dark:text-gray-200 active:scale-95 transition-all cursor-pointer shadow-2xs"
              aria-label="전체 메뉴 열기"
            >
              <Menu size={18} />
            </button>
            <div 
              onClick={() => {
                if (sidebarMode === 'datacenter') setActiveTab('data_center_dashboard');
                else setActiveTab('dashboard');
              }}
              className="flex items-center gap-2 cursor-pointer active:scale-95 transition-all"
            >
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#3182f6] to-[#5b9cf6] text-white flex items-center justify-center shadow-xs">
                {isDataCenter ? <BarChart3 size={16} /> : <Store size={16} />}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-black text-[#191f28] dark:text-white">FulfillFlow</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveTab('workflow_map');
                  }}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-black transition-all active:scale-95 ${
                    activeTab === 'workflow_map'
                      ? 'bg-[#3182f6] text-white'
                      : 'bg-blue-50 text-[#3182f6] dark:bg-blue-950 dark:text-blue-300 border border-blue-200/50'
                  }`}
                >
                  워크스테이션
                </button>
                <span className="text-[10px] font-bold text-[#8b95a1]">
                  {isDataCenter ? '데이터' : '온라인'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* 모바일 퀵 센터 전환 스위처 */}
            <div className="flex items-center bg-[#f2f4f6] dark:bg-slate-800 p-0.5 rounded-xl">
              <button
                onClick={() => switchMode('fulfillment')}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all ${
                  sidebarMode === 'fulfillment' ? 'bg-white dark:bg-slate-700 text-[#3182f6] shadow-xs' : 'text-gray-400'
                }`}
              >
                온라인
              </button>
              <button
                onClick={() => switchMode('datacenter')}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all ${
                  sidebarMode === 'datacenter' ? 'bg-white dark:bg-slate-700 text-[#3182f6] shadow-xs' : 'text-gray-400'
                }`}
              >
                데이터
              </button>
            </div>

            {/* 모바일 퀵 로그아웃 */}
            <button
              onClick={handleLogout}
              className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 active:scale-95 transition-all cursor-pointer"
              title="로그아웃"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>

        {/* ── 데스크탑 로고 + 모드 전환 (md 이상 전용) ── */}
        <div className="hidden md:block mb-5 shrink-0">
          {/* 로고 */}
          <div className="px-2 flex items-center justify-between tracking-tighter select-none mb-4">
            <div 
              onClick={() => {
                if (sidebarMode === 'datacenter') {
                  setActiveTab('data_center_dashboard');
                } else {
                  setActiveTab('dashboard');
                }
              }}
              className="flex items-center gap-3 cursor-pointer hover:opacity-80 transition-all active:scale-95 group"
              title={sidebarMode === 'datacenter' ? '데이터 센터로 이동' : '온라인 센터로 이동'}
            >
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#3182f6] to-[#5b9cf6] text-white flex items-center justify-center shadow-md shadow-[#3182f6]/20 group-hover:scale-105 transition-transform">
                {isDataCenter ? <BarChart3 size={20} /> : <Store size={20} />}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[17px] font-black tracking-tight text-[#191f28] dark:text-white">FulfillFlow</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveTab('workflow_map');
                    }}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-black transition-all active:scale-95 cursor-pointer shadow-xs ${
                      activeTab === 'workflow_map'
                        ? 'bg-[#3182f6] text-white shadow-blue-500/25 ring-2 ring-blue-300 dark:ring-blue-700'
                        : 'bg-gradient-to-r from-blue-50 to-indigo-50 hover:from-blue-100 hover:to-indigo-100 text-[#3182f6] dark:from-blue-950/70 dark:to-indigo-950/70 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/60'
                    }`}
                    title="통합 워크스테이션 캔버스 열기"
                  >
                    <Workflow size={12} />
                    <span>워크스테이션</span>
                  </button>
                </div>
                <p className="text-[11px] font-semibold text-[#8b95a1]">
                  {isDataCenter ? '데이터 센터' : '온라인 센터'}
                </p>
              </div>
            </div>
          </div>

          {/* ── [온라인 센터] vs [데이터 센터] 탭 스위처 ── */}
          <div className="flex bg-[#f2f4f6] dark:bg-slate-800 p-1 rounded-xl gap-1">
            <button
              onClick={() => switchMode('fulfillment')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all duration-200 ${
                sidebarMode === 'fulfillment'
                  ? 'bg-white dark:bg-slate-700 text-[#3182f6] dark:text-white shadow-sm font-black'
                  : 'text-[#8b95a1] hover:text-[#4e5968] dark:hover:text-gray-200'
              }`}
            >
              <Store size={14} />
              <span>온라인 센터</span>
            </button>
            <button
              onClick={() => switchMode('datacenter')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all duration-200 ${
                sidebarMode === 'datacenter'
                  ? 'bg-white dark:bg-slate-700 text-[#3182f6] dark:text-white shadow-sm font-black'
                  : 'text-[#8b95a1] hover:text-[#4e5968] dark:hover:text-gray-200'
              }`}
            >
              <BarChart3 size={14} />
              <span>데이터 센터</span>
            </button>
          </div>
        </div>

        {/* ── 모바일 전용 수평 퀵 스크롤 바 ── */}
        <div className="flex md:hidden flex-row gap-1.5 overflow-x-auto no-scrollbar py-1 w-full shrink-0">
          {isDataCenter && hasPermission('data_center_dashboard') && (
            <button
              onClick={() => setActiveTab('data_center_dashboard')}
              className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl transition-all whitespace-nowrap shrink-0 font-bold text-xs cursor-pointer ${
                activeTab === 'data_center_dashboard' 
                  ? 'bg-[#3182f6] text-white shadow-xs' 
                  : 'bg-[#f2f4f6] dark:bg-slate-800 text-[#4e5968] dark:text-gray-300'
              }`}
            >
              <LayoutDashboard size={14} />
              <span>데이터 종합 대시보드</span>
            </button>
          )}
          {currentMenus.flatMap(c => c.items)
            .filter(item => hasPermission(item.id))
            .map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl transition-all whitespace-nowrap shrink-0 font-bold text-xs ${
                  activeTab === tab.id 
                    ? 'bg-[#3182f6] text-white shadow-xs' 
                    : 'bg-[#f2f4f6] dark:bg-slate-800 text-[#4e5968] dark:text-gray-300'
                }`}
              >
                {tab.icon}
                <span>{tab.name}</span>
              </button>
            ))}
        </div>

        {/* ── 데스크톱 메뉴 리스트 (폴더 카드 구조) ── */}
        <div className="hidden md:flex flex-col flex-1 overflow-y-auto no-scrollbar shrink-0 space-y-2.5 pb-4">
          {isDataCenter && hasPermission('data_center_dashboard') && (
            <button
              onClick={() => setActiveTab('data_center_dashboard')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl transition-all cursor-pointer border active:scale-98 shadow-xs ${
                activeTab === 'data_center_dashboard'
                  ? 'bg-[#3182f6] text-white shadow-md shadow-blue-500/20 border-[#3182f6] font-black'
                  : 'bg-white dark:bg-slate-850 text-[#191f28] dark:text-slate-200 border-[#e5e8eb] dark:border-slate-800 hover:border-[#3182f6]/40 hover:bg-blue-50/40 dark:hover:bg-slate-800 font-bold'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div className={`p-1.5 rounded-xl ${activeTab === 'data_center_dashboard' ? 'bg-white/20 text-white' : 'bg-blue-50 dark:bg-blue-950 text-[#3182f6]'}`}>
                  <LayoutDashboard size={16} />
                </div>
                <span className="text-[13px] tracking-tight">데이터 종합 대시보드</span>
              </div>
              <span className={`text-[9px] px-1.5 py-0.5 rounded font-extrabold ${
                activeTab === 'data_center_dashboard' ? 'bg-white/20 text-white' : 'bg-blue-100 text-[#3182f6] dark:bg-blue-900/50'
              }`}>
                MAIN
              </span>
            </button>
          )}
          {currentMenus.map(category => renderCategoryItem(category, false))}
        </div>

        {/* ── 윈도우 공식 PWA 데스크탑 앱 설치/연동 UI ── */}
        <div className="hidden md:block mb-2 shrink-0">
          {(typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true || Boolean(window.electron))) ? (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-[#3182f6] text-[11px] font-bold border border-blue-200/50">
              <ShieldCheck size={15} className="shrink-0 text-[#3182f6]" />
              <span className="truncate">데스크탑 앱 모드 (자동 동기화)</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={async () => {
                const prompt = window.__pwaInstallPrompt;
                if (prompt) {
                  prompt.prompt();
                  await prompt.userChoice;
                } else {
                  alert('크롬 또는 엣지(Edge) 주소창 우측 상단의 [앱 설치] 아이콘(컴퓨터 모니터 모양)을 클릭하시면 윈도우 시작 줄 및 시작 메뉴에 0.1초 만에 공식 설치됩니다!');
                }
              }}
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#3182f6] hover:bg-[#2272eb] text-white font-bold text-xs transition-all active:scale-95 shadow-sm cursor-pointer border-0"
              title="윈도우 시작 줄 및 시작 메뉴에 정식 앱으로 1초 설치"
            >
              <div className="flex items-center gap-2">
                <Monitor size={15} />
                <span>시작 줄에 앱 설치</span>
              </div>
              <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded-md font-extrabold tracking-tight">1초 설치</span>
            </button>
          )}
        </div>

        {/* ── 데스크톱 하단 프로필 & 로그아웃 ── */}
        <div className="pt-3 border-t border-[#e5e8eb] dark:border-slate-800 shrink-0 hidden md:block">
          <div className="flex items-center justify-between px-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#f2f4f6] dark:bg-slate-800 flex items-center justify-center text-[#4e5968] dark:text-gray-300 font-bold text-xs">
                {(currentUserData?.name || 'U')[0]}
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-bold text-[#191f28] dark:text-white truncate max-w-[100px]">
                  {currentUserData?.name || '사용자'}
                </span>
                <span className="text-[10px] text-[#8b95a1]">
                  {currentUserData?.role === 'admin' ? '관리자' : currentUserData?.department || '담당자'}
                </span>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="p-1.5 rounded-lg text-[#8b95a1] hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-all cursor-pointer"
              title="로그아웃"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>

      </nav>

      {/* ── 모바일 전체화면 슬라이드 드로어 (Toss Minimal Style) ── */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-[200] md:hidden">
          {/* 반투명 배경 오버레이 */}
          <div 
            className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
            onClick={() => setIsMobileDrawerOpen(false)}
          />
          
          {/* 드로어 시트 본체 */}
          <div className="fixed inset-y-0 left-0 w-[84vw] max-w-[340px] bg-white dark:bg-slate-900 shadow-2xl flex flex-col p-4 sm:p-5 z-10 animate-in slide-in-from-left duration-250">
            {/* 드로어 상단: 로고 & 닫기 */}
            <div className="flex items-center justify-between pb-3.5 border-b border-[#e5e8eb] dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#3182f6] to-[#5b9cf6] text-white flex items-center justify-center shadow-xs">
                  {isDataCenter ? <BarChart3 size={18} /> : <Store size={18} />}
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-base font-black text-[#191f28] dark:text-white">FulfillFlow</span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('workflow_map');
                        setIsMobileDrawerOpen(false);
                      }}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-black transition-all ${
                        activeTab === 'workflow_map'
                          ? 'bg-[#3182f6] text-white'
                          : 'bg-blue-50 text-[#3182f6] dark:bg-blue-950 dark:text-blue-300 border border-blue-200/50'
                      }`}
                    >
                      워크스테이션
                    </button>
                  </div>
                  <p className="text-[11px] font-semibold text-[#8b95a1]">
                    {isDataCenter ? '데이터 센터' : '온라인 센터'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsMobileDrawerOpen(false)}
                className="p-2 rounded-xl text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-800 transition-all active:scale-95 cursor-pointer"
                title="메뉴 닫기"
              >
                <X size={20} />
              </button>
            </div>

            {/* 드로어 센터 전환 스위처 */}
            <div className="my-3 bg-[#f2f4f6] dark:bg-slate-800 p-1 rounded-xl flex gap-1 shrink-0">
              <button
                onClick={() => switchMode('fulfillment')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all duration-200 cursor-pointer ${
                  sidebarMode === 'fulfillment'
                    ? 'bg-white dark:bg-slate-700 text-[#3182f6] dark:text-white shadow-sm font-black'
                    : 'text-[#8b95a1]'
                }`}
              >
                <Store size={14} />
                <span>온라인 센터</span>
              </button>
              <button
                onClick={() => switchMode('datacenter')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all duration-200 cursor-pointer ${
                  sidebarMode === 'datacenter'
                    ? 'bg-white dark:bg-slate-700 text-[#3182f6] dark:text-white shadow-sm font-black'
                    : 'text-[#8b95a1]'
                }`}
              >
                <BarChart3 size={14} />
                <span>데이터 센터</span>
              </button>
            </div>

            {/* 드로어 카테고리 폴더 리스트 (스크롤) */}
            <div className="flex-1 overflow-y-auto custom-scrollbar space-y-2.5 pr-1 py-1">
              {isDataCenter && hasPermission('data_center_dashboard') && (
                <button
                  onClick={() => {
                    setActiveTab('data_center_dashboard');
                    setIsMobileDrawerOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl transition-all cursor-pointer border active:scale-98 shadow-xs ${
                    activeTab === 'data_center_dashboard'
                      ? 'bg-[#3182f6] text-white shadow-md shadow-blue-500/20 border-[#3182f6] font-black'
                      : 'bg-white dark:bg-slate-850 text-[#191f28] dark:text-slate-200 border-[#e5e8eb] dark:border-slate-800 hover:border-[#3182f6]/40 hover:bg-blue-50/40 dark:hover:bg-slate-800 font-bold'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`p-1.5 rounded-xl ${activeTab === 'data_center_dashboard' ? 'bg-white/20 text-white' : 'bg-blue-50 dark:bg-blue-950 text-[#3182f6]'}`}>
                      <LayoutDashboard size={16} />
                    </div>
                    <span className="text-[13px] tracking-tight">데이터 종합 대시보드</span>
                  </div>
                  <span className={`text-[9px] px-1.5 py-0.5 rounded font-extrabold ${
                    activeTab === 'data_center_dashboard' ? 'bg-white/20 text-white' : 'bg-blue-100 text-[#3182f6] dark:bg-blue-900/50'
                  }`}>
                    MAIN
                  </span>
                </button>
              )}
              {currentMenus.map(category => renderCategoryItem(category, true))}
            </div>

            {/* 드로어 하단 사용자 정보 & 로그아웃 */}
            <div className="pt-3 border-t border-[#e5e8eb] dark:border-slate-800 shrink-0 mt-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-[#f2f4f6] dark:bg-slate-800 flex items-center justify-center text-[#4e5968] dark:text-gray-300 font-bold text-xs">
                    {(currentUserData?.name || 'U')[0]}
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-bold text-[#191f28] dark:text-white truncate max-w-[120px]">
                      {currentUserData?.name || '사용자'}
                    </span>
                    <span className="text-[10px] text-[#8b95a1]">
                      {currentUserData?.role === 'admin' ? '관리자' : currentUserData?.department || '담당자'}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setIsMobileDrawerOpen(false);
                    handleLogout();
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-red-500 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 transition-all active:scale-95 cursor-pointer"
                >
                  <LogOut size={14} />
                  <span>로그아웃</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
