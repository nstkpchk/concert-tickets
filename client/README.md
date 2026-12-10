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

**Clean state:** stop the node (Ctrl+C), start it again, deploy again and reload the page. The users' keys can
stay (an address is not tied to a chain); **Forget all users** in the “User keys” panel gives new addresses.

**One tab = one user.** The main tab (http://localhost:5173) is the **Organizer**. In the “User keys” panel:
**Create user** (name + that user's own password), then **Act as Alice** opens `?user=Alice` in a new tab,
which asks for Alice's password and holds only Alice's key. Open Bob's and Charlie's tabs the same way.

**Network.** `client/public/deployment.json` decides the chain. Locally the two RPC endpoints are the same
node (`127.0.0.1:8545` and `localhost:8545`) and the relayer is Hardhat's test account #0. On Base Sepolia the
endpoints and the relayer key come from the repo-root `.env` (see [`.env.example`](../.env.example)).

## Structure

| File | Purpose |
|---|---|
| `src/lib/chain.ts` | Loads `deployment.json`, connects to the RPC endpoints, provides the relayer, contract reads |
| `src/lib/rpc.ts` | **R12:** `FailoverProvider` – two endpoints, a request moves to the next one when the active one is unreachable |
| `src/lib/history.ts` | **R9:** ticket history from the contract's events |
| `src/lib/keystore.ts` | **User-side keys**: create one user's key, encrypt it with that user's password, store in `localStorage`, unlock |
| `src/lib/signing.ts` | EIP-712 domain and types, signing, the stored authorizations |
| `src/lib/errors.ts` | Decodes contract custom errors → **REJECTED** `InvalidSignature(ticketId=1, recovered=Charlie, owner=Alice)`; anything else → **FAILED** |
| `src/lib/format.ts` | Small formatting helpers |
| `src/App.tsx` | State, the tab's user (`?user=`), `sendTx` (sends a transaction through the relayer and logs the result) |
| `src/components/OperationsPanel.tsx` | Create concert and issue (organizer tab only), transfer, redeem + **"Authorize with"** |
| `src/components/KeysPanel.tsx` | Where the private keys are stored and in what state; **Create user**, **Act as**, and the sign-in of a user tab |
| `src/components/AuthorizationsPanel.tsx` | Every signature made, with "Send again" (T8) and the conflicting pair (R13) |
| `src/components/TicketLookup.tsx` | Owner + status of one ticket (R2) |
| `src/components/TicketsTable.tsx` | Current state of all tickets |
| `src/components/TicketHistory.tsx` | **R9:** full history of one ticket |
| `src/components/OperationLog.tsx` | Result of every operation: SUCCESS / REJECTED / FAILED, tx hash, block |

Design rule: **the UI never blocks an operation itself** – every user can try every transfer / redeem, and the contract decides. That way the instructor sees rejections coming from the system (e.g. Charlie's transfer in T4, made from Charlie's tab).

## Person 1 – skeleton (R1–R6, application requirements 4–7) ✅

- Users **Alice, Bob, Charlie** + organizer account
- One browser tab per user (organizer = main tab, **Act as** opens a user's tab)
- Operations: create concert, `issue`, `transfer`, `redeem`
- View of the current ticket state (owner, status) without modifying code
- Result of every operation: **SUCCESS** or **REJECTED / FAILED** with a reason (error name from the contract)
- Contract address read from the deployment manifest

**Accounts in the skeleton:** the users were accounts 0–3 of the local Hardhat node, which signed the transactions (`JsonRpcSigner`). Replaced by Person 2 – see below.

## Person 2 – keys and signatures (R7–R8) ✅

**Key storage.** Alice's, Bob's and Charlie's key pairs are generated **in the browser** and kept
only there, each as a JSON keystore encrypted with **that user's own password** (scrypt + AES) under
`localStorage["concert-tickets/keystore/<name>"]`. The app has no server and no database, so there
is no central place the keys could be read from; the password is never stored, and a key is decrypted
only in the tab where its user signed in (**one tab = one user**), so Bob's tab cannot sign as Alice.
Only signatures leave the browser. The “User keys (R7)” panel shows the address, the state
(encrypted / unlocked in this tab) and the exact storage location – that is what T7 asks to be shown.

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

## Person 3 – history (R9) ✅

- **Ticket history (R9)** panel: every ISSUE / TRANSFER / REDEEM of one ticket, oldest first – previous owner,
  recipient, block and the operation id `txHash:logIndex`.
- Source: the events `Issued` / `Transferred` / `Redeemed` (`ticketId` is their first indexed field), read with
  `eth_getLogs` from `deployment.deployBlock`, in block ranges (public RPCs limit the range).

## Person 4 – RPC failure tolerance (R12) and conflict (R13) ✅

- Two RPC endpoints; when the active one cannot be reached, the request is retried on the other, which becomes
  active (`src/lib/rpc.ts`). The header shows the RPC in use, the log shows `via RPC n` for every transaction.
- **RPC 1 off (T12)** checkbox: the client treats RPC 1 as down.
- **T13:** after *Sign both (do not send)*, **Send both via RPC 1 and RPC 2** sends the two conflicting transfers
  (the first via RPC 1, the second via RPC 2, before either is confirmed). One is SUCCESS, the other is mined
  and REJECTED with `InvalidNonce`.

## Decisions made

- [x] Key storage: encrypted JSON keystore in the browser's `localStorage` (Person 2)
- [x] Who submits transactions and pays gas: a single relayer account (Person 2 to be reviewed by Person 4)

## TODO

- [x] Person 1: skeleton
- [x] Person 2: keys and signatures
- [x] Person 3: history view
- [x] Person 4: RPC failover
