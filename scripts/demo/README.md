# scripts/demo – infrastructure, fault tolerance and test scenarios

**Owner:** Person 4
**Requirements:** R11–R14 (RPC failover in the client – see Person 4's section in [`client/`](../client/README.md))

## Scope

- Two independent RPC endpoints for Base Sepolia, preferably from different providers (e.g. public `sepolia.base.org`, Alchemy, QuickNode)
- Contract deploy to Base Sepolia; a fresh deploy = clean state before the presentation
- Testnet ETH from faucets (with a margin!) for the accounts that submit transactions
- **T11:** read and compare the ticket state from at least two independent sources
- **T12:** shut down RPC no. 1, transfer via RPC no. 2, confirm the state with another source
- **T13:** A5 → Bob and A5 → Charlie, signed by Alice with the same nonce (prepared by Person 2's client), submitted via two different RPCs – exactly one succeeds
- **T14:** after finalization, read the canonical state and the finalized block identifier from two sources

## Decisions

- [x] RPC providers (public, no account): RPC 1 `https://base-sepolia-rpc.publicnode.com`, RPC 2 `https://sepolia.base.org`
      (in `.env`); a third one for the verifier, e.g. `https://base-sepolia.gateway.tenderly.co`
- [x] Testnet ETH is needed only by the relayer (it sends all transactions); Alice, Bob and Charlie only sign

## Running

- Deploy: `cd contracts; npm run deploy:base-sepolia` (fresh contract = clean state)
- **T11:** `npm run verify -- --ticket <id> --rpc <RPC 1>` and the same with `--rpc <RPC 2>` (in `verifier/`) – same owner, status, nonce, history
- **T12:** client – tick **RPC 1 off**, make a transfer → `via RPC 2`; confirm with the verifier on another RPC
- **T13:** client – *Sign both (do not send)* for A5, then **Send both via RPC 1 and RPC 2** → one SUCCESS, one REJECTED `InvalidNonce`
- **T14:** the verifier with `--block finalized` on both RPCs – finalized block number + hash and the same state.
  Base Sepolia finality lags the head by minutes to hours, so do T13 well before the presentation.

## TODO

- [x] RPC providers
- [ ] Faucets (testnet ETH for the relayer)
- [x] Base Sepolia deploy script
- [x] T11–T14 (verified locally)
