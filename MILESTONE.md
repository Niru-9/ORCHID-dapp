# Orchid milestone | 18 December 2026

Snapshot before adding Stellar DEX execution. This describes the local workspace, including uncommitted edits. It is not a production certification. See BACKEND_ROADMAP.md for the next phase.

## Run and review

From frontend/o with dependencies installed, use npm run model for the local sample wallet on 127.0.0.1:5174 or npm run dev -- --host 127.0.0.1 --port 5173 for the real wallet path. Use npm test and npm run build there. The last baseline passed 10 frontend tests and built with a large chunk warning. The sample model substitutes stores, balances and transaction history, blocks signing and shows the review banner. Do not use it as evidence of settlement.

## User journey

| Route | Delivered | Data boundary |
| --- | --- | --- |
| / and /app | Services, guide, FAQ, then separate wallet entry and transition | Public content, Stellar Wallets Kit in normal mode |
| /dashboard and /payment-hub | Balance, review, send, splits and batch payments | Wallet store, Horizon and browser history |
| /escrow and /arbitration | Create and manage agreements, deliveries, disputes, votes and arbiter registration | Soroban adapter plus backend resolution intents. Verify deployed methods before use |
| /lending, /credit-score and /liquidation | Supply, collateral, borrow, repay, fixed deposit UI, risk and repayment views | Pool adapter plus persisted browser state. Some calls lack matching local Rust exports. Displayed rates and scores require reconciliation |
| /overview and /activity | Allocation, lending position, network metrics and transactions | Local records, Stellar and API aggregates have different scopes |
| /markets | Eight assets, line and OHLC charts, saved stars and one-shot alerts | Kraken trades and DIA HTTP references are separate. Alerts poll every minute in a visible workspace, ignore quotes older than five minutes and persist per browser. No executable orders at this snapshot |
| /admin/monitor | Development diagnostics mode only | Separate from user navigation. This is not backend authorization |

## Service map

- frontend/o/src/App.jsx defines routes. Layout.jsx hosts navigation, refreshes, alerts and Sonner. Shared styling is in main.css and orchid.css. model.config.js is serve-only.
- frontend/o/src/store/wallet.js builds wallet-signed Stellar transactions. Check the network, Horizon, RPC, contract IDs and API base together. The API client defaults to a remote deployment. Use explicit local configuration for development.
- backend/index.js runs Express. backend/db.js uses Upstash Redis for wallet registration, transaction metrics and queued disbursements. backend/soroban.js reads escrow resolution. backend/disburse.js contains a separate custody payment path. Do not run payout or reset utilities for UI validation.
- The private Rust crates live under frontend/o/contracts/orchid_escrow and orchid_pool, both on soroban-sdk 20.5.0. They are ignored by Git. A fresh clone alone cannot reproduce them. Preserve them separately under controlled access. The README references an older orchid_core layout.
- Browser records, sample data, API metrics and the ledger are distinct. Confirm completion by network, transaction hash and successful operation. No mainnet readiness, return guarantee, deployment or reconciliation is implied.

## Handoff

Keep the existing changes uncommitted. Start with the DEX on testnet, compare the two deployed ABIs to the private source, and make one end-to-end test for each money flow before moving to release. Never copy signing material into documentation or frontend configuration.
