import { test } from "node:test";
import assert from "node:assert/strict";
import { StandardMerkleTree } from "@openzeppelin/merkle-tree";
import { ZeroAddress, ZeroHash, id } from "ethers";
import { deploy } from "../src/chain.ts";

// solc-js compiles in memory, so Hardhat has no on-disk ABI to label revert data.
const selector=(name:string)=>new RegExp("return data: "+id(name+"()").slice(0,10)+"\\)");
test("administrator controls eligibility and unauthorized anchors fail", async t => {
  const { chain, contract, accounts, as } = await deploy();
  t.after(() => chain.close());
  const [,issuer,other] = accounts;
  const root = id("unregistered");
  await assert.rejects(as(other).setIssuer(issuer.address,true),selector("AdminOnly"));
  await assert.rejects(contract.setIssuer(ZeroAddress,true),selector("InvalidAddress"));
  await assert.rejects(as(issuer).issue(root),selector("Inactive"));
  await (await contract.setIssuer(issuer.address,true)).wait();
  await assert.rejects(contract.setIssuer(issuer.address,true),selector("Unchanged"));
  await assert.rejects(as(issuer).issue(ZeroHash),selector("InvalidRoot"));
  await (await as(issuer).issue(root)).wait();
  await assert.rejects(as(issuer).issue(root),selector("Duplicate"));
  assert.equal(await contract.anchored(issuer.address,root),true);
  assert.equal(await contract.anchored(other.address,root),false);
});

