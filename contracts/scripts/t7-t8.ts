// T7 + T8 end to end against a running node, without the web client.
//
//   npm run node            (terminal 1)
//   npm run deploy:local    (terminal 2)
//   npm run demo:t7-t8      (terminal 2)
//
// Alice, Bob and Charlie are wallets created here, exactly like the browser creates them:
// their keys never reach the node. Every transaction is submitted by the relayer
// (the organizer account), which proves the sender does not authorize anything.
import { ethers, network } from "hardhat";
import { readFileSync } from "fs";
import path from "path";
import { domainFor, signTransfer } from "../lib/eip712";

const STATUS = ["NONE", "ACTIVE", "REDEEMED"];

function line(result: boolean, text: string) {
  console.log(`${result ? "PASS" : "FAIL"}  ${text}`);
  if (!result) process.exitCode = 1;
}

/** Name of the custom error the contract reverted with, wherever the node put it. */
function revertName(e: any): string {
  if (e?.revert?.name) return e.revert.name;
  const text: string = e?.shortMessage ?? e?.message ?? "";
  return text.match(/custom error '(\w+)/)?.[1] ?? text;
}

/** Runs one operation and reports SUCCESS or REJECTED with the contract's reason. */
async function attempt(label: string, send: () => Promise<any>): Promise<string> {
  try {
    const tx = await send();
    await tx.wait();
    console.log(`  ${label}: SUCCESS`);
    return "SUCCESS";
  } catch (e: any) {
    const name = revertName(e);
    const args: string = (e?.shortMessage ?? e?.message ?? "").match(/custom error '\w+\(([^)]*)\)/)?.[1] ?? "";
    console.log(`  ${label}: REJECTED - ${name}(${args})`);
    return name;
  }
}

async function main() {
  const manifestPath = path.resolve(__dirname, "../../client/public/deployment.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  if (chainId !== manifest.chainId) {
    throw new Error(`deployment.json is for chain ${manifest.chainId}, this node runs ${chainId}. Redeploy.`);
  }

  const [relayer] = await ethers.getSigners();
  const c = await ethers.getContractAt("ConcertTickets", manifest.address);
  const domain = domainFor(chainId, manifest.address);

  // user-side keys - the node never sees them
  const alice = ethers.Wallet.createRandom();
  const bob = ethers.Wallet.createRandom();
  const charlie = ethers.Wallet.createRandom();

  console.log(`network ${network.name} (chain ${chainId}), contract ${manifest.address}`);
  console.log(`relayer  ${relayer.address} (submits every transaction)`);
  console.log(`Alice    ${alice.address}\nBob      ${bob.address}\nCharlie  ${charlie.address}\n`);

  if ((await c.concertCount()) === 0n) {
    await (await c.createConcert("Dawid Podsiadlo", "Tour 2027", 1781222400n)).wait();
  }
  const concertId = await c.concertCount();

  // ---------- T7 ----------
  console.log("T7 - cryptographic authorization");
  const issue = await (await c.issue(concertId, alice.address)).wait();
  const ticketId: bigint = (await c.ticketCount());
  console.log(`  A2 = ticket #${ticketId} issued to Alice in block ${issue!.blockNumber}`);

  const nonce: bigint = await c.nonceOf(ticketId);

  const noSignature = await attempt("transfer A2 -> Bob with NO signature", () =>
    c.connect(relayer).transfer(ticketId, bob.address, nonce, "0x"),
  );
  let t = await c.getTicket(ticketId);
  line(noSignature === "InvalidSignature" && t.owner === alice.address, "unauthorized attempt rejected, A2 still with Alice");

  const charlieSignature = await signTransfer(charlie, domain, ticketId, bob.address, nonce);
  const foreign = await attempt("transfer A2 -> Bob signed by Charlie", () =>
    c.connect(relayer).transfer(ticketId, bob.address, nonce, charlieSignature),
  );
  t = await c.getTicket(ticketId);
  line(foreign === "InvalidSignature" && t.owner === alice.address, "foreign signature rejected, A2 still with Alice");

  // exact content + authorization, kept for T8
  const operation = { ticketId, to: bob.address, nonce, signature: await signTransfer(alice, domain, ticketId, bob.address, nonce) };
  const signed = await attempt("transfer A2 -> Bob signed by Alice", () =>
    c.connect(relayer).transfer(operation.ticketId, operation.to, operation.nonce, operation.signature),
  );
  t = await c.getTicket(ticketId);
  line(signed === "SUCCESS" && t.owner === bob.address, "owner's signature accepted, A2 belongs to Bob");
  line(
    (await c.transferSigner(ticketId, bob.address, nonce, operation.signature)) === alice.address,
    "contract recovers Alice as the signer of that authorization",
  );

  // ---------- T8 ----------
  console.log("\nT8 - reusing the same authorization");
  console.log(`  operation: transfer(ticket ${operation.ticketId}, to ${operation.to}, nonce ${operation.nonce})`);
  console.log(`  signature: ${operation.signature}`);
  const replay = await attempt("resending the identical operation and signature", () =>
    c.connect(relayer).transfer(operation.ticketId, operation.to, operation.nonce, operation.signature),
  );
  t = await c.getTicket(ticketId);
  line(replay === "InvalidNonce", "replay rejected");
  line(t.owner === bob.address && STATUS[Number(t.status)] === "ACTIVE", "A2 still: owner Bob, status ACTIVE");
  line((await c.nonceOf(ticketId)) === nonce + 1n, "ticket nonce advanced exactly once");
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
