// R9: history of one ticket, rebuilt from the contract's events.
// ticketId is the first indexed field of Issued / Transferred / Redeemed, so one eth_getLogs filter
// returns exactly this ticket's operations, oldest first. Operation id = txHash:logIndex.
import { toBeHex, zeroPadValue, type Log, type Provider } from "ethers";
import { contractInterface } from "./chain";

export interface HistoryEntry {
  opId: string;
  type: "ISSUE" | "TRANSFER" | "REDEEM";
  ticketId: bigint;
  /** previous owner; for REDEEM the owner who used the ticket */
  from: string | null;
  to: string | null;
  block: number;
}

const TYPES = { Issued: "ISSUE", Transferred: "TRANSFER", Redeemed: "REDEEM" } as const;
const TOPICS = Object.keys(TYPES).map((name) => contractInterface.getEvent(name)!.topicHash);

export async function readHistory(provider: Provider, address: string, ticketId: bigint, fromBlock: number) {
  const toBlock = await provider.getBlockNumber();
  const filter = { address, topics: [TOPICS, zeroPadValue(toBeHex(ticketId), 32)] };

  // Public RPCs limit how many blocks one query may cover - ask in ranges, halving after a refusal.
  const logs: Log[] = [];
  let chunk = 10_000;
  for (let start = fromBlock; start <= toBlock; ) {
    const end = Math.min(start + chunk - 1, toBlock);
    try {
      logs.push(...(await provider.getLogs({ ...filter, fromBlock: start, toBlock: end })));
      start = end + 1;
    } catch (e) {
      if (chunk === 1) throw e;
      chunk = Math.ceil(chunk / 2);
    }
  }

  return logs.map((log): HistoryEntry => {
    const { name, args } = contractInterface.parseLog(log)!;
    const type = TYPES[name as keyof typeof TYPES];
    return {
      opId: `${log.transactionHash}:${log.index}`,
      type,
      ticketId: args.ticketId,
      from: type === "ISSUE" ? null : type === "TRANSFER" ? args.from : args.owner,
      to: type === "REDEEM" ? null : args.to,
      block: log.blockNumber,
    };
  });
}
