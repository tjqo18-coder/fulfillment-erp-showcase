import React from 'react';
import { AlertTriangle, Download, RefreshCw, ShieldAlert, ExternalLink, CheckCircle } from 'lucide-react';
import { APP_VERSION } from '../version';

export default function VersionGateModal({ serverVersionConfig }) {
  if (!serverVersionConfig) return null;

  const minVersion = serverVersionConfig.minRequiredVersion || '1.4.0';
  const latestVersion = serverVersionConfig.latestVersion || minVersion;
  const updateNotice = serverVersionConfig.updateNotice || '보안 및 안정성 강화를 위해 최신 버전으로 업데이트해야 이용하실 수 있습니다.';
  const downloadUrl = serverVersionConfig.downloadUrl || 'https://demo.fulfillflow.example.com';

  const handleDownload = () => {
    if (window.electronAPI?.openExternal) {
      window.electronAPI.openExternal(downloadUrl);
    } else {
      window.open(downloadUrl, '_blank');
    }
  };

  return (
    <div className="fixed inset-0 z-[99999] bg-slate-950/85 backdrop-blur-xl flex items-center justify-center p-4 select-none">
      <div className="bg-white dark:bg-slate-900 border-2 border-rose-500/40 rounded-[2.5rem] p-8 md:p-10 max-w-lg w-full shadow-2xl relative overflow-hidden apple-modal-in">
        
        {/* 상단 앰비언트 글로우 */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-12 bg-rose-500/20 rounded-full blur-2xl pointer-events-none" />

        {/* 경고 아이콘 */}
        <div className="w-16 h-16 rounded-3xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/50 flex items-center justify-center mx-auto mb-6 text-rose-500 shadow-md">
          <ShieldAlert size={36} strokeWidth={2.5} />
        </div>

        {/* 타이틀 */}
        <div className="text-center mb-6">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400 mb-3 tracking-tight">
            <AlertTriangle size={12} /> 필수 업데이트 필요 (구버전 차단)
          </span>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            ERP PRO 최신 버전 안내
          </h2>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
            {updateNotice}
          </p>
        </div>

        {/* 버전 비교 카드 */}
        <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-700/80 mb-6 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-500 dark:text-slate-400">현재 내 실행 버전:</span>
            <span className="font-mono font-black text-rose-500 bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 rounded-lg border border-rose-200 dark:border-rose-900/30">
              v{window.electronAPI?.isDesktop ? (window.electronAPI?.appVersion || '1.0.0') : APP_VERSION} (지원 중단)
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-500 dark:text-slate-400">서버 최소 요구 버전:</span>
            <span className="font-mono font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-lg border border-emerald-200 dark:border-emerald-900/30 flex items-center gap-1">
              <CheckCircle size={12} /> v{minVersion} 이상
            </span>
          </div>
        </div>

        {/* 액션 버튼 */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleDownload}
            className="w-full h-12 rounded-2xl bg-gradient-to-r from-rose-500 via-red-500 to-rose-600 text-white font-black text-sm shadow-lg shadow-rose-500/25 hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download size={16} strokeWidth={2.5} />
            <span>최신 무설치 응용프로그램 다운로드</span>
            <ExternalLink size={14} className="opacity-70" />
          </button>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full h-10 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={12} />
            <span>업데이트 완료 후 새로고침 (다시 확인)</span>
          </button>
        </div>

        {/* 안내 문구 */}
        <p className="text-[11px] text-center text-slate-400 dark:text-slate-500 font-medium mt-4">
          구버전 파일(.exe)은 닫으시고 새로 다운로드받은 파일을 실행해 주세요.
        </p>

      </div>
    </div>
  );
}
