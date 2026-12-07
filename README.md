# FulfillFlow ERP — Zero-Cost Serverless Fulfillment & Commerce Analytics

> **Public Architecture & Code Showcase**  
> Extracted and anonymized from a production fulfillment & e-commerce analytics ERP platform. All proprietary company datasets, internal scraping pipelines, API credentials, and private git history have been removed.

[![React](https://img.shields.io/badge/React-18.2-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-4.4-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Zustand](https://img.shields.io/badge/Zustand-5.0-443E38)](https://zustand-demo.pmnd.rs/)
[![Firebase](https://img.shields.io/badge/Firebase-Spark_Free_Tier-FFCA28?logo=firebase&logoColor=black)](https://firebase.google.com/)

---

## Overview

**FulfillFlow ERP** is a client-heavy, serverless ERP and commerce analytics frontend built to manage **multi-channel fulfillment (2P logistics centers + open-market channels)**, **FIFO batch inventory & settlement margins**, and **high-volume Excel settlement ingestion** — while remaining permanently within the **Firebase Spark (Free Tier)** quota (**50K reads / 20K writes per day**).

### Key Engineering Highlights

1. **Zero-Cost Serverless Scaling (Firebase Spark Free-Tier Architecture)**
   - **Chunked Batch Persistence**: High-volume Excel settlement records (10,000+ rows) are packed into **300–500 item chunk documents** (`chunk_0`, `chunk_1`, ...) using `writeBatch`, reducing Firestore write operations by **>95%** (`~25 writes` instead of `10,000`).
   - **3-Tier Local-First Cache**:
     - Tier 1: `Zustand` in-memory store (`src/hooks/useErpStore.js`)
     - Tier 2: `localStorage` core metadata hydration for instant initial paint (`<10ms`)
     - Tier 3: `IndexedDB` client vault (`src/utils/coupang2pParser.js`, `src/utils/openMarketParser.js`) storing 100,000+ settlement rows locally without hitting Firestore on tab switches.
   - **Lazy Domain Subscriptions**: Firestore `onSnapshot` listeners are lazily attached per domain group only when a user visits the corresponding module, preventing idle quota drain.

2. **FIFO Inventory & Hierarchical Settlement Engine (`src/utils/calculator.js`)**
   - Tracks batch-level inbound inventory (`calculateFifo`) with deterministic fallback and isolated return-hub routing (`CENTRAL_RETURN_HUB`).
   - Computes date-ranged SKU pricing (`priceHistory` + order snapshots), channel settlement fees, shipping costs, promotions (`src/utils/promotionScheme.js`), and per-order net margins.
   - Calculates hierarchical stock & storage cost attribution (`calculateHierarchicalInventory`).

3. **Client-Side Excel Ingestion & Deterministic Deduplication**
   - Uses `xlsx` directly in the browser memory — zero backend file-upload storage overhead.
   - Uses a strict deterministic composite key (`orderId + transactionType + skuId`) to prevent duplicate row imports while safely preserving offsetting cancellation transactions (`-amount`) alongside original settlements (`+amount`) and multi-SKU orders.

4. **Toss-Inspired Minimal UI & Mobile-First Responsiveness**
   - Clean `#3182f6` primary accent, `rounded-2xl` container cards, subtle `#e5e8eb` borders, dark mode support, and `ResponsiveTable` horizontal swipe wrappers (`src/components/ResponsiveTable.jsx`).
   - Role-Based Access Control (RBAC) with menu-level permission matrices (`src/pages/Admin.jsx`, `src/components/Sidebar.jsx`) and immutable audit logging (`src/utils/auditLogger.js`).

---

## Architecture Diagram

```mermaid
flowchart LR
    U[Browser / Client UI] --> Z[Zustand Store\nuseErpStore.js]
    U --> X[Client XLSX Parser\nxlsx.js]
    X --> D[Deterministic Deduplication\norderId + txType + skuId]
    D --> IDB[(IndexedDB\n100k+ Rows)]
    Z <--> LS[(localStorage\nCore Hydration)]
    D -->|300-500 Row Chunks\nwriteBatch| FS[(Firebase Firestore\nSpark Free Tier)]
    Z <-->|Lazy Subscriptions| FS
    U --> FIFO[FIFO & Margin Engine\ncalculator.js]
    FIFO --> R[2P / OpenMarket / Portfolio Reports]
```

---

## Project Structure

```text
fulfillment-erp-showcase/
├── docs/
│   └── ARCHITECTURE.md              # Deep dive: chunking, caching, FIFO, RBAC
├── src/
│   ├── components/
│   │   ├── Sidebar.jsx              # Folder-grouped RBAC navigation + mobile drawer
│   │   ├── ResponsiveTable.jsx      # Mobile-safe horizontal scroll table wrapper
│   │   ├── GlobalModal.jsx          # Unified CRUD modal for master & transaction entities
│   │   ├── Login.jsx                # Firebase Auth email/password + request onboarding
│   │   ├── EmailMigrationModal.jsx  # Legacy account -> verified email migration flow
│   │   └── VersionGateModal.jsx     # Remote min-version enforcement modal
│   ├── hooks/
│   │   └── useErpStore.js           # Zustand store with Local-First cache & lazy listeners
│   ├── pages/
│   │   ├── Dashboard.jsx            # Executive KPIs, notices & internal request tracker
│   │   ├── MonthlyReport.jsx        # Monthly revenue/margin aggregation
│   │   ├── MonthlyPlatformReport.jsx# Channel-by-channel monthly comparison
│   │   ├── Coupang2pReport.jsx      # 2P Coupang analytics, upload & category rules
│   │   ├── Naver2pReport.jsx        # 2P Naver fulfillment dashboard & detail table
│   │   ├── MarketReport.jsx         # Open-market multi-channel sales report + demo loader
│   │   ├── Orders.jsx               # Outbound/return order ledger & duplicate scanner
│   │   ├── Inventory.jsx            # Hierarchical batch stock & storage fee settlement
│   │   ├── Portfolio.jsx            # SVG revenue/margin trend charts & SKU turnover
│   │   ├── Fulfillment.jsx          # Fulfillment partner & cost master management
│   │   ├── Products.jsx             # SKU master & price history manager
│   │   ├── Promotions.jsx           # Campaign discount & fee rule manager
│   │   ├── PriceCalculator.jsx      # Unit margin & channel fee simulator
│   │   ├── History.jsx              # Unified inbound/outbound audit history
│   │   └── Admin.jsx                # RBAC permissions, request approvals & audit logs
│   ├── utils/
│   │   ├── calculator.js            # FIFO engine, price resolution, hierarchical stock
│   │   ├── coupang2pParser.js       # 2P Excel parser, IndexedDB vault, chunk sync
│   │   ├── openMarketParser.js      # Open-market parser, keyword category mapper
│   │   ├── promotionScheme.js       # Promotion rule evaluation engine
│   │   ├── auditLogger.js           # Local-first + Firestore audit trail logger
│   │   ├── exportExcel.js           # Client-side XLSX report exporter
│   │   ├── cjApi.js                 # Logistics standard API client wrapper
│   │   ├── oneDriveSyncService.js   # File System Access API local folder sync
│   │   └── autoSyncScheduler.js     # Scheduled 4AM incremental folder sync
│   ├── firebase.js                  # Env-configured Firebase initialization
│   └── App.jsx                      # Shell, global date filter, lazy route splitting
├── firestore.rules                  # Reference Firestore security rules
├── .env.example                     # Required environment variable template
└── package.json
```

---

## Quick Start (Local Showcase Setup)

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   Fill in your Firebase project credentials in `.env` (refer to `firestore.rules` for collection paths).

3. **Run development server / production build**
   ```bash
   npm run dev
   npm run build
   ```

---

## 🇰🇷 프로젝트 개요 (한국어 요약)

**FulfillFlow ERP**는 실무 풀필먼트(2P 물류센터 + 오픈마켓 다채널) 운영, 선입선출(FIFO) 원가/재고 정산, 대용량 엑셀 정산서 파싱 및 마진 분석을 통합 지원하는 **서버리스 ERP & 커머스 데이터 분석 플랫폼**의 공개 아키텍처 쇼케이스입니다.

- **무료 플랜 영구 운영 아키텍처**: 대용량 엑셀 데이터를 브라우저(`xlsx.js`)에서 직접 파싱하고 `300~500건` 단위의 **Chunk 문서**로 묶어 `writeBatch` 저장하며, `localStorage` + `IndexedDB` 기반 **Local-First 3단계 캐시**를 통해 Firestore 읽기/쓰기 쿼터를 극한으로 절감했습니다.
- **FIFO 재고 및 정산 엔진**: 입고 배치별 선입선출 차감, 반품 전용 허브 분리 입고, 일자별 단가 이력(`priceHistory`) 및 프로모션/보관료 정산을 클라이언트 단에서 실시간 연산합니다.
- **무결성 중복 차단**: `주문ID + 거래유형 + SKU ID` 복합 식별 키를 적용해 취소 상쇄 건(`-금액`)과 다품목 주문은 보존하면서 중복 업로드만 정확히 차단합니다.
- **보안 정제 안내**: 본 공개 저장소는 실무 시스템에서 민감 정보(Firebase 키, 사내 브랜드/직원 계정, 실재고 데이터, 내부 스크래퍼)를 완전히 제거·익명화한 쇼케이스 버전입니다.
