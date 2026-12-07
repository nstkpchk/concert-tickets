// Blockchain access layer: deployment manifest, provider, users, contract reads.
// Person 2 replaces the node-held accounts (JsonRpcSigner) with user-side keys (R7).
// Person 4 adds a second RPC endpoint and failover (R12).
import { Contract, Interface, JsonRpcProvider, type JsonRpcSigner } from "ethers";
import artifact from "../../../contracts/artifacts/contracts/ConcertTickets.sol/ConcertTickets.json";

export const RPC_URL: string = import.meta.env.VITE_RPC_URL ?? "http://127.0.0.1:8545";
export const contractInterface = new Interface(artifact.abi);

export const USER_NAMES = ["Organizer", "Alice", "Bob", "Charlie"] as const;
export type UserName = (typeof USER_NAMES)[number];

export interface User {
  name: UserName;
  address: string;
  signer: JsonRpcSigner;
}

/** Written by contracts/scripts/deploy.ts into client/public/deployment.json */
export interface Deployment {
  network: string;
  chainId: number;
  address: string;
  organizer: string;
  deployBlock: number;
  deployedAt: string;
}

export const STATUS = ["NONE", "ACTIVE", "REDEEMED"] as const;
export type Status = (typeof STATUS)[number];

export interface Ticket {
  id: bigint;
  concertId: bigint;
  owner: string;
  status: Status;
}

export interface Concert {
  id: bigint;
  artist: string;
  name: string;
  date: bigint; // unix timestamp (seconds)
}

export interface Chain {
  provider: JsonRpcProvider;
  contract: Contract; // read-only (connected to the provider)
  deployment: Deployment;
  users: User[];
}

async function loadDeployment(): Promise<Deployment> {
  const res = await fetch(`${import.meta.env.BASE_URL}deployment.json`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error("deployment.json not found. Run `npm run deploy:local` in contracts/ and reload the page.");
  }
  return res.json();
}

/** Plain JSON-RPC call, so a stopped node gives a clear error instead of endless ethers retries. */
async function fetchChainId(url: string): Promise<number> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
  });
  const json = await res.json();
  return parseInt(json.result, 16);
}

export async function connectChain(): Promise<Chain> {
  const deployment = await loadDeployment();

  let chainId: number;
  try {
    chainId = await fetchChainId(RPC_URL);
  } catch {
    throw new Error(`Cannot reach the node at ${RPC_URL}. Is \`npm run node\` running in contracts/?`);
  }
  if (chainId !== deployment.chainId) {
    throw new Error(
      `The node runs chain ${chainId}, but deployment.json was made for chain ${deployment.chainId}. Redeploy the contract.`,
    );
  }

  // cacheTimeout -1: always ask the node, so the UI never shows a cached (outdated) state
  const provider = new JsonRpcProvider(RPC_URL, chainId, { staticNetwork: true, cacheTimeout: -1 });

  const code = await provider.getCode(deployment.address);
  if (code === "0x") {
    throw new Error(
      `No contract at ${deployment.address}. The node was probably restarted – run \`npm run deploy:local\` again and reload.`,
    );
  }

  const accounts = await provider.listAccounts();
  if (accounts.length < USER_NAMES.length) {
    throw new Error(`The node exposes only ${accounts.length} accounts, ${USER_NAMES.length} are needed.`);
  }
  const users: User[] = USER_NAMES.map((name, i) => ({
    name,
    address: accounts[i].address,
    signer: accounts[i],
  }));

  const contract = new Contract(deployment.address, artifact.abi, provider);
  return { provider, contract, deployment, users };
}

// ---------- reads ----------

export async function readTicket(contract: Contract, id: bigint): Promise<Ticket> {
  const t = await contract.getTicket(id);
  return { id, concertId: t.concertId, owner: t.owner, status: STATUS[Number(t.status)] };
}

export async function readAllTickets(contract: Contract): Promise<Ticket[]> {
  const count: bigint = await contract.ticketCount();
  const ids = Array.from({ length: Number(count) }, (_, i) => BigInt(i + 1));
  return Promise.all(ids.map((id) => readTicket(contract, id)));
}

export async function readAllConcerts(contract: Contract): Promise<Concert[]> {
  const count: bigint = await contract.concertCount();
  const ids = Array.from({ length: Number(count) }, (_, i) => BigInt(i + 1));
  return Promise.all(
    ids.map(async (id) => {
      const c = await contract.getConcert(id);
      return { id, artist: c.artist, name: c.name, date: c.date };
    }),
  );
}
