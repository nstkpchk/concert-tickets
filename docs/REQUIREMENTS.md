# Requirements matrix

Grading: every requirement of a given level and all lower levels must PASS.

The **Provided by** column answers the instructor's question: what our code does and what the blockchain infrastructure provides.

| Req. | Test | Grade | Description | Person | Component | Provided by | Status |
|---|---|---|---|---|---|---|---|
| R1 | T1 | 3.0 | Ticket creation (unique id, owner, ACTIVE) | Person 1 | contracts | our code | ⬜ |
| R2 | T2 | 3.0 | Owner lookup | Person 1 | contracts | our code | ⬜ |
| R3 | T3 | 3.0 | Transfer by the owner | Person 1 | contracts | our code | ⬜ |
| R4 | T4 | 3.0 | Rejecting a transfer by a non-owner | Person 1 | contracts | our code | ⬜ |
| R5 | T5 | 3.0 | REDEEM, owner preserved | Person 1 | contracts | our code | ⬜ |
| R6 | T6 | 3.0 | Rejecting operations on a REDEEMED ticket | Person 1 | contracts | our code | ⬜ |
| R7 | T7 | 3.5 | Authorization with a user-side private key | Person 2 | contracts + client | _TODO_ | ⬜ |
| R8 | T8 | 3.5 | Replay protection | Person 2 | contracts + client | _TODO_ | ⬜ |
| R9 | T9 | 4.0 | Full operation history | Person 3 | contracts + client + verifier | _TODO_ | ⬜ |
| R10 | T10 | 4.0 | Independent state verification | Person 3 | verifier | _TODO_ | ⬜ |
| R11 | T11 | 4.5 | State replication, 2 independent sources | Person 4 | scripts/demo | _TODO_ | ⬜ |
| R12 | T12 | 4.5 | Failure of one RPC does not stop the system | Person 4 | client + scripts/demo | _TODO_ | ⬜ |
| R13 | T13 | 5.0 | Deterministic conflict resolution | Person 4 | contracts + client + scripts/demo | _TODO_ | ⬜ |
| R14 | T14 | 5.0 | Single canonical state after finalization | Person 4 | scripts/demo | _TODO_ | ⬜ |

Legend: ⬜ not started · 🟨 in progress · ✅ PASS (verified locally) · ✅✅ PASS on testnet

## Application requirements

| # | Requirement | Status |
|---|---|---|
| 1 | Code in a Git repository | ⬜ |
| 2 | Run instructions in the repo | ⬜ |
| 3 | System can be started during the presentation | ⬜ |
| 4 | Users Alice, Bob, Charlie | ⬜ |
| 5 | Start from a clean state | ⬜ |
| 6 | Asset state view without modifying code | ⬜ |
| 7 | Operation result visible: SUCCESS / REJECTED | ⬜ |
