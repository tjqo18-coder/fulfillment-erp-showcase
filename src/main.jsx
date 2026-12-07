import React from 'react'
import ReactDOM from 'react-dom/client'
import * as XLSX from 'xlsx'
import App from './App.jsx'
import './index.css'

// 글로벌 window.XLSX 바인딩 (컴포넌트 및 유틸리티 전역 호환성 보장)
if (typeof window !== 'undefined') {
  window.XLSX = XLSX;
}

// ── PWA 서비스 워커 자동 등록 및 실시간 업데이트 감지기 ──
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then((registration) => {
      // 10분마다 서버에 새 배포 버전이 있는지 백그라운드 체크
      setInterval(() => {
        registration.update().catch(() => {});
      }, 10 * 60 * 1000);

      // 새 버전이 발견되었을 때
      registration.addEventListener('updatefound', () => {
        const installingWorker = registration.installing;
        if (installingWorker) {
          installingWorker.addEventListener('statechange', () => {
            if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
              // 새 배포 버전 준비 완료 ➔ UI에 즉시 업데이트 토스트 전파!
              window.dispatchEvent(new CustomEvent('pwa_update_available'));
            }
          });
        }
      });
    }).catch((err) => {
      console.warn('PWA Service Worker registration skipped:', err);
    });
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
