# Orchid backend and contract roadmap

18 December 2026 · Testnet · Read alongside [the milestone snapshot](MILESTONE.md).

## 19 December · Active Stellar Testnet pilot

See [active contract IDs and release steps](TESTNET_RELEASE.md). Local configuration uses the administrator deployment. Direct Circle USDC collateral is enabled. Cross-chain functionality is removed. The health-targeting liquidation build passed 21 local tests and awaits isolated testing and independent review.

## Earlier isolated release

Read [the deployment runbook and transaction evidence](TESTNET_RELEASE.md) first. The four-contract test passed at ledger 6317363 with Circle USDC collateral, XLM borrowing, a Reflector feed, bonded arbitration, two repayments and full withdrawal. The worker observed an active healthy loan and removed it after settlement. A separate controlled liquidation settled at ledger 6317589. The CLI keeper signing loop, browser wallet verification, legacy migration and independent review remain open. Use separate testnet instances and keep production on hold.

## Earlier release decision

Keep the current testnet IDs available for existing positions. Build the next version alongside them. The local pool lacks the deployed fixed-deposit functions, and the current escrow deployment lacks the resolution interface used by the newer client. Replacing either contract today would leave some UI workflows without their required methods. No migration or redeployment has taken place.

**Hold redeployment.** The deployed pool balanced at one ledger. In a local replay of its archived WASM, a full repayment and withdrawal still left 100 XLM recorded against an empty token balance. The candidate reached zero. Keep new lending writes off the archived pool during validation. Preserve settlement access and do not import unfunded stake records.

### Funded Stellar Testnet checkpoint

- Fresh faucet wallets exercised the deployed named-panel escrow. Escrow 1 locked 1 XLM. Two of three arbiters voted for release. The backend verified the [finalization receipt](https://stellar.expert/explorer/testnet/tx/63abd7d76f5eb17d2df7eb392cbbc01162808f174c3340467ef8edcfb8907401) at ledger 6316956. The seller received 0.99 XLM, the fee was 0.01 XLM and the separate 0.1 XLM filing payment remained in escrow. The creation transaction cost 8.6299124 test XLM including restoration. Recheck restoration costs before requesting signatures. The funded script in backend/tests/live-testnet.js performs real testnet writes with --funded-testnet.
- At ledger 6317012, backend/tests/reconcile-testnet.js matched indexed position keys against one RPC snapshot. Held 13 XLM = 4 supplied minus 1 outstanding principal plus 10 collateral. Four LP shares, one active loan, zero term deposits, zero fees and zero unexplained balance. Repeat with complete position history before migration.
- Only simulated supply and collateral deposits with the funded wallet. Supply used 4,606,284 instructions, 24,864 read bytes and 25,116 write bytes. Protocol 30 limits observed were 400 million instructions, 40 MiB memory, 200,000 read bytes and 132,096 write bytes. The local budget case measured 19,946,044 instructions and 4,585,025 memory bytes for a five-member dispute. These are samples. Repeat [network simulations](https://developers.stellar.org/docs/build/guides/transactions/simulateTransaction-Deep-Dive) on the new WASMs, including restoration and long loan histories. Credit reads currently scale with lifetime loan count.
- Outstanding live checks include browser signing, refund, stake withdrawal, late credit penalties and partial and full liquidation. No Arbitrum chain integration was identified.

### Candidate lending terms for review

The following parameters are provisional. A score starts at 650 and stays between 300 and 800. Each loan contributes one outcome, +10 for timely payoff on terms of at least seven days, −40 overdue, −80 from seven days overdue, or −100 for liquidation. Overdue debt or a score below 400 blocks new borrowing. Late principal accrues an additional 10 annual percentage points for the first week and 15 thereafter.

The optional two-asset market uses seven-decimal assets. With the same asset on both sides a USD price change cancels out. Proposed limits are 66% origination LTV, 75% liquidation threshold and 90% utilization. A liquidator supplies debt tokens and receives collateral with a risk-based bonus. Partial settlement covers up to half the debt before default. After seven overdue days full settlement is eligible. This requires an active caller. Reflector and a USDC-specific UI are implemented. Verify keeper execution, liquidity and shortfall handling before launch. Require fresh storage for the new loan layout.

- [Aave liquidations](https://aave.com/help/borrowing/liquidations) inform the health threshold and third-party repayment model. Orchid's late charges and credit rules are independent product proposals.
- [Compound rates](https://docs.compound.finance/interest-rates/) explain pool utilization. Check supplier returns against actual interest collected and reserves. Avoid a promised minimum yield.
- [Ethereum pooled staking](https://ethereum.org/staking/pools/) involves validator rewards. Orchid arbiter stake is a dispute bond. Keep it separate from lender funds. [Uniswap liquidity mining](https://developers.uniswap.org/docs/protocols/v3/concepts/liquidity-mining) uses explicit incentives. Defer farming until rewards have a funded budget, expiry and claim accounting.
- Follow [Stellar integer arithmetic guidance](https://developers.stellar.org/docs/learn/fundamentals/contract-development/types/integer-arithmetic). Keep release overflow checks enabled and verify rounding, authorization, rollback and asset conservation with each release.

### Wallet ownership and resolution receipts

- POST /api/auth/challenge issues a two-minute, single-use challenge scoped to origin, Stellar Testnet, contract, wallet, action and escrow ID for intents. POST /api/users/register and POST /api/intent/:escrow_id require a [SEP-53 signature](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0053.md). A failed advisory message does not authorize an intent or prevent a separate on-chain transaction.
- POST /api/intent/:escrow_id/executed accepts caller and tx_hash. The server reads [getTransaction](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getTransaction), verifies the testnet hash, success, single direct invocation, operation source, escrow arguments, event and final status. The original methods are finalize and force_finalize. The candidate uses resolve_dispute and requires caller authorization. Any relayer can submit a receipt, but only the verified operator is credited. RPC unavailability returns 503, missing history returns 202 and mismatched evidence returns 422.
- Redis credits each testnet contract and escrow once. Twelve concurrent reports in the emulator resulted in one credit and one bond release. Verify against isolated Upstash before rollout. The production API and existing frontend are separate deployments. Update both together with matching contract IDs, API origins and testnet configuration.
- Both finalize and resolve_dispute have verified testnet receipts. Exercise browser message signing. Check pending receipt recovery beyond RPC retention. Wallet proof here covers registration and dispute intent. The generic transaction history endpoint still needs ledger verification.

### Local integration checkpoint

From the repository root run the following checks.

```powershell
node --test backend/tests/routes.test.js backend/tests/proofs.test.js
uv run --with "fakeredis[lua]" python backend/tests/credit.py
./frontend/o/contracts/test-suite.ps1
npm.cmd --prefix frontend/o test
npm.cmd --prefix frontend/o run build
```

The local run passed 11 backend tests, 29 frontend tests and 20 Soroban tests. Two Soroban cases characterize archived contracts, including the known pool discrepancy. The other 18 exercise the candidates. The four candidate WASMs share a Soroban SDK 20.5 host per case. The harness uses mocked successful authorizations, explicit missing-authorization tests and a dedicated budget case alongside unrestricted functional cases. The Rust source and harness are private and ignored by Git.

The candidate now requires the resolver’s authorization and tests majority release, refunds, slashing, cooldown and custody. The pool tests cover borrowing limits, collateral, healthy liquidation rejection, successful partial liquidation, repayment, withdrawals and minute-by-minute interest accrual. The candidate uses a higher precision index, checkpoints interest and penalties at principal changes, and rounds burned LP shares up. Its loan layout and index scale changed. Use a fresh deployment with a migration plan. Do not reuse old loan storage. Test candidate network budgets, multiple outstanding assignments, overdue loans, storage expiry and restoration before release.

## Reconciliation checkpoint

The two IDs in the table below were fetched from Stellar Testnet. With Rust 1.94.0, locked dependencies and Stellar CLI 26.0.0, both reconstructed binaries matched the downloaded files byte for byte. The public interfaces matched as well. Unsigned RPC simulations returned a numeric escrow count and a pool state object.

| Deployment | Recovered source under frontend/o/contracts/baseline | Build details and SHA-256 |
| --- | --- | --- |
| Escrow | orchid_escrow at eeecbc0 | wasm32-unknown-unknown release, cdf25d8ae2cb8b36d6702482a952777294745ad7c747b9bb542bd705a63393c3 |
| Pool | orchid_pool at db64253 | wasm32-unknown-unknown release with Stellar optimization, ff0ce6d05bed7c61ad453bdbb57b099f3d5155d8d6ca05a7a1e0e718e4d3ac62 |

The current escrow client encodes named panels and distinguishes majority finalization from the separate deadline refund. The active deployment records registration without a stake transfer. Its dispute page omits reward, staking and withdrawal workflows. The current pool keeps its term deposit and maturity claim methods. The UI must continue identifying positions by deployment during migration.

The development suite now builds four WASMs for wasm32v1-none. The pool calls orchid_rates_policy for interest rates and liquidation bonuses. Escrow calls orchid_panel_policy for panel size. Neither policy holds funds. The new initialization signatures are init(admin, policy_id, token) for the pool and init(admin, policy_id, stake_asset, fee_bps) for escrow. Each checks its dependency's version and saves its address. Deploy dependencies first and confirm their code hashes before initialization. There is no live policy address or migration. Arbitration migration, oracle integration, treasury and term products remain separate work items.

Source under frontend/o/contracts remains ignored. Back up all four candidate crates, the two baseline crates, their lockfiles, the original WASMs and the verification scripts privately. A frontend-only commit will omit them. The Windows rebuild used cached Rust host dependencies because the MSVC linker was missing. Install the C++ build tools for clean builds. Test funded wallet flows and policy calls before release.

## Delivered in this pass

- Markets now supports exact-input XLM ↔ test USDC swaps using Horizon routes and a wallet-signed [Stellar strict-send path payment](https://developers.stellar.org/docs/learn/fundamentals/transactions/list-of-operations) to the same account. It uses [Circle's testnet issuer](https://developers.circle.com/stablecoins/usdc-contract-addresses), seven-decimal integer arithmetic, a 60-second expiry and a minimum receipt rounded up for 0.5% slippage. A new trustline and reserve are shown if needed. No Orchid swap fee is charged. The feed prices on Markets are independent of executable testnet liquidity.
- The review preview can request quotes only. The regular build requires testnet configuration and a funded wallet. The signed envelope hash must match the reviewed transaction. A submission timeout returns the hash for lookup and never retries automatically. Testnet liquidity can produce prices far from the real market.
- Both local crates build for wasm32v1-none with warnings. Rate and interest math moved into orchid_pool/src/rates.rs. Panel sizing and selection moved into orchid_escrow/src/panel.rs. Both local contract interface digests matched their pre-refactor values. These were the first internal modules. The reconciliation checkpoint above describes the follow-up policy extraction.
- Read simulations now use SDK Account objects without a funded admin lookup. The active escrow list can use the older reader. The legacy release helper targets auto_release_after_delivery. Refunds remain separate. A browser polling tick no longer subtracts credit points repeatedly for the same overdue loan.
- The Express app can be imported for testing without starting its workers. Wallet-address validation checks the Stellar checksum. The pending queue endpoint now lists due pending jobs. Escrow checks recognize AutoReleased. Resolution credits require a matching transaction receipt and final contract status.
- Added offline tests for swaps, signing orchestration, API responses and escrow terminal states. Added a read-only contract comparison. No production service or Redis data was changed.

## Evidence from testnet

Compared both compiled specifications with Stellar CLI 26.0.0 on 18 December 2026. The local manifests use soroban-sdk 20.5.0. Contract IDs below are the frontend configuration at review time. Confirm the backend is on the same network and IDs before enabling writes.

| Contract | Testnet ID |
| --- | --- |
| Escrow | CDHKURQV7T4AWP2O5RSAG7BNU7PG7JG5K2XLMIHSJPH4NEMJ7HVWAWTI |
| Pool | CDRHK4ODEDWHK64XMPLUVH6DWS7A3KNNDIQDZFANKPSXEHV2C54AT4PE |

| Area | Observed | Action and acceptance check |
| --- | --- | --- |
| Escrow interface | Testnet exports finalize and force_finalize. Local adds resolve_dispute, is_resolved, unstaking, reputation and pagination. EscrowRecord, DataKey and multiple function specs differ. | Decode real records with version-specific bindings. Do not alias different resolution semantics. Disable unsupported writes per version. Verify creation, delivery, cancellation, refund, timed release and both voting outcomes end to end. |
| Arbiter custody | Local registration transfers tokens. A withdrawal request removes eligibility immediately. Claims require seven days and zero unresolved panels. Arbitrated escrows must use the stake asset. | Tested failed funding, duplicate claims, cooldown, inactivity penalties and remaining token reserves locally. Reconcile all liabilities independently before rollout. |
| Pool interface | Testnet includes create_fd, claim_fd, get_fd, withdraw_fees, get_max_borrow and get_pool_stats. Local uses max_borrowable and get_pool_state and includes extra risk and insurance views. get_loan, get_supply_position and DataKey differ. early_withdraw_fd is absent from both specs. | Retain the old maturity and claim path until every prior deposit is settled. Define fixed-term funding, maturity and early-exit behavior explicitly. Verify the client handles absent positions and unsupported actions. |
| Accounting | Local repay calculates the fee from each payment relative to original principal. The browser and local pool also use different overdue timing. Browser rates and score calculations remain local. | Define the repayment waterfall in integer units. Compare one full payment with equivalent split payments at identical timestamps. Reconcile principal, interest, penalties, shares, fees, reserve and debt after every operation. Derive obligations from the contract. |
| Pricing | Local pool uses admin-published prices. The DIA HTTP reference and Kraken chart do not feed pool settlement. | Define whether single-asset borrowing even needs conversion. For cross-asset collateral use a tested on-chain adapter with explicit decimals, asset identity, freshness and unavailable-data behavior. Preserve repayment during price outages. |
| Long-lived state | Local sources have no explicit lifetime extension policy or embedded Rust tests. Some reads scan limited windows. | Plan [storage lifetimes and restoration](https://developers.stellar.org/docs/build/guides/storage/choosing-the-right-storage). Test long-dated deposits and inactive users after archival. Use cursor-based history and bounded on-chain queries. |

## Proposed contract boundaries

Keep one authority for each balance. Split by custody and upgrade responsibility. Shared arithmetic and data types belong in Rust libraries. Each deployable unit needs its own compatibility tests and release manifest.

| Unit | State owned | Integration rule |
| --- | --- | --- |
| Escrow vault | Buyer and seller, token, locked principal, deadlines, terminal result | Only the vault transfers escrow principal. Read a single final arbitration decision for disputed cases. |
| Arbitration and staking | Stakes, panel snapshots, votes, cooldowns and penalties | Bind a case to a vault address and escrow ID. Return one immutable outcome. Keep principal outside this contract. |
| Lending pool | Cash, supplier shares, collateral, debt, repayment and liquidation accounting | Settle debt, collateral and share updates atomically. Use the rates library and a versioned risk configuration. |
| Oracle adapter | Approved feed mappings, precision and observation times | Expose read-only normalized observations and explicit stale-data errors. No custody. |
| Term deposits | Terms, issued receipts and maturity claims | Add only after deciding how interest is funded. Record a pool position once to avoid double counting deposits. |
| Treasury and insurance | Realized fees, separate insurance balances and authorized distributions | Accept only reconciled transfers. Publish distribution events. Preserve a clear boundary between earned revenue and customer funds. |

Native DEX swaps and ordinary payments stay wallet-signed. Neither needs a new custody contract. Avoid a central router with blanket transfer authority. Build and release the suite together using a manifest containing network passphrase, IDs, code hashes, interface versions, token addresses, dependencies and activation ledger.

## API and infrastructure work queue

1. **Configuration and capabilities.** Align VITE_API_URL and VITE_BACKEND_URL, the RPC URL, Horizon, network passphrase, issuer and both contract IDs. Reject mismatched configurations at startup. Publish supported operations per contract version. Show an unavailable state separately from an empty portfolio.
2. **Ledger-backed history.** Keep POST /api/transactions/record as a submission hint. Verify settlement and derive amounts from ledger operations. Store network, hash, operation index, amounts as integer strings, asset issuers and ledger timestamp. Separate payments, swaps, collateral and interest. Rebuild GET /api/metrics and /api/transactions/recent from confirmed data. Redis currently deduplicates hashes and updates counters in separate steps. Add atomic writes and replay tests.
3. **Route ownership.** Split backend/index.js into users, activity, resolution, diagnostics and worker modules. Preserve current API paths during transition. Define schemas and consistent error responses. Require proof of wallet ownership for account-specific actions. Restrict diagnostics and administration server-side, define exact web origins and isolate debug handlers from production.
4. **Dispute coordination.** Keep /api/intent/:escrow_id advisory. Retain the receipt and status checks. Exercise concurrent intent updates alongside credit writes, worker expiry and retries on an isolated Redis instance.
5. **Disbursements.** Inventory the legacy custody queue before retiring it. Move scheduling out of the web process. Use one durable job identity, a lease, submission hash, reconciliation and a manual review state for ambiguous outcomes. Never pay a position twice across legacy and contract paths.
6. **Operations.** Separate liveness from readiness. Track Horizon and RPC freshness, worker lag, failed submissions and discrepancies between ledger totals and accounting. Add bounded timeouts, structured request IDs, backups and a restore rehearsal. Avoid logging wallet signing material.

## Earnings and user disclosures

Treat all rates as proposals until accounting tests, product review and testnet reconciliation pass. No guaranteed yield or new fee has been introduced.

- Suppliers earn their share of realized borrower interest after disclosed deductions. Show realized returns separately from annualized estimates. Include utilization, liquidity, default and withdrawal constraints.
- The local pool defines a 20% protocol share of interest and a 20% insurance allocation within that share. As a test case, 100 units of collected interest would allocate 80 to suppliers, 4 to insurance and 16 to treasury under that policy. This is a target accounting example, not a verified distribution on testnet.
- Escrow should quote the exact fee, payer, seller proceeds, arbitrator compensation and refund rules before funding. Pay rewards only from an identified funded balance.
- Keep DEX network fees, trustline reserve, price movement and any future Orchid charge separate. Disclose any new fee before asking the wallet to sign. Report realized protocol revenue independently of transaction volume.

## Reproducible checks and rollout

Run from repository root in PowerShell. Contract source is private and ignored by Git. A clean clone needs the matching private crates and lockfiles.

~~~powershell
node --test backend/tests/routes.test.js
npm.cmd --prefix frontend/o test
npm.cmd --prefix frontend/o run build
& ./frontend/o/contracts/build-suite.ps1
node backend/compare-contracts.js
# Optional review of intentional differences
node backend/compare-contracts.js --candidate
~~~

The comparison reads frontend/o/.env and the local WASMs, then queries testnet. The default baseline comparison should exit 0. The --candidate comparison should report the intentional differences and exit 1. Review every changed type and signature. This tool compares interfaces only. It does not prove state compatibility or behavior.

**Deployment sequence**

1. Preserve the recovered source and verified baseline, inventory outstanding escrows, stakes, loans and claims, and capture old IDs for continued service. Keep the two private module files with their parent crates.
2. Add Rust tests for each state transition, authorization, deadlines, rounding, storage restoration, partial repayment and balance invariants. Benchmark ledger resource usage. Resolve SDK warnings and pin a tested toolchain.
3. Deploy new testnet dependencies first, then the vault and pool, then optional term products. Initialize each once, verify all dependency addresses, generate clients, compare specifications and exercise the suite with dedicated test wallets. Record hashes and ledger results.
4. Route new activity to the new version behind a feature flag. Keep older positions tied to their original IDs. On failure, stop new writes, retain settlement and claim access and reconcile both versions before resuming. A frontend rollback cannot undo settled operations.
5. Before launch, complete wallet-signed swap tests in both directions, validate real API and isolated Redis integration, run an independent contract review, rehearse incident response and obtain approval for fees, network changes and release.

**Verification boundary** — Local builds, interface comparison, browser quotes in both directions and isolated tests were run. Signing tests used a disposable offline key and mocked Horizon submission. A funded-wallet trade, live Redis integration, full contract lifecycle and coordinated redeployment remain outstanding.
