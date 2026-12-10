import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // RPC endpoints and relayer keys live in the repo-root .env, shared with contracts/ (see .env.example)
  envDir: "..",
  server: {
    port: 5173,
    // allow importing the compiled contract ABI from ../contracts/artifacts
    fs: { allow: [".."] },
  },
});
