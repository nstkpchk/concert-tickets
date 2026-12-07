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

## Decisions to make

- [ ] Choice of RPC providers
- [ ] Which accounts need testnet ETH (depends on the relayer decision – Person 2)

## Running

> _TODO_

## TODO

- [ ] RPC provider accounts + API keys (in `.env`, not in the repo)
- [ ] Faucets
- [ ] Base Sepolia deploy script
- [ ] T11–T14 scripts
