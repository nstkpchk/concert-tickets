# Presentation

## Pre-assessment checklist

Presentation time is not for fixing configuration, deploying the contract or getting tokens.

- [ ] The whole team is present
- [ ] Fresh contract deploy on Base Sepolia (clean state), address recorded: `_TODO_`
- [ ] Alice, Bob, Charlie and organizer accounts with independent keys
- [ ] Enough testnet ETH on all required accounts
- [ ] Both RPC endpoints work
- [ ] Client running and open
- [ ] Block explorer open on the contract address

## Test asset mapping

| Label | ticketId | Concert | Notes |
|---|---|---|---|
| A1 | | | T1–T6 |
| A2 | | | T7–T8 |
| A3 | | | T9–T10 |
| A4 | | | T11–T12 |
| A5 | | | T13–T14 |

## T1–T14 scenario

Each person describes and presents their own tests: exact steps / commands and the expected result.

### T1–T6 – Person 1

> _TODO_

### T7–T8 – Person 2

> _TODO_

### T9–T10 – Person 3

- **T9:** client, **Ticket history (R9)** → id of A3 → every ISSUE / TRANSFER / REDEEM in order, with previous
  owner, recipient, block and operation id `txHash:logIndex`.
- **T10:** without the client: `cd verifier; npm run verify -- --ticket <A3> --rpc <RPC not used by the client>` →
  the same owner / status and the same history, read directly from the chain.

### T11–T14 – Person 4

- **T11:** the verifier for A4 with `--rpc <RPC 1>` and with `--rpc <RPC 2>` → the same state from two providers.
- **T12:** in the owner's tab (e.g. Alice's), tick **RPC 1 off** → transfer A4 → SUCCESS `via RPC 2`; confirm with the verifier.
- **T13:** in Alice's tab, *Sign both (do not send)* for A5 (→ Bob, → Charlie, same nonce) → **Send both via RPC 1 and RPC 2** →
  exactly one SUCCESS, the other REJECTED `InvalidNonce`.
- **T14:** the verifier for A5 with `--block finalized` on both RPCs → the finalized block (number + hash) and the
  state at it; if the two providers report different finalized numbers, run both with `--block <the lower one>`.
