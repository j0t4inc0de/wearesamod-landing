# Graph Report - wearesamod-landing  (2026-12-08)

## Corpus Check
- 54 files · ~26,262 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 9 file(s) not represented in the graph (top: (none) 5, .example 1, .conf 1)

## Summary
- 410 nodes · 781 edges · 13 communities (11 shown, 2 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 14 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `16805d0e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.js
- PagoFacilAdmin.vue
- App.vue
- PagoFacil.vue
- staffDemo.js
- environment
- package.json
- Pago Fácil · guía de integración
- backend/package.json
- Backend de Pago Fácil
- TransferReviewQueue.vue

## God Nodes (most connected - your core abstractions)
1. `PaymentError` - 17 edges
2. `createApp()` - 14 edges
3. `chileToday()` - 14 edges
4. `currentDemoBill()` - 13 edges
5. `environment` - 13 edges
6. `createBillingService()` - 12 edges
7. `createTransferReportsRouter()` - 12 edges
8. `createStaffRouter()` - 12 edges
9. `readDemoStore()` - 12 edges
10. `vue` - 12 edges

## Surprising Connections (you probably didn't know these)
- `Arquitectura y persistencia` --references--> `createApp()`  [INFERRED]
  docs/backend-pago-facil.md → backend/src/app.js
- `latePolicy` --calls--> `standardLatePolicy()`  [EXTRACTED]
  src/components/PagoFacil.vue → src/payments/latePolicy.js
- `checkoutStatus()` --calls--> `PaymentError`  [EXTRACTED]
  src/payments/demo.js → src/payments/api.js
- `signIn()` --calls--> `PaymentError`  [EXTRACTED]
  src/payments/staffDemo.js → src/payments/api.js
- `startTestServer()` --calls--> `createApp()`  [EXTRACTED]
  backend/tests/api.test.js → backend/src/app.js

## Import Cycles
- None detected.

## Communities (13 total, 2 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.08
Nodes (42): createApp(), loadConfig(), openDatabase(), createAuthHelpers(), createSession(), destroySession(), readSession(), requireStaff() (+34 more)

### Community 1 - "PagoFacilAdmin.vue"
Cohesion: 0.06
Nodes (57): archiveConfirmation, billLabels, busy, changeClientStatus(), changeClientView(), checkingSession, clientErrors, clientForm (+49 more)

### Community 2 - "App.vue"
Cohesion: 0.05
Nodes (28): vue, isLoginPage, isPaymentPage, PagoFacilAdmin, founders, cases, chatContainer, chatInput (+20 more)

### Community 3 - "PagoFacil.vue"
Cohesion: 0.06
Nodes (46): bankTransfer, bill, busy, clearLookup(), clearTransferConfirmTimer(), consult(), copiedTransfer, copyTransferDetails() (+38 more)

### Community 4 - "staffDemo.js"
Cohesion: 0.13
Nodes (39): latePolicy, PaymentError, addCalendarDays(), chileCalendar, chileToday(), daysBetween(), monthlyDueDate(), checkoutStatus() (+31 more)

### Community 5 - "environment"
Cohesion: 0.06
Nodes (37): args, context, dockerfile, COOKIE_SECURE, DB_PATH, MERCADOPAGO_ACCESS_TOKEN, MERCADOPAGO_SANDBOX, PAGO_FACIL_N8N_WEBHOOK_KEY (+29 more)

### Community 6 - "package.json"
Cohesion: 0.11
Nodes (21): dependencies, vue@^3.5.34, devDependencies, autoprefixer@^10.5.0, postcss@^8.5.15, tailwindcss@^3.4.19, vite@^8.0.12, @vitejs/plugin-vue@^6.0.6 (+13 more)

### Community 7 - "Pago Fácil · guía de integración"
Cohesion: 0.07
Nodes (23): 1. Revisar el workflow publicado, 2. Configurar y desplegar el servidor, 3. Probar de punta a punta, Despliegue de Pago Fácil y n8n, Si no llega el correo, API que consume el frontend, Avisos de transferencia y aprobación manual, Notificación en n8n (+15 more)

### Community 8 - "backend/package.json"
Cohesion: 0.17
Nodes (12): dependencies, cors@^2.8.5, express@^4.21.2, name, private, scripts, dev, start (+4 more)

### Community 9 - "Backend de Pago Fácil"
Cohesion: 0.20
Nodes (9): Arquitectura y persistencia, Backend de Pago Fácil, Ejecución y pruebas, Endpoints, Panel interno (`/api/pago-facil/staff`), Públicos (`/api/pago-facil`), Reglas de negocio, Seguridad (+1 more)

### Community 13 - "TransferReviewQueue.vue"
Cohesion: 0.15
Nodes (15): busy, clp, confirm(), dateTime, emit, error, errorMessage(), labels (+7 more)

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vue` connect `App.vue` to `PagoFacilAdmin.vue`, `PagoFacil.vue`, `TransferReviewQueue.vue`, `package.json`?**
  _High betweenness centrality (0.122) - this node is a cross-community bridge._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.08121158911325724 - nodes in this community are weakly interconnected._
- **Why does `createApp()` connect `app.js` to `Backend de Pago Fácil`?**
  _High betweenness centrality (0.012) - this node is a cross-community bridge._
- **Should `PagoFacilAdmin.vue` be split into smaller, more focused modules?**
  _Cohesion score 0.06393442622950819 - nodes in this community are weakly interconnected._
- **Why does `validateTransfer()` connect `staffDemo.js` to `PagoFacilAdmin.vue`?**
  _High betweenness centrality (0.011) - this node is a cross-community bridge._
- **Should `App.vue` be split into smaller, more focused modules?**
  _Cohesion score 0.04846938775510204 - nodes in this community are weakly interconnected._
- **Should `PagoFacil.vue` be split into smaller, more focused modules?**
  _Cohesion score 0.06184012066365008 - nodes in this community are weakly interconnected._