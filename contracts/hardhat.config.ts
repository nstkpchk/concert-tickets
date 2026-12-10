import path from "path";
import { config as loadEnv } from "dotenv";
import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";

// RPC endpoints and the relayer key live in the repo-root .env, shared with the client (see .env.example).
loadEnv({ path: path.resolve(__dirname, "../.env"), quiet: true });

const baseSepoliaRpc = (process.env.VITE_BASE_SEPOLIA_RPC_URLS || "https://base-sepolia-rpc.publicnode.com").split(",")[0].trim();
const relayerKey = process.env.VITE_BASE_SEPOLIA_RELAYER_KEY;

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.28",
    settings: { optimizer: { enabled: true, runs: 200 } },
  },
  networks: {
    // Deployed by the relayer key, so the relayer is also the organizer (issue / createConcert).
    baseSepolia: {
      url: baseSepoliaRpc,
      chainId: 84532,
      accounts: relayerKey ? [relayerKey] : [],
    },
  },
};

export default config;
