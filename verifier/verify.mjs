#!/usr/bin/env node
// R10 / T10: independent check of one ticket - owner, status and history read straight from a
// blockchain node over JSON-RPC, without the client. Own minimal ABI; the only dependency is ethers.
// T11: run it twice with two different --rpc. T14: the same with --block finalized.
//
//   npm run verify -- --ticket 1 [--rpc <url>] [--block latest|finalized|<number>] [--contract <address>] [--from-block <n>]
import { readFileSync } from "node:fs";
import { Contract, Interface, JsonRpcProvider, toBeHex, zeroPadValue } from "ethers";

const ABI = [
  "function getTicket(uint256 ticketId) view returns (tuple(uint256 concertId, address owner, uint8 status, uint256 nonce))",
  "event Issued(uint256 indexed ticketId, uint256 indexed concertId, address indexed to)",
  "event Transferred(uint256 indexed ticketId, address indexed from, address indexed to)",
  "event Redeemed(uint256 indexed ticketId, address indexed owner)",
  "error TicketNotFound(uint256 ticketId)",
];
const STATUS = ["NONE", "ACTIVE", "REDEEMED"];
const TYPES = { Issued: "ISSUE", Transferred: "TRANSFER", Redeemed: "REDEEM" };

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
};

try {
  // only *where* to look (contract address, deploy block) - no state is read from this file
  let deployment = {};
  try {
    deployment = JSON.parse(readFileSync(new URL("../client/public/deployment.json", import.meta.url), "utf8"));
  } catch {}

  const rpc = arg("rpc", "http://127.0.0.1:8545");
  const address = arg("contract", deployment.address);
  const fromBlock = Number(arg("from-block", deployment.deployBlock ?? 0));
  const ticketId = BigInt(arg("ticket", "1"));
  const blockTag = arg("block", "latest");

  const chainId = await fetch(rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
  })
    .then((r) => r.json())
    .then((j) => Number(j.result));
  const provider = new JsonRpcProvider(rpc, chainId, { staticNetwork: true });
  const contract = new Contract(address, ABI, provider);

  // every read below refers to this one block
  const block = await provider.getBlock(/^\d+$/.test(blockTag) ? Number(blockTag) : blockTag);
  console.log(`RPC       ${rpc} (chain ${chainId})`);
  console.log(`Block     ${blockTag}: #${block.number} ${block.hash}`);
  console.log(`Contract  ${address}\n`);

  const t = await contract.getTicket(ticketId, { blockTag: block.number });
  console.log(`Ticket #${ticketId}: owner ${t.owner}, status ${STATUS[Number(t.status)]}, nonce ${t.nonce}\n`);

  // history from the events; public RPCs limit the block range of one query - ask in ranges
  const topics = [Object.keys(TYPES).map((n) => contract.interface.getEvent(n).topicHash), zeroPadValue(toBeHex(ticketId), 32)];
  const logs = [];
  let chunk = 10_000;
  for (let start = fromBlock; start <= block.number; ) {
    const end = Math.min(start + chunk - 1, block.number);
    try {
      logs.push(...(await provider.getLogs({ address, topics, fromBlock: start, toBlock: end })));
      start = end + 1;
    } catch (e) {
      if (chunk === 1) throw e;
      chunk = Math.ceil(chunk / 2);
    }
  }

  console.log(`History: ${logs.length} operation(s), blocks ${fromBlock}-${block.number}`);
  for (const log of logs) {
    const { name, args } = contract.interface.parseLog(log);
    const who = name === "Issued" ? `-> ${args.to}` : name === "Transferred" ? `${args.from} -> ${args.to}` : `owner ${args.owner}`;
    console.log(`  block ${log.blockNumber}  ${TYPES[name].padEnd(8)}  ${who}  op ${log.transactionHash}:${log.index}`);
  }
} catch (e) {
  let reason = e.shortMessage ?? e.message;
  try {
    if (e.data) reason = new Interface(ABI).parseError(e.data)?.name ?? reason; // e.g. TicketNotFound
  } catch {}
  console.error(`ERROR: ${reason}`);
  process.exitCode = 1;
}
