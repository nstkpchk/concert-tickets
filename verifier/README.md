# verifier – independent state verification

**Owner:** Person 3
**Requirements:** R9, R10 (history in the contract and client – see Person 3's sections in [`contracts/`](../contracts/README.md) and [`client/`](../client/README.md))

## Scope

### R9 – history (T9)
- Full, chronological ISSUE / TRANSFER / REDEEM history for a given ticket
- Each entry: operation type, `ticketId`, previous owner (if any), recipient (if any), unique operation identifier
- Source: contract events `Issued`, `Transferred`, `Redeemed`

### R10 – independent verification (T10)
- A separate program that reads the ticket owner and status **without the main application interface**
- Directly from the blockchain via RPC (a different provider than the client uses) or a block explorer
- Must not be a second API reading the same local database

## Decisions

- [x] Operation identifier: `txHash:logIndex` (no change in the contract)
- [x] Events collected from the contract's deploy block (`deployBlock` in `deployment.json`)
- [x] Verifier form: CLI script [`verify.mjs`](verify.mjs) – own minimal ABI, only dependency `ethers`

## Running

```powershell
cd verifier
npm ci
npm run verify -- --ticket 1                                    # local node
npm run verify -- --ticket 1 --rpc <url>                         # any RPC; on the testnet not the one the client uses
npm run verify -- --ticket 1 --rpc <url> --block finalized       # T14
```

It prints the RPC and chain, the block all reads refer to (number + hash), the ticket's owner / status / nonce
(`eth_call getTicket`) and its history from the events (`eth_getLogs`). Contract address and deploy block are taken
from `client/public/deployment.json` (only *where* to look) or `--contract` / `--from-block`.

## TODO

- [x] Prototype on a local Hardhat node
- [ ] Verification on Base Sepolia via an independent RPC
