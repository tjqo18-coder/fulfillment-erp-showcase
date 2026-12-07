# Technical Architecture Deep Dive

## 1. Zero-Cost Serverless Persistence (Firebase Spark Strategy)

Standard CRUD apps write one Firestore document per imported spreadsheet row, quickly exhausting the **20,000 writes/day** and **50,000 reads/day** Spark free-tier limits. FulfillFlow ERP solves this through three complementary patterns:

### A. Chunked Batch Storage
- Settlement spreadsheets (typically 2,000–30,000 rows) are parsed in browser memory via `xlsx.js`.
- Records are serialized into chunks of **300–500 items** (`chunk_0`, `chunk_1`, ...) and committed via `writeBatch` alongside a lightweight metadata index document (`meta`).
- **Result**: Uploading 10,000 rows consumes ~25 writes instead of 10,000 writes.

### B. Multi-Tier Local-First Caching
1. **Zustand Store (`src/hooks/useErpStore.js`)**: Holds active domain state in memory.
2. **`localStorage` (`erp_store_local_cache_v2`)**: Hydrates core master data (`users`, `vendors`, `products`, `categories`, `costMaster`) synchronously on startup for instant UI rendering.
3. **`IndexedDB` (`src/utils/coupang2pParser.js`, `src/utils/openMarketParser.js`)**: Persists 100,000+ analytical settlement rows locally, avoiding `localStorage` 5MB limits and eliminating repeated cloud downloads across navigation.

### C. Lazy Domain Subscriptions
- `subscribeCore(user)` loads only lightweight master tables upon authentication.
- `subscribeLazy(user, activeTab)` attaches operational listeners (`inbounds`, `orders`, `promotions`, `erpRequests`) only once per session when the user actually navigates to a module requiring that domain.

---

## 2. Deterministic Deduplication Key Design

When merging incremental settlement spreadsheets, naive row hashing or including mutable fields causes either missed cancellations or false duplicates:

- **Composite Key**: `orderId + transactionType + skuId`
- **Excluded Fields**: Dates, quantities, settlement amounts, fees, and product titles are intentionally excluded.
- **Why**:
  - An `Order Settlement (+amount)` and `Order Cancellation (-amount)` share the same `orderId` and `skuId`, so differing `transactionType` preserves both rows so net revenue balances accurately.
  - Multi-line orders sharing an `orderId` remain distinct via `skuId`.

---

## 3. FIFO Inventory & Cost Attribution (`src/utils/calculator.js`)

1. **Return Isolation**: Return orders route directly into a dedicated `CENTRAL_RETURN_HUB` batch instead of mutating original vendor inbound batches.
2. **Scoped Batch Consumption**: Outbound orders deduct FIFO from batches matching `(productId, vendorId)` sorted ascending by inbound date, falling back to global SKU batches only when hub stock is depleted.
3. **Temporal Price Resolution**: `resolvePrice()` evaluates `priceHistory` date windows first, falls back to order-level price snapshots, and finally uses master defaults — guaranteeing historical margin reports never shift when current SKU prices change.

---

## 4. Role-Based Access Control (RBAC) & Audit Trail

- `src/pages/Admin.jsx` defines `AVAILABLE_PERMISSIONS` mapped 1:1 with `src/components/Sidebar.jsx` navigation items and `src/App.jsx` route guards.
- `src/App.jsx` continuously validates active session identity against verified user records and automatically revokes access or redirects if permissions are downgraded.
- `src/utils/auditLogger.js` records `CREATE`, `UPDATE`, `DELETE`, `UPLOAD`, `PERMISSION`, `LOGIN`, and `EXPORT` actions locally and to Firestore `audit_logs`.
