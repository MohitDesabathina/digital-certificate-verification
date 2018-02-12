import { defineConfig } from "hardhat/config";
import ethers from "@nomicfoundation/hardhat-ethers";
import nodeTest from "@nomicfoundation/hardhat-node-test-runner";

export default defineConfig({
  plugins: [ethers, nodeTest],
  solidity: "0.8.30",
  paths: { cache: ".runtime/cache", artifacts: ".runtime/artifacts" },
  networks: { local: { type: "edr-simulated", chainId: 31337 } }
});
