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

## Decisions to make

- [ ] Operation identifier: `opId` in the event or `txHash + logIndex`?
- [ ] From which block to collect events (the contract deploy block)?
- [ ] Verifier form: CLI script?

## Running

> _TODO_

## TODO

- [ ] Prototype on a local Hardhat node
- [ ] Verification on Base Sepolia via an independent RPC
