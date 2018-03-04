import { readFileSync } from "node:fs";
import { network } from "hardhat";
import { Contract, ContractFactory } from "ethers";
import type { ContractRunner } from "ethers";
import solc from "solc";

function compile() {
  if (!solc.version().startsWith("0.8.30+")) throw Error("Wrong compiler");
  const input = {
    language: "Solidity",
    sources: { "Registry.sol": { content: readFileSync("contracts/Registry.sol","utf8") } },
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: "cancun",
      outputSelection: { "*": { "*": ["abi","evm.bytecode.object"] } }
    }
  };
  const output = JSON.parse(solc.compile(JSON.stringify(input), {
    import(path:string) {
      if (!/^@openzeppelin\/contracts\/utils\/(?:cryptography\/)?\w+\.sol$/.test(path))
        return {error:"Unexpected Solidity import"};
      return {contents:readFileSync("node_modules/"+path,"utf8")};
    }
  }));
  for (const diagnostic of output.errors ?? []) {
    if (diagnostic.severity==="error") throw Error(diagnostic.formattedMessage);
  }
  return output.contracts["Registry.sol"].Registry;
}

let compiled: ReturnType<typeof compile>;
export async function deploy() {
  compiled ??= compile();
  const chain=await network.create("local");
  try {
    const accounts=await chain.ethers.getSigners();
    const factory=new ContractFactory(compiled.abi,compiled.evm.bytecode.object,accounts[0]);
    const deployment=await factory.deploy();
    await deployment.waitForDeployment();
    const address=await deployment.getAddress();
    const as=(runner:ContractRunner)=>new Contract(address,compiled.abi,runner);
    return { chain, accounts, address, as, contract:as(accounts[0]) };
  } catch (error) {
    await chain.close();
    throw error;
  }
}
