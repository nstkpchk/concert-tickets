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

**Clean state:** stop the node (Ctrl+C), start it again, deploy again, reload the page and press
**Forget keys** in the “User keys” panel (the old addresses belong to the wiped chain).

Optional: `VITE_RPC_URL` in `client/.env` overrides the node URL (default `http://127.0.0.1:8545`).

## Structure

| File | Purpose |
|---|---|
| `src/lib/chain.ts` | Loads `deployment.json`, connects to the node, provides the relayer, contract reads |
| `src/lib/keystore.ts` | **User-side keys**: generate, encrypt, store in `localStorage`, unlock |
| `src/lib/signing.ts` | EIP-712 domain and types, signing, the stored authorizations |
| `src/lib/errors.ts` | Decodes contract custom errors → **REJECTED** `NotOwner(ticketId=1, caller=Charlie)`; anything else → **FAILED** |
| `src/lib/format.ts` | Small formatting helpers |
| `src/App.tsx` | State, `runOperation` (sends a transaction as the selected user and logs the result) |
| `src/components/UserSwitcher.tsx` | "Acting as" – whose key authorizes the operations |
| `src/components/OperationsPanel.tsx` | Create concert, issue, transfer, redeem + **"Authorize with"** |
| `src/components/KeysPanel.tsx` | Where the private keys are stored and in what state they are |
| `src/components/AuthorizationsPanel.tsx` | Every signature made, with "Send again" (T8) and the conflicting pair (R13) |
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

**Accounts in the skeleton:** the users were accounts 0–3 of the local Hardhat node, which signed the transactions (`JsonRpcSigner`). Replaced by Person 2 – see below.

## Person 2 – keys and signatures (R7–R8) ✅

**Key storage.** Alice's, Bob's and Charlie's key pairs are generated **in the browser** and kept
only there, as password-encrypted JSON keystores (scrypt + AES) under
`localStorage["concert-tickets/keystore/<name>"]`. The app has no server and no database, so there
is no central place the keys could be read from; the password is never stored, the decrypted key
exists only in the open tab, and only signatures leave the browser. The “User keys (R7)” panel
shows the address, the state (encrypted / unlocked) and the exact storage location – that is what
T7 asks to be shown.

**Who sends the transactions.** The relayer: account 0 of the node, which is also the organizer.
Holders never need gas, which is also what makes R7 visible – the account sending the transaction
is not the account authorizing the operation.

**Flow.** Read the ticket's `nonce` from `getTicket` → sign the EIP-712 message with the chosen key
→ send `transfer(ticketId, to, nonce, signature)` through the relayer → the contract decides.

- **“Authorize with”** on the transfer and redeem forms picks the signing key, or
  **“— no signature —”**, which sends `0x` instead of a signature (T7).
- **“Signed authorizations”** keeps every signature with the operation it authorizes;
  **Send again** resubmits that stored data byte for byte, with nothing signed anew (T8).
- **“Prepare two conflicting authorizations”** signs two transfers of one ticket at the same nonce
  and sends neither – groundwork for Person 4's T13.

## Person 3 – history (R9)

- View of the full, chronological ticket history: operation type, `ticketId`, previous owner, recipient, operation identifier
- Events start at `deployment.deployBlock` (from `deployment.json`)

## Person 4 – RPC failure tolerance (R12)

- Two RPC endpoints in the configuration (`RPC_URL` in `src/lib/chain.ts` is the starting point)
- Keeps working after RPC no. 1 is shut down (automatic failover or manual selection)
- `deploy.ts` writes the manifest for any network – reuse it for Base Sepolia

## Decisions made

- [x] Key storage: encrypted JSON keystore in the browser's `localStorage` (Person 2)
- [x] Who submits transactions and pays gas: a single relayer account (Person 2 to be reviewed by Person 4)

## TODO

- [x] Person 1: skeleton
- [x] Person 2: keys and signatures
- [ ] Person 3: history view
- [ ] Person 4: RPC failover
