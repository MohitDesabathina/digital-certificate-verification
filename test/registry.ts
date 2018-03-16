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

test("proof, suspension and permanent issuer-specific revocation", async t => {
  const { chain, contract, accounts, as } = await deploy();
  t.after(() => chain.close());
  const [,issuer,other] = accounts;
  for (const account of [issuer,other]) await (await contract.setIssuer(account.address,true)).wait();
  const ids = [id("synthetic-A"), id("synthetic-B")];
  const tree = StandardMerkleTree.of(ids.map(x=>[issuer.address,x]), ["address","bytes32"]);
  const args = (i:number) => [issuer.address, tree.root, ids[i], tree.getProof(i)] as const;
  const status = (i:number) => contract.status(...args(i));
  assert.equal(await status(0),0n);
  const tx = await as(issuer).issue(tree.root);
  const receipt = await tx.wait();
  assert.equal(tx.data.length,74);
  assert.equal(receipt.logs.length,1);
  assert.equal(await status(0),1n);
  assert.equal(await contract.status(issuer.address,tree.root,id("changed"),tree.getProof(0)),0n);
  await assert.rejects(as(other).revoke(tree.root,ids[0],tree.getProof(0)),selector("NotMember"));
  await assert.rejects(as(issuer).revoke(tree.root,ids[0],[]),selector("NotMember"));
  await (await contract.setIssuer(issuer.address,false)).wait();
  assert.equal(await status(0),2n);
  await assert.rejects(as(issuer).issue(id("other")),selector("Inactive"));
  await (await as(issuer).revoke(tree.root,ids[0],tree.getProof(0))).wait();
  assert.equal(await status(0),3n);
  await assert.rejects(as(issuer).revoke(tree.root,ids[0],tree.getProof(0)),selector("AlreadyRevoked"));
  await (await contract.setIssuer(issuer.address,true)).wait();
  assert.equal(await status(0),3n);
  assert.equal(await status(1),1n);
  const second=StandardMerkleTree.of([[issuer.address,ids[0]]],["address","bytes32"]);
  await (await as(issuer).issue(second.root)).wait();
  assert.equal(await contract.status(issuer.address,second.root,ids[0],[]),3n);
});
