# Requirements matrix

Grading: every requirement of a given level and all lower levels must PASS.

The **Provided by** column answers the instructor's question: what our code does and what the blockchain infrastructure provides.

| Req. | Test | Grade | Description | Person | Component | Provided by | Status |
|---|---|---|---|---|---|---|---|
| R1 | T1 | 3.0 | Ticket creation (unique id, owner, ACTIVE) | Person 1 | contracts | our code (`issue`, counter) | ✅ |
| R2 | T2 | 3.0 | Owner lookup | Person 1 | contracts | our code (`ownerOf`, `getTicket`) | ✅ |
| R3 | T3 | 3.0 | Transfer by the owner | Person 1 | contracts | our code | ✅ |
| R4 | T4 | 3.0 | Rejecting a transfer by a non-owner | Person 1 | contracts | our code (revert `InvalidSignature`) | ✅ |
| R5 | T5 | 3.0 | REDEEM, owner preserved | Person 1 | contracts | our code | ✅ |
| R6 | T6 | 3.0 | Rejecting operations on a REDEEMED ticket | Person 1 | contracts | our code (revert `AlreadyRedeemed`) | ✅ |
| R7 | T7 | 3.5 | Authorization with a user-side private key | Person 2 | contracts + client | our code: EIP-712 signature checked with `ecrecover` in the contract; keys in the browser. Blockchain: the signature scheme (secp256k1) | ✅ |
| R8 | T8 | 3.5 | Replay protection | Person 2 | contracts + client | our code: per-ticket `nonce` in the signed message | ✅ |
| R9 | T9 | 4.0 | Full operation history | Person 3 | contracts + client + verifier | our code: events + history view; blockchain: events are stored in receipts by every node and served by `eth_getLogs`, id `txHash:logIndex` | ✅ |
| R10 | T10 | 4.0 | Independent state verification | Person 3 | verifier | our code: separate CLI with its own ABI; blockchain: any node (or explorer) can answer `eth_call` / `eth_getLogs` | ✅ |
| R11 | T11 | 4.5 | State replication, 2 independent sources | Person 4 | verifier | blockchain: every node of the network keeps the same state; our code only reads it from two providers (verifier with two `--rpc`) | ✅ |
| R12 | T12 | 4.5 | Failure of one RPC does not stop the system | Person 4 | client | our code: failover provider in the client; blockchain: many independent nodes | ✅ |
| R13 | T13 | 5.0 | Deterministic conflict resolution | Person 4 | contracts + client | blockchain: one total order of transactions (sequencer / block); our code: the nonce check makes the second one invalid | ✅ |
| R14 | T14 | 5.0 | Single canonical state after finalization | Person 4 | verifier | blockchain: finality (Base: batch finalized on Ethereum L1); our code reads the `finalized` block from two sources (verifier `--block finalized`) | ✅ |

Legend: ⬜ not started · 🟨 in progress · ✅ PASS (verified locally) · ✅✅ PASS on testnet

Current state: R1–R14 pass on a local Hardhat node (client, contract tests, verifier). Nothing has been run on
Base Sepolia yet – there R11, R12 and R14 get their real meaning (independent providers, real finality).

## Application requirements

| # | Requirement | Status |
|---|---|---|
| 1 | Code in a Git repository | ✅ |
| 2 | Run instructions in the repo | ✅ ([README](../README.md)) |
| 3 | System can be started during the presentation | ✅ (`scripts/dev-up.ps1`; testnet: `npm run dev` after the deploy) |
| 4 | Users Alice, Bob, Charlie | ✅ |
| 5 | Start from a clean state | ✅ (fresh deploy) |
| 6 | Asset state view without modifying code | ✅ (tickets table, lookup, history, verifier) |
| 7 | Operation result visible: SUCCESS / REJECTED | ✅ (operation log) |
