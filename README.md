# Concert Tickets – digital asset management system

Project for the *Cryptocurrencies and Blockchain Technologies* course.
The digital asset is a **concert ticket**. The organizer issues a ticket (ISSUE), a fan can pass it on to another fan (TRANSFER), and at the concert entrance the ticket is used (REDEEM).

**Implementation path: B – public blockchain** (Base Sepolia testnet, chain ID 84532).
The authoritative ticket state lives in the smart contract. Local application data may only act as a cache/view.

## Work split – by grade level

Each person implements their requirements end to end: in the contract, in the client and in the scripts. During the presentation each person demonstrates their own tests.

| Person | Grade | Requirements / tests | Contract | Client | Other | Status |
|---|---|---|---|---|---|---|
| **Person 1** – _TODO name_ | 3.0 | R1–R6 / T1–T6 | ticket and concert model, `issue` / `transfer` / `redeem`, reads, errors, tests | **client skeleton**: user selection, operations, ticket view, SUCCESS / REJECTED result | local run (Hardhat node + deploy) | ✅ done |
| **Person 2** – _TODO name_ | 3.5 | R7–R8 / T7–T8 | EIP-712 signature + nonce authorization instead of `msg.sender`, tests | user-side key storage, signing, saving and resending a signed operation | | ✅ done |
| **Person 3** – _TODO name_ | 4.0 | R9–R10 / T9–T10 | operation identifier in history (if needed in the contract) | ticket history view | independent program verifying state via RPC | ✅ done |
| **Person 4** – _TODO name_ | 4.5–5.0 | R11–R14 / T11–T14 | – | RPC selection and failover | Base Sepolia deploy, faucets, comparing 2 sources, conflict scenario, reading the finalized block | ✅ done locally, Base Sepolia run still to do |
| **Everyone** | | | | | README, `docs/DEMO.md` – each person describes their own tests | T9–T14 described, T1–T8 still to do |

Per-requirement status: [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md).

### Order of work

1. **Start (Person 1):** working R1–R6 contract + client skeleton – the base for everyone else.
2. **In parallel meanwhile:**
   - Person 2 – choose the signing library and the key storage approach
   - Person 3 – verifier prototype on a local Hardhat node
   - Person 4 – RPC provider accounts, collecting testnet tokens from faucets
3. **After the base:** everyone adds their changes on a separate branch via pull request (small, frequent changes).

## Repository structure

| Directory | Contents | Contributors |
|---|---|---|
| [`contracts/`](contracts/) | `ConcertTickets` smart contract (Hardhat + TypeScript), tests, deploy | Person 1 (base), Person 2, Person 3 |
| [`client/`](client/) | User interface | Person 1 (skeleton), Person 2, Person 3, Person 4 |
| [`verifier/`](verifier/) | Independent state verification | Person 3 |
| [`scripts/demo/`](scripts/demo/) | RPC, testnet deploy, T11–T14 scenarios | Person 4 |
| [`docs/`](docs/) | Requirements matrix, presentation script | everyone |

## Asset model

| Field | Description |
|---|---|
| `ticketId` | Unique identifier (counter in the contract: 1, 2, 3…) |
| `owner` | Owner address |
| `status` | `ACTIVE` \| `REDEEMED` |
| `concertId` | Concert the ticket was issued for |
| `nonce` | Owner operation counter – protection against replay and conflicts (added by Person 2) |

## Prerequisites

- Node.js 22.12+ and npm (Vite 8 requires at least 22.12)
- A modern browser
- Base Sepolia only: a relayer key with testnet ETH in `.env` (see [`.env.example`](.env.example))

## Running

### Local (Person 1 skeleton)

Three terminals, in this order:

```powershell
cd contracts; npm ci; npm run node
```
```powershell
cd contracts; npm run deploy:local
```
```powershell
cd client; npm ci; npm run dev
```

Open http://localhost:5173. Or all at once: `.\scripts\dev-up.ps1 -Install`.

Independent verifier (R10, also T11 / T14): `cd verifier; npm ci; npm run verify -- --ticket 1`.

### Base Sepolia

```powershell
copy .env.example .env                       # fill in the relayer key, get testnet ETH for its address
cd contracts; npm run deploy:base-sepolia    # fresh contract, writes client/public/deployment.json
cd ..\client; npm run dev                    # the client follows deployment.json (chain 84532)
```

`npm run deploy:local` switches the client back to the local chain.

Details per component:

1. Contract – see [`contracts/README.md`](contracts/README.md)
2. Client – see [`client/README.md`](client/README.md)
3. Verifier – see [`verifier/README.md`](verifier/README.md)
4. Demo – see [`scripts/demo/README.md`](scripts/demo/README.md)

## Presentation

T1–T14 scenario and pre-presentation checklist: [`docs/DEMO.md`](docs/DEMO.md).
Requirements matrix: [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md).
