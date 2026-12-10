# contracts – `ConcertTickets` smart contract

Hardhat + TypeScript. The contract is shared – each person adds their own part.

## Person 1 – base (R1–R6)

- Data model: concert (`artist`, `name`, `date`) and ticket (`concertId`, `owner`, `status`)
- A single organizer account – only it can create concerts and issue tickets
- Readable rejection reasons (custom errors) – the client shows them as REJECTED
- Events `ConcertCreated`, `Issued`, `Transferred`, `Redeemed`
- Unit tests mirroring T1–T6
- Deploy script (local)

| Function | Caller | Requirement |
|---|---|---|
| `createConcert(artist, name, date)` | organizer | – |
| `issue(concertId, to) → ticketId` | organizer | R1 |
| `ownerOf(ticketId)`, `getTicket(ticketId)`, `getConcert(concertId)` | anyone | R2 |
| `transfer(ticketId, to, nonce, signature)` | anyone (owner's signature) | R3, R4, R6, R7, R8 |
| `redeem(ticketId, nonce, signature)` | anyone (owner's signature) | R5, R6, R7, R8 |

Errors: `NotOrganizer`, `ZeroAddress`, `ConcertNotFound`, `TicketNotFound`, `AlreadyRedeemed`,
`InvalidSignature`, `InvalidNonce`

Check order in `transfer` / `redeem`: ticket exists → not REDEEMED → nonce → signature.
This way T6 returns `AlreadyRedeemed` and a replay (T8) returns `InvalidNonce`.

## Person 2 – cryptographic authorization (R7–R8) ✅

- `transfer` and `redeem` authorized by the owner's EIP-712 signature instead of `msg.sender`
  (anyone may submit the transaction and pay the gas):
  - `transfer(ticketId, to, nonce, signature)`
  - `redeem(ticketId, nonce, signature)`
- `nonce` field on the ticket, `0` after `issue` and `+1` after each authorized operation – replay
  protection (R8) and, as a side effect, deterministic conflict resolution (R13)
- Errors: `InvalidSignature(ticketId, recovered, owner)`, `InvalidNonce(ticketId, expected, provided)`
  (replace `NotOwner`)
- EIP-712 domain: `name = "ConcertTickets"`, `version = "1"`, `chainId`, `verifyingContract`;
  the domain separator is computed once in the constructor (`domainSeparator` is public, so the
  signature check can be reproduced off-chain)
- Types: `Transfer(uint256 ticketId,address to,uint256 nonce)`, `Redeem(uint256 ticketId,uint256 nonce)`
- A missing or malformed signature recovers to the zero address instead of reverting, so "no
  signature at all" is reported as `InvalidSignature` like any other unauthorized attempt
- Tests (`test/Authorization.ts`): missing signature, another user's signature, a correct signature
  sent by somebody else, a key the node does not know and that owns no ETH, signature reuse, and
  two signatures made for the same nonce
- T1–T6 tests updated to the new function signatures (`test/helpers/eip712.ts` does the signing)

## Person 3 – history (R9) ✅

- No contract change: the operation id is `txHash:logIndex`, computed outside the contract (unique on the chain).
- The existing events already carry what the history needs, with `ticketId` as the first indexed field:
  `Issued(ticketId, concertId, to)`, `Transferred(ticketId, from, to)`, `Redeemed(ticketId, owner)`.

## Person 4 – Base Sepolia

`npm run deploy:base-sepolia` – network `baseSepolia` in `hardhat.config.ts`: RPC 1 and the relayer key from the
repo-root `.env`. The relayer deploys the contract, so it is the organizer.

## Running

```powershell
npm ci          # install exact versions from package-lock.json
npm test        # unit tests T1–T8
npm run node    # local blockchain on http://127.0.0.1:8545 (keep it running)
npm run deploy:local
```

`deploy:local` prints the contract address and writes `client/public/deployment.json` for the web client.

## TODO

- [x] Person 1: initialize the Hardhat project (TypeScript)
- [x] Person 1: R1–R6 contract + T1–T6 tests
- [x] Person 1: local deploy script
- [x] Person 1: share the ABI with the client
- [x] Person 2: EIP-712 + nonce + tests
- [x] Person 3: operation identifier in history
- [x] Person 4: deploy script for Base Sepolia (see `scripts/demo/`)
