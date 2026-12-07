# client – user interface

Web app: **Vite + React + TypeScript + ethers.js v6**.
The client is shared – Person 1 built the skeleton, the others add their features.

## Running locally

You need three terminals. Start them in this order:

1. **Local blockchain** (keep it running):
   ```powershell
   cd contracts; npm run node
   ```
2. **Deploy the contract** – also writes `client/public/deployment.json` (contract address, chain, deploy block):
   ```powershell
   cd contracts; npm run deploy:local
   ```
3. **Client** – then open http://localhost:5173:
   ```powershell
   cd client; npm ci; npm run dev
   ```

The contract must be compiled first (`npm run deploy:local` does it) – the client imports the ABI from `contracts/artifacts/`.

**Clean state:** stop the node (Ctrl+C), start it again, deploy again and reload the page. Restarting the node wipes the whole local chain.

Optional: `VITE_RPC_URL` in `client/.env` overrides the node URL (default `http://127.0.0.1:8545`).

## Structure

| File | Purpose |
|---|---|
| `src/lib/chain.ts` | Loads `deployment.json`, connects to the node, maps accounts 0–3 to Organizer / Alice / Bob / Charlie, contract reads |
| `src/lib/errors.ts` | Decodes contract custom errors → **REJECTED** `NotOwner(ticketId=1, caller=Charlie)`; anything else → **FAILED** |
| `src/lib/format.ts` | Small formatting helpers |
| `src/App.tsx` | State, `runOperation` (sends a transaction as the selected user and logs the result) |
| `src/components/UserSwitcher.tsx` | "Acting as" – choose who sends the transaction |
| `src/components/OperationsPanel.tsx` | Create concert, issue, transfer, redeem |
| `src/components/TicketLookup.tsx` | Owner + status of one ticket (R2) |
| `src/components/TicketsTable.tsx` | Current state of all tickets |
| `src/components/OperationLog.tsx` | Result of every operation: SUCCESS / REJECTED / FAILED, tx hash, block |

Design rule: **the UI never blocks an operation itself** – every user can try every operation, and the contract decides. That way the instructor sees rejections coming from the system (e.g. Charlie's transfer in T4).

## Person 1 – skeleton (R1–R6, application requirements 4–7) ✅

- Users **Alice, Bob, Charlie** + organizer account
- Selecting the current user
- Operations: create concert, `issue`, `transfer`, `redeem`
- View of the current ticket state (owner, status) without modifying code
- Result of every operation: **SUCCESS** or **REJECTED / FAILED** with a reason (error name from the contract)
- Contract address read from the deployment manifest

**Accounts in the skeleton:** the users are accounts 0–3 of the local Hardhat node, which signs the transactions (`JsonRpcSigner`). The client holds no private keys. This works only locally – Person 2 replaces it.

## Person 2 – keys and signatures (R7–R8)

- Replace the node accounts in `src/lib/chain.ts` (`connectChain` → `users`) with keys held **on the user's side** – not in a central database, not accessible to the administrator; T7 requires showing where it is stored
- Signing `transfer` / `redeem` according to EIP-712 (see [`contracts/README.md`](../contracts/README.md))
- Fetching the current `nonce` from `getTicket(ticketId)` before signing
- T7: submitting an operation without a signature and with another user's signature
- T8: saving the exact operation content + signature and resending it without a new signature
- Preparing two signed operations with the same nonce (needed by Person 4 for T13)

## Person 3 – history (R9)

- View of the full, chronological ticket history: operation type, `ticketId`, previous owner, recipient, operation identifier
- Events start at `deployment.deployBlock` (from `deployment.json`)

## Person 4 – RPC failure tolerance (R12)

- Two RPC endpoints in the configuration (`RPC_URL` in `src/lib/chain.ts` is the starting point)
- Keeps working after RPC no. 1 is shut down (automatic failover or manual selection)
- `deploy.ts` writes the manifest for any network – reuse it for Base Sepolia

## Decisions to make

- [ ] Key storage: encrypted keystore, local file, MetaMask? (Person 2)
- [ ] Who submits transactions and pays gas: each user or a single account (relayer)? (Person 2 + Person 4)

## TODO

- [x] Person 1: skeleton
- [ ] Person 2: keys and signatures
- [ ] Person 3: history view
- [ ] Person 4: RPC failover
