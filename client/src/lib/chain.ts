// Blockchain access layer: deployment manifest, provider, relayer, contract reads.
// R7: the holders' keys live in the browser (lib/keystore), not here - this module only provides
// the relayer, i.e. the account that sends the transactions and pays the gas.
// Person 4 adds a second RPC endpoint and failover (R12).
import { Contract, Interface, JsonRpcProvider, type JsonRpcSigner } from "ethers";
import artifact from "../../../contracts/artifacts/contracts/ConcertTickets.sol/ConcertTickets.json";

export const RPC_URL: string = import.meta.env.VITE_RPC_URL ?? "http://127.0.0.1:8545";
export const contractInterface = new Interface(artifact.abi);

export const USER_NAMES = ["Organizer", "Alice", "Bob", "Charlie"] as const;
export type UserName = (typeof USER_NAMES)[number];

/** One of the four participants as the UI sees them. */
export interface Identity {
  name: UserName;
  /** empty when this browser holds no key for the holder yet */
  address: string;
  /** true when the key can sign right now (organizer: always, holders: after unlocking) */
  unlocked: boolean;
}

/** Which key authorizes an operation - or `none`, to show an unauthorized attempt (T7). */
export type AuthorizeAs = UserName | "none";

/** R7: the account that submits transactions and pays the gas - not the one that authorizes. */
export interface Relayer {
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
  /** R8: nonce the next authorization for this ticket has to be signed with */
  nonce: bigint;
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
  relayer: Relayer;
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

  // account 0 of the node is the organizer and also the relayer for everyone's operations
  const accounts = await provider.listAccounts();
  if (accounts.length === 0) throw new Error(`The node at ${RPC_URL} exposes no accounts.`);
  const relayer: Relayer = { address: accounts[0].address, signer: accounts[0] };

  const contract = new Contract(deployment.address, artifact.abi, provider);
  return { provider, contract, deployment, relayer };
}

// ---------- reads ----------

export async function readTicket(contract: Contract, id: bigint): Promise<Ticket> {
  const t = await contract.getTicket(id);
  return { id, concertId: t.concertId, owner: t.owner, status: STATUS[Number(t.status)], nonce: t.nonce };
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
