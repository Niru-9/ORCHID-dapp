# Orchid · Stellar Testnet deployment and review

19 December 2026 · Stellar Testnet only. The local frontend and API now point to the administrator's deployment. Hosted services have not been changed.

## Active deployment · Market v2

The local frontend, backend and automatic test3 watcher use the v2 addresses in the final table. The source of truth for keeper and wallet tests is backend/market-testnet.json. The backend and frontend use their own untracked environment files. Hosted clients have not changed.

- test1 supplied 10 XLM. test2 deposited 2 USDC and [borrowed 2 XLM](https://stellar.expert/explorer/testnet/tx/ae37a05ca645c7afabf603cddb0e9aea3bdeeb3be072ec9d9699b99b85dde7b9). test3 simulated liquidation of a healthy loan and skipped submission. Two repayments, collateral return and [share redemption](https://stellar.expert/explorer/testnet/tx/b70307fa5264ebf670175cd4f11c85b0007910e18232f7c99aa0cb28b57c16ab) left zero supply, debt and LP shares. Credit reached 660.
- test4 funded a 10 XLM case. test6, test7 and test8 registered 50 test XLM each and all voted for release. test9 [resolved case 1](https://stellar.expert/explorer/testnet/tx/eeedc6f1b42ae44e81bfd13d4bcbd72a43f05af7fc321dfb36995cc2de687baa). test5 received 9.9 XLM. The resolver received 0.05 XLM. There were two stroops of rounding residue. The backend independently verified the new receipt.
- V2 has three entry stakes and zero full stakes. Use disputes of at most 50 XLM with a buyer and seller outside the panel. The three original 500 XLM stakes remain active. All six cooldowns were zero at cutover. The Arbitration Stake tab keeps previous bonds separate, with explicit unstake and claim actions.
- The old pool had no open debt, pending keeper submission or LP supply at cutover. The new watcher indexed from ledger 6324220 in automatic mode with a 10 XLM cap per settlement. Redis case keys include the contract address so IDs cannot overlap. The seven historical payout jobs remain on hold.

## Earlier deployment · retained stakes

| Contract | ID |
|---|---|
| Rates | CACYZMSNYHVNFE6NE6BBU423AEADMQC7IGM2US572URABBZVJL3ZDBAO |
| Panel | CCBVYH4B4MFSZOA6QCXX22MPI3N5Q37GHDBRRAMT52AA23M3RCRP72RP |
| XLM pool | CDE5ZFAYH5EI2PGAHGQGXDFIEVOBPJ6UN2B3RQ42I4IZYFAJWU47UUCM |
| Escrow | CDLRZOT5PS2XVI6TNQGLFP4QU4TZ2BNG63P24R6HGTLWRQPTEZWHUCFL |

RPC verified all four WASM hashes and [pool initialization](https://stellar.expert/explorer/testnet/tx/31c2d1f090f04646711ac2e50649b353aaa33dc889db3438972a0db620006893) and [escrow initialization](https://stellar.expert/explorer/testnet/tx/013d9931a227e8927508d1974de3ce0bd8e47ed461dd717db53b4fb91ae5d6d9). Pool creation ledger 6317836. Both services were unpaused, with zero supply, debt and active arbiters. Reflector returned fresh prices for XLM and USDC. Do not repeat -Deploy for this instance.

1. In a funded test wallet, use Lending → Supply to supply XLM. The empty pool cannot issue loans.
2. In a separate test wallet, use Lending → Borrow → Enable USDC. Get [Circle test USDC](https://faucet.circle.com/) on Stellar Testnet. Refresh the balance and deposit collateral. Only the exact Circle issuer is accepted. No bridge or swap is required. Markets retains the optional Stellar DEX trade.
3. Review the live borrow limit and submit a small test loan. Check wallet balances, repayment, collateral return and lender withdrawal. The pilot still needs browser signing tests.
4. Test accounts test6, test7 and test8 each staked 500 test XLM. All three voted to release case 1. The backend verified [test9's resolution](https://stellar.expert/explorer/testnet/tx/6abe74492814166687dc7f60cb76d67c99f667cfaa6ff96699777506d7006276). Use a buyer and seller outside this panel.
5. The earlier pool closes half the selected debt per price-triggered invocation. The active v2 pool targets 1.10 health.

## December 19 local operations

The local API runs without scheduled jobs on 127.0.0.1:5000. The wallet-enabled frontend runs at http://127.0.0.1:5174/app. The nine-wallet exercise closed the loan and returned the supplied XLM, so supply funds before borrowing again.

Use the keeper commands below to check local status or restart the worker after shutdown. The computer and terminal process must stay running.

### April queue reconciliation

Run `npm.cmd --prefix backend run reconcile:payouts` for a read-only report. Horizon history began December 17, 2025. For the seven pending jobs, neither the configured custody senders nor the recipients showed matching successful classic native XLM payments from one minute before creation through the check. There were no attached job receipts. Contract transfers or other settlement mechanisms were not established by this check.

| Due date (UTC) | Queue type | Test XLM | Disposition |
|---|---|---:|---|
| April 1 | Borrow | 10 | Unverified, hold |
| April 1 | Borrow | 100 | Unverified, hold |
| April 1 | Escrow release | 10 | Unverified, hold |
| April 1 | Escrow release | 100 | Unverified, hold |
| April 1 | Escrow refund | 4 | Unverified, hold |
| April 2 | Borrow | 20 | Unverified, hold |
| April 2 | Escrow release | 10 | Unverified, hold |

Total held is 254 test XLM. No Redis status changes or payouts. Keep legacy processing disabled. Review the original loan and escrow records against their original deployment before deciding whether to retire these entries. A matching ID on a later contract does not establish continuity.

## Optional recovery candidate

Run ./frontend/o/contracts/test-suite.ps1 -TargetHealth from the repository root after building the standard WASMs. The separate target-health build passed 21 local tests. It uses the whole wallet's outstanding debt and collateral to size a repayment targeting 1.10 health, including the bonus and capped at the selected loan balance. The default path after seven overdue days is unchanged. This adapts [Blend's recovery range](https://docs.blend.capital/tech-docs/core-contracts/lending-pool/liquidation-management) to direct settlement without adding auctions. The isolated recovery test is documented below. The original deployment script remains pinned to the earlier build.

## Earlier isolated test evidence

| Contract | Final isolated instance |
|---|---|
| Rates | CCF5H4TNSECE2LYEFQNDGL65HPHPSCMFKC4537FMRNH43NJYZMMDZXM2 |
| Panel | CCSYEY4QOASWLIIDDGUR5S2DP3IJ4IY7X47LYF4TGXLOF2KTPWS7IVUD |
| XLM pool | CCA7JK7V6NQF57NZGBTOOJ23MYNA2QV4CU7ONTSN7Z6FMTZCNAS7LCUC |
| Escrow | CBANULT2LH4AEU2POSDB3EJUZJGWL4NTZK7UXUMWAGFKTFCQOCVEYUFG |

1. At ledger 6317343 the new pool bound XLM debt, Circle test USDC collateral and [Reflector's exchange feed](https://orchestrator-testnet.reflector.network/config). The pool returned $0.115978 per XLM and $0.999842 per USDC at that snapshot. Each price uses the pinned USD feed with 14 decimals, converted to six decimals. Missing, nonpositive, future or older-than-360-second quotes fail closed. Manual prices are disabled on this market. A debt-free borrower can recover collateral without a quote.
2. The borrower [swapped faucet XLM for 2 test USDC](https://stellar.expert/explorer/testnet/tx/15acad2d4c92c6a3af5b258ba0aeb8c8d2cfac79244c90d9a5c01677348ccf23), posted the 2 USDC, and [borrowed 2 XLM](https://stellar.expert/explorer/testnet/tx/94ec792dd8a406898a96bbba791d55a8590a24055c154852c984223ff21602dd) against a 100 XLM pool. The worker saw a 6.4657 health factor and did not sign.
3. Three arbiters each bonded 500 test XLM. All voted release. The backend verified the [1 XLM escrow resolution](https://stellar.expert/explorer/testnet/tx/2c104490f0193e67b7ccca8933baef6599554eccd3443ecd9d73e5fef775eb69). The resolver earned 0.05 XLM from the 0.1 XLM dispute pool. Stake remains on the disposable instance.
4. The borrower paid 1 XLM and then [settled 1.0000001 XLM](https://stellar.expert/explorer/testnet/tx/bcee636dfea4e035e9a6f61d5694bc0b669568879dc00c6684327c4f694e9278). A deliberately high 2 XLM cap returned 0.9999999 XLM in the same transaction. All USDC was returned. The [final LP withdrawal](https://stellar.expert/explorer/testnet/tx/ecb7971f348a98b0bcc54d602a5008038f04e5df612833e126ce96f37949b901) left zero supply, shares, debt, collateral and token balances. Interest was one stroop. Protocol fees rounded to zero. Credit moved from 650 to 660. The keeper checkpoint at ledger 6317369 contained no remaining loans.
5. The first isolated pool CC4GY3NHG3VTGSGZAV57MB3O6WJ7UZV2H2H24OUQTXA525FMOCX2NZO5 remains disposable with a partially repaid test loan. Its [failed payoff](https://stellar.expert/explorer/testnet/tx/5ac3f29bd8f8916f12d988a3ad8d650af2675b3335ff4f5e57dbc3b96ab781f2) omitted the rate policy from the simulated ledger footprint. The corrected pool includes it even at zero elapsed time. Do not use either disposable deployment for users. The original application pool remains unchanged. Old loan layouts are incompatible.

The corrected accounting records only realized net interest as new LP assets. Returned principal reduces outstanding debt. For a two-token market reconcile XLM held against supply less principal plus fees and insurance. Reconcile USDC separately to locked balances. Include any unsolicited transfers as explicit exceptions. A single short loan cannot validate an entire yield cycle.

## Reproduction only · deploy a separate instance

Run from N:\ORCHID in PowerShell. The checked local WASMs already exist. To rebuild after a source change, run ./frontend/o/contracts/test-suite.ps1 with the installed Rust 1.94 and Stellar CLI 26 toolchains. Contract sources and WASMs are ignored by Git. Keep a separate private versioned backup before distributing a release.

```powershell
# Offline hash check
./deploy-orchid-testnet.ps1
# Only once, for a new identity
stellar keys generate orchid-admin-testnet --network testnet --secure-store --fund
stellar keys address orchid-admin-testnet
# Creates four contracts and initializes the pool and escrow
./deploy-orchid-testnet.ps1 -Deploy
```

Save the four printed IDs, the pool creation ledger and the admin public address. The script fixes the testnet USDC issuer, XLM debt, Reflector oracle and 100 basis point escrow fee. It checks compiled hashes before submission. Its write mode has not been executed with your identity. The isolated run used the SDK. If interrupted, inspect the last confirmed transaction before continuing. Repeating -Deploy creates fresh instances. Initialization is a separate transaction. Verify ownership and policy bindings before funding. Move initialization into atomic constructors before public access.

Use the new IDs in a separate preview environment. Preserve access to older instances for claims, repayments and withdrawals. In frontend/o set VITE_STELLAR_NETWORK=TESTNET, VITE_POOL_CONTRACT_ID, VITE_ESCROW_CONTRACT_ID, VITE_SOROBAN_RPC_URL=https://soroban-testnet.stellar.org and VITE_BACKEND_URL pointing at the isolated API. Set backend ESCROW_CONTRACT_ID, SOROBAN_RPC_URL, SOROBAN_NETWORK=testnet, FRONTEND_URL and isolated Upstash settings. Keep all credentials outside Vite. Verify wallet registration, signed intents, receipt retries and account switching with a real browser wallet before sharing a Vercel preview. Never distribute admin or keeper keys.

```powershell
# In separate terminals after configuring the environments
npm.cmd --prefix backend start
npm.cmd --prefix frontend/o run dev
```

## Liquidation worker

Run one watcher from this checkout. It requires the local Stellar CLI identity test3, a test USDC trustline and the pinned pool WASM. The active instance uses a checkpoint under frontend/o/contracts/integration. A loopback lock on port 17531 prevents simultaneous local watchers. Rebuild the event index from an archive if the last scanned ledger has fallen outside RPC retention.

From the repository root, check status with:

~~~powershell
npm.cmd --prefix backend run keeper:status
~~~

A nonzero exit means stale data, a pause, pending confirmation or monitoring without execution. The last successful scan is stale after two minutes. To pause new submissions without stopping the monitor, create backend/keeper.pause. To resume, rename that file after reviewing pending receipts. A pause cannot recall a transaction already sent.

~~~powershell
New-Item -ItemType File -Path backend/keeper.pause
~~~

Only after stopping any existing watcher, start one mode in PowerShell. Use keeper:local for monitoring or keeper:auto to authorize test3 to settle loans automatically on the current Stellar Testnet pool.

~~~powershell
npm.cmd --prefix backend run keeper:auto
~~~

The 10 XLM limit covers debt paid per transaction. Network fees are separately capped at 0.1 XLM. Successive transactions may cumulatively spend more. Quotes above the limit or below the minimum collateral value are skipped. Test USDC is retained. The watcher checks again 30 seconds after a scan. It blocks further submissions while a hash is pending. Investigate failed or ambiguous receipts before modifying any checkpoint. The reviewed v2 pool address, creation ledger and WASM hash are pinned in backend/market-testnet.json.

## Swap and bridge decisions

- [Varial](https://varialwallet.com/), formerly Freighter, signs Stellar transactions. Keep EVM signing separate. No company deposit address is required. Never send native ETH to a Stellar address.
- The [Stellar DEX](https://developers.stellar.org/docs/learn/fundamentals/transactions/list-of-operations) supplies liquidity via path payments. The UI uses strict send with a minimum receipt. The test harness used strict receive to acquire an exact quantity. The oracle supplies an independent reference. The UI asks for acknowledgment above a 5% deviation or when the comparison is unavailable. Testnet rates can diverge substantially from external prices.
- For the fastest test, open the Circle USDC trustline in your Stellar Testnet wallet. Use the [Circle faucet](https://faucet.circle.com/) with Stellar Testnet selected, or use Markets → Swap XLM. Keep the administrator separate from borrower and lender accounts.
- Ethereum and cross-chain swaps are out of scope for this release. Direct Stellar collateral avoids Ethereum gas. Stellar fees and account reserves still apply.
- Only Circle test USDC is enabled. For USDT, BTC or ETH evaluate the exact Stellar issuer or bridge, redemption, depeg risk, decimals, liquidator inventory, market depth and asset-specific limits. Use a separate pool per approved asset. A matching ticker alone does not establish value.

## Before wider access

1. Check the new wallet-based loan and LP recovery on a second device. Supply history is still a snapshot of current shares. Reconcile legacy balances before migrating anything. Bound lifetime loan scans and plan ledger entry renewal.
2. Test oracle interruption, keeper downtime, abnormal price gaps, multi-lender rounding, insurance shortfalls and liquidation rebalancing with durable alerts. Test both borrower and seller outcomes in browser wallets.
3. Review the credit incentive. Immediate payoff of a sufficiently long scheduled loan currently qualifies for points. Consider time held and economic activity. Review collateral ratios, price deviation limits and fee policy before enabling new markets.
4. Use separate testnet credentials and databases, and commission an independent review before any real funds.

## Controlled liquidation on Stellar Testnet

A [partial liquidation](https://stellar.expert/explorer/testnet/tx/20236ef8e457b8fa2862e33bbdfa7900a85a0ce2d9a2d01ddf8167efce8cdffd) settled at ledger 6317589. A separate disposable instance used the same pool WASM with controlled test prices. With 2 USDC and 13 XLM outstanding, a 17% collateral price decline at fixed XLM price reduced health from 1.1538 to 0.9576. The loan was current. After the five-minute cooldown an ephemeral signer used the keeper eligibility rule and capped settlement, paying 6.500005 XLM for 0.8066271 USDC. Health recovered to 1.1428. Credit fell to 550. The borrower repaid the remainder, withdrew 1.1933729 USDC and the lender [withdrew all shares](https://stellar.expert/explorer/testnet/tx/c9e13e930e77976033a387ca76f7c9d70d9e3c2aaf71208798f3cee2f7f56fbb). The final balance check passed. The production-style CLI signer and unattended service are separate checks. The Reflector feed was untouched. Review whether market-driven liquidation should carry the same credit penalty as a payment default.

### Liquidation policy

Health factor = 0.75 × collateral value ÷ debt value. Orchid permits a price-triggered settlement below 1 after a five-minute cooldown even if the loan is current. Half the selected outstanding debt is repaid per call, plus a 3%, 5% or 10% collateral incentive. The amount of collateral transferred depends on both prices. The keeper must have XLM inventory and a trustline. No guaranteed profit or protection against market gaps.

[Aave](https://aave.com/help/borrowing/liquidations) uses 50% or 100% close factors under different health and size conditions. [Blend](https://docs.blend.capital/tech-docs/core-contracts/lending-pool/liquidation-management) targets a post-auction health range. Before changing the existing policy, model the smallest repayment that restores a chosen safety margin and leaves sufficient liquidity after incentives. Require explicit review of default, dust, rapid repricing and multiple simultaneous loans.

## December 19 isolated recovery check

The [capped liquidation](https://stellar.expert/explorer/testnet/tx/8c8716b240b765310e78f5cddc3988c7ef2a8e49fc5d8de8a8cbdfacb4e04d6d) used a disposable pool at ledger 6323813, target-health WASM SHA256 `84bb6129ad86acff0d7eb483555edcdb9c013e47143320a8571838464fad6f71`, the existing test rate policy and controlled prices. The loan was current. A 17% USDC price shock reduced health from 1.1538 to 0.9576. After cooldown the keeper paid 5.648892 XLM for 0.701007 USDC. Health reached 1.0999 within one basis point of 1.10. The score fell to 550. The borrower repaid the remainder and recovered 1.298993 USDC. The [supplier withdrawal](https://stellar.expert/explorer/testnet/tx/1f2257bcdf16360b34cf127b666f8dce842d336d1119d3027fbeec49253f06a0) left zero debt, zero collateral and only fees plus insurance in XLM. This is direct keeper settlement inspired by Blend's health target. It does not run an auction or prove unattended operation.

## Market v2 build

Run `frontend/o/contracts/test-suite.ps1 -MarketV2` from PowerShell. This includes the target-health pool, candidate rate and escrow WASMs and unchanged panel policy. All 22 integration checks passed. Keep the deployment script pinned to its reviewed artifacts. The Rust tree is intentionally Git-ignored. Back up the private sources and build tools separately before moving machines.

- Borrow APR follows utilization. It rises from 5% to 21% at 80% utilization and to 31% at the 90% new borrowing cap. At 100% utilization the curve reaches 41%. See [Compound's interest rate model](https://docs.compound.finance/interest-rates/).
- Suppliers receive 80% of collected interest. The remaining 20% includes the insurance allocation. Estimated APR is zero without borrowing. Fund separate incentives before advertising farming rewards. See [Blend lending](https://docs.blend.capital/users/lending-borrowing/lending).
- Entry bonds start at 50 XLM and qualify for one case up to 50 XLM at once. Larger cases require at least 500 XLM per arbiter. Concentration is calculated within each tier. The general eligible count tracks full stakes. Rewards depend on voting outcomes and available fees or slashes. The earlier deployment still requires 500 XLM.
- Before a public release, review the new thresholds, whether market-only liquidations should affect credit, panel availability over time and independent review of all four contracts. Reserve enough funded test wallets for the new panel.
- Redis connectivity and the restored metrics have been verified. The seven legacy payments above remain on hold.

## Automatic keeper verification

On December 19 test3 detected loan 1 from the isolated pool event stream. The fixture set test prices after the five-minute cooldown. With 13 XLM outstanding and health at 0.9576, the CLI signed [a capped settlement](https://stellar.expert/explorer/testnet/tx/73e53ba2346d5ba7a918533b3668219e5428788a29c7e7fd626fb6e7ad74ee51). It paid 5.648892 XLM for 0.701007 USDC. Health recovered to 1.0999 and credit fell to 550. After repayment, withdrawal of the remaining 1.298993 USDC and [redemption of all shares](https://stellar.expert/explorer/testnet/tx/57c3dd0d01ec96abd11e947c381e670b0d0b34752610c8cd666a4a7a20495e65), balances reconciled. The watcher subsequently moved to the live v2 pool. It did not change any live prices.

The candidate escrow checks for a sufficiently backed, eligible panel before accepting arbitrated funding and again at dispute time. It uses the case ID for deterministic ordering. Coverage can change between funding and dispute. Entry-level stakes count toward small cases only and cannot be used on two simultaneous panels. This was tested locally with both full and entry-level stakes. The contract suite passed 22 cases, and the keeper suite passed 3. These checks do not constitute an independent audit.

## Parallel market v2 deployment · December 19

All four contract code hashes, both admin addresses, both policy bindings, stake asset, escrow fee, live oracle settings and returned prices were verified after deployment. The pool was created at ledger 6324220. The new market and arbitration registry started empty before the nine-wallet test. No positions or old payout records were migrated.

| Component | Stellar Testnet address |
|---|---|
| Rate policy | CCAREEEYA2VPENQOJ2I7CUUTV7WBNWJBXB7A7CZ42AZI6DH6SYVVNLCS |
| Panel policy | CDFKWWS3TZHXTILXI6CUVDLEMX2MPII2RLDGDFMKA7JJ26AUHPN5WYAK |
| [XLM pool initialization](https://stellar.expert/explorer/testnet/tx/08c065eefcde48adcf4803a9eb44c1826ef8dc49acfac8eba2919cb339ba9c1c) | CDZYCYC6YJS4G32ED53FP23WMWOAXM2L4RNPWD4ZT3CZ67PUWQBUTCTR |
| [Escrow initialization](https://stellar.expert/explorer/testnet/tx/00a007a0fb19d2bac83cc547de1714eae2e82afe430f2631ab61b0c5aba05928) | CD7UV6CWHQ7KBJBTJJ5HHGNS7VMQK7Q4CVYAGFLAMUJIFLBI37QLU6MY |

Run **npm.cmd --prefix backend run market:verify** for the read-only check. The deployment utility requires the pinned public admin identity and matching private WASMs. The explicit --deploy flag is only for creating missing contracts and initializing empty instances. No redeployment is required. The controlled liquidation transaction fee was 0.0019225 test XLM at ledger 6324205.

The v2 cutover is complete locally. Keep the original escrow available for its remaining stake claims.
