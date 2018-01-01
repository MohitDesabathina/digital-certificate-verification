# Digital Certificate Verification

App 04 belongs to the 2018 portfolio period. Implementation started December 2026. Synthetic local diplomas only. The approved stack is Solidity, Hardhat, TypeScript and React. No public RPC, real wallet, real learner data or Docker.

## Acceptance

| ID | Behavior | Evidence required |
|---|---|---|
| C1 | Only the administrator can register or suspend issuers. New issuance requires active registration. | Contract authorization, suspension and duplicate tests |
| C2 | An issuer anchors one batch root for one or more unique synthetic diplomas. No identifying field appears in transaction input or events. | Inspect receipts, proofs, unrelated batch and invalid input |
| C3 | Verify membership and allow the original issuer to permanently revoke an individual credential, including after suspension. Keep siblings unaffected. | Wrong issuer, replay, cross-batch, revoked, suspended and reinstated tests |
| C4 | Independently salted fields support selective disclosure. Public verifier accepts a self-contained presentation via QR fragment or pasted payload. | No hidden values or salts in presentation, altered field rejection, decoded QR round trip |
| C5 | Browser provides issuance, issuer management, revocation and verification with accessible controls and explicit validity states. | HTTP integration, keyboard workflow, inspected screenshots |
| C6 | Local state survives restart. Unknown chain, invalid proof, corrupt store or unavailable verifier must never display valid. | Reopen, rollback, malformed input and interrupted operation tests |
| C7 | Pinned app-local Node, npm lock, local solc-js and cached packages. No remote compiler during verify or run. | Fresh online and offline setup in paths with spaces and Unicode, fast and full tests, dependency audit and deterministic export |

## Design

The loopback service controls an in-process Hardhat simulated chain and uses its published development identities. The browser never needs a private key. Use an administrator and distinct test issuers. Only commitments, public addresses and registry flags go on chain. A batch root binds an issuer to credential commitments. Each credential binds a random ID to a field tree. The verifier checks every disclosed field, credential membership, issuer status and revocation. QR payloads live after the URL fragment delimiter. Localhost QR links require the same local instance.

Use a single serialized writer and a local SQLite journal to reconstruct the local deployment at restart. Reject inconsistent or newer stores. The local host controls the journal and the chain. This is a demonstration of verification rules, not an external trust anchor. Keep local state, caches, logs and binaries outside exports. Never log diploma bodies or presentations.

## Measurement and review

Benchmark batch sizes 1, 10 and 100 with gas, raw elapsed times and p50/p95/p99. Measure 500 verification requests on a populated registry. Target under 250 ms p95 for local verification and under 60 s for fast checks. Record hardware, runtime, commands, sizes and samples. Record platform limitations, notices, negative tests and independent audit status.

## Initial self-review

A single hash of every field would force full disclosure. Independent salts and field proofs allow revealing a subset. Batch membership alone cannot authorize revocation. Bind every state change to its original issuer and permanently remember revocations. Registry suspension is reversible and distinct from revocation. A restarted local chain requires an explicit persistence policy. The demo cannot establish that a real university issued a credential.
