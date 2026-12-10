// Blockchain access layer: deployment manifest, RPC endpoints, relayer, contract reads.
// R7: the holders' keys live in the browser (lib/keystore), not here - this module only provides
// the relayer, i.e. the account that sends the transactions and pays the gas.
// R12: two RPC endpoints with failover (lib/rpc).
import { Contract, Interface, Wallet } from "ethers";
import artifact from "../../../contracts/artifacts/contracts/ConcertTickets.sol/ConcertTickets.json";
import { FailoverProvider } from "./rpc";

export const contractInterface = new Interface(artifact.abi);

// Endpoints and relayer key per chain. Base Sepolia values come from the repo-root .env (.env.example).
// Locally both endpoints are the same node, and the relayer is Hardhat's publicly known test account #0.
const NETWORKS: Record<number, { rpcUrls: string; relayerKey: string | undefined }> = {
  31337: {
    rpcUrls: "http://127.0.0.1:8545,http://localhost:8545",
    relayerKey: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  },
  84532: {
    rpcUrls: import.meta.env.VITE_BASE_SEPOLIA_RPC_URLS ?? "",
    relayerKey: import.meta.env.VITE_BASE_SEPOLIA_RELAYER_KEY,
  },
};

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
  signer: Wallet;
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
  provider: FailoverProvider;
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

export async function connectChain(): Promise<Chain> {
  const deployment = await loadDeployment();
  const config = NETWORKS[deployment.chainId];
  if (!config?.rpcUrls || !config.relayerKey) {
    throw new Error(`No RPC endpoints / relayer key for chain ${deployment.chainId} – see .env.example.`);
  }

  const urls = config.rpcUrls.split(",").map((u) => u.trim());
  const provider = new FailoverProvider(urls, deployment.chainId);

  const chainId = Number(await provider.send("eth_chainId", []));
  if (chainId !== deployment.chainId) {
    throw new Error(`The RPC runs chain ${chainId}, but deployment.json was made for chain ${deployment.chainId}.`);
  }
  const code = await provider.getCode(deployment.address);
  if (code === "0x") {
    throw new Error(
      `No contract at ${deployment.address}. The node was probably restarted – run \`npm run deploy:local\` again and reload.`,
    );
  }

  // the relayer (= organizer, it deployed the contract) sends everyone's transactions
  const signer = new Wallet(config.relayerKey, provider);
  const relayer: Relayer = { address: signer.address, signer };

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
