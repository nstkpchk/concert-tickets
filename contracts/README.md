# contracts – `ConcertTickets` smart contract

Hardhat + TypeScript. The contract is shared – each person adds their own part.

## Person 1 – base (R1–R6)

- Data model: concert (`artist`, `name`, `date`) and ticket (`concertId`, `owner`, `status`)
- A single organizer account – only it can create concerts and issue tickets
- Base authorization: `msg.sender == owner`
- Readable rejection reasons (custom errors) – the client shows them as REJECTED
- Events `ConcertCreated`, `Issued`, `Transferred`, `Redeemed`
- Unit tests mirroring T1–T6
- Deploy script (local)

| Function | Caller | Requirement |
|---|---|---|
| `createConcert(artist, name, date)` | organizer | – |
| `issue(concertId, to) → ticketId` | organizer | R1 |
| `ownerOf(ticketId)`, `getTicket(ticketId)`, `getConcert(concertId)` | anyone | R2 |
| `transfer(ticketId, to)` | owner | R3, R4, R6 |
| `redeem(ticketId)` | owner | R5, R6 |

Errors: `NotOrganizer`, `NotOwner`, `ZeroAddress`, `ConcertNotFound`, `TicketNotFound`, `AlreadyRedeemed`

Check order in `transfer` / `redeem`: ticket exists → not REDEEMED → permission. This way T6 returns `AlreadyRedeemed`.

## Person 2 – cryptographic authorization (R7–R8)

- `transfer` and `redeem` authorized by the owner's EIP-712 signature instead of `msg.sender` (anyone may submit the transaction):
  - `transfer(ticketId, to, nonce, signature)`
  - `redeem(ticketId, nonce, signature)`
- `nonce` field on the ticket, incremented after each operation – replay protection (R8) and, as a side effect, deterministic conflict resolution (R13)
- Errors: `InvalidSignature`, `InvalidNonce` (replace `NotOwner`)
- EIP-712 domain: `name = "ConcertTickets"`, `version = "1"`, `chainId`, `verifyingContract`
- Types: `Transfer(uint256 ticketId,address to,uint256 nonce)`, `Redeem(uint256 ticketId,uint256 nonce)`
- Tests: missing signature, another user's signature, signature reuse, two signatures with the same nonce
- Update the T1–T6 tests to the new function signatures

## Person 3 – history (R9)

- Unique operation identifier in the history – to decide: an `opId` field in events or a `txHash + logIndex` identifier computed outside the contract
- Events must contain: operation type, `ticketId`, previous owner, recipient

## Running

```powershell
npm ci          # install exact versions from package-lock.json
npm test        # unit tests T1–T6
npm run node    # local blockchain on http://127.0.0.1:8545 (keep it running)
npm run deploy:local
```

`deploy:local` prints the contract address and writes `client/public/deployment.json` for the web client.

## TODO

- [ ] Person 1: initialize the Hardhat project (TypeScript)
- [ ] Person 1: R1–R6 contract + T1–T6 tests
- [ ] Person 1: local deploy script
- [ ] Person 1: share the ABI with the client
- [ ] Person 2: EIP-712 + nonce + tests
- [ ] Person 3: operation identifier in history
- [ ] Person 4: deploy to Base Sepolia (see `scripts/demo/`)
