import { ethers, network } from "hardhat";
import { mkdirSync, writeFileSync } from "fs";
import path from "path";

async function main() {
  const [organizer] = await ethers.getSigners();
  const c = await ethers.deployContract("ConcertTickets");
  await c.waitForDeployment();
  const receipt = await c.deploymentTransaction()?.wait();

  const address = await c.getAddress();
  console.log("ConcertTickets:", address);
  console.log("Organizer:     ", organizer.address);
  console.log("Deploy block:  ", receipt?.blockNumber);

  // Deployment manifest read by the web client (client/public/deployment.json)
  const manifest = {
    network: network.name,
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    address,
    organizer: organizer.address,
    deployBlock: receipt?.blockNumber ?? 0,
    deployedAt: new Date().toISOString(),
  };
  const outDir = path.resolve(__dirname, "../../client/public");
  mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, "deployment.json");
  writeFileSync(outFile, JSON.stringify(manifest, null, 2) + "\n");
  console.log("Manifest:      ", outFile);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
