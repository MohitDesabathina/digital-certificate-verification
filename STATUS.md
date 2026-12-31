# Development notes

GitHub records December 30, 2026 (UTC) as the creation date of this repository. Earlier commit dates include reconstructed milestones and cannot establish the original development timeline.

OpenAI Codex assisted with documentation and CI configuration. See the [workflow](.github/workflows/ci.yml) for the checks it runs and [GitHub Actions](https://github.com/MohitDesabathina/digital-certificate-verification/actions/workflows/ci.yml) for results by commit. The [benchmark notes](BENCHMARK.md) describe the available measurements.

## Historical log

The entries below retain the original build notes. Pending tasks, local paths and packaging results reflect those runs. Some referenced files are outside this repository. Follow the [README](README.md) for current instructions.

# App 04

Verifying. New directory after checking the portfolio and approved scope. No previous implementation was present. Initial specification and self-review in SPEC.md. No independent review.

## Registry checkpoint

Node 24.22.3 Windows archive matched the release SHA-256. bootstrap.ps1, npm.cmd install --ignore-scripts --no-audit --no-fund --fetch-retries=1, and npm.cmd install --save-exact @openzeppelin/contracts@5.4.0 --ignore-scripts --no-audit --no-fund exited 0. Lock generated. npm warned about transitive uuid 9.0.1. Audit still pending.

npx.cmd hardhat test --no-compile initially exited 1 on missing src/chain.ts. After local solc-js integration, two tests failed because Hardhat displayed raw revert selectors. Tests now assert the exact ABI selectors. node_modules/.bin/tsc.cmd --noEmit and npx.cmd hardhat test --no-compile with npm offline exited 0 in 5.361 s combined, two passing Node tests. The in-memory compiler uses pinned solc 0.8.30 and OpenZeppelin imports. Admin-only registration, suspension, issuer-scoped roots, proof validation, sibling independence and irreversible revocation passed. No compiler download.

## Disclosure checkpoint

Pinned jsqr 1.4.0 for a real QR decoding test. Initial npx.cmd hardhat test --no-compile exit 1 from missing presentation module. Adjusted TypeScript to ES2024 for Node 24 string validation and imported the CommonJS decoder via createRequire. node_modules/.bin/tsc.cmd --noEmit and npx.cmd hardhat test --no-compile exited 0 in 6.687 s combined, four passing. The new cases verify salted field proofs and issuer-bound batch membership against the contract, reject edits and foreign instances, exclude omitted values and salts, and decode a QR raster from 100 synthetic diplomas.

## Journal checkpoint

Added src/store.ts with a serialized SQLite journal, instance binding, chained record digests, request replay, state validation and reconstruction of the local chain after a failed database commit. Synthetic records and salts remain local. Digests detect accidental corruption, not a malicious local administrator.

npx.cmd hardhat test --no-compile exited 1 before the store module existed. node_modules/.bin/tsc.cmd --noEmit and npx.cmd hardhat test --no-compile exited 0 in 5.321 s combined, seven passing tests. Added three cases for duplicate commands, repeated reopen with suspended and revoked credentials, injected journal failure after mining, and unchanged corrupt, future and foreign files.

## HTTP, UI and audit checkpoint

src/http.ts serves separate loopback issuer and verifier origins. React issuer desk supports registry changes, batch generation, selection and permanent revocation confirmation. The verifier receives only shared claims. Type checking and npx.cmd hardhat test --no-compile exited 0 with eight tests, including HTTP errors, selective disclosure, restart and revoked link. esbuild bundle exit 0. node scripts/browser.mjs exited 0 in 6.829 s. Tab and Enter enabled an issuer, issued three diplomas and generated a two-field presentation. Clicked revocation confirmation, then verified the same URL as revoked. Inspected docs/desk-light.png and desk-dark.png plus valid-mobile.png and revoked-mobile.png. Synthetic Chrome artifacts in .runtime/browser-2XZG5K.

npm.cmd audit --json exited 1 with 11 affected packages through tmp, uuid and zod. Tested overrides in .runtime/trial-4ce675f. npm audit returned zero matches and all eight contract/service tests passed. Promoted the patched set, preserving the original modules outside the source export. See docs/audit-initial.json and audit-patched.json. Overrides exceed some upstream ranges, so rerun tests when updating them.

./setup.bat offline initially failed to locate Get-FileHash. Added Windows PowerShell module path locally. Recheck exited 0 with Node 24.22.3 and solc-js 0.8.30. ./verify.bat fast exited 0 in 22.299 s with type checks, bundle and eight tests.

## Verification and release checkpoint

- node scripts/benchmark.mjs exited 0. Thirty local transactions issued 1,110 synthetic diplomas. All 500 verification requests passed, p95 16.664 ms. See docs/samples.json and BENCHMARK.md.
- Git Bash --posix -n exited 0 for setup.sh, tools.sh, run.sh and verify.sh. macOS is not runtime-verified.
- node scripts/recovery.mjs exit 0, interrupted worker, replay, lock and changed journal rejection. ./verify.bat full exited 0 in 24.374 s, eight tests plus recovery and browser. Tested with the patched dependency set.
- ./scripts/release.ps1 initial copy .runtime/r-0add2570f2 failed in setup after 3.337 s. Legacy Windows PowerShell ZIP extraction hit a long npm path. Correction 1 uses system tar relative to the project cache. Same offline release command exited 0 at .runtime/r-cc0b612447 with 47 identical files. Before review documentation, the two ZIPs matched F50DA84373AC598BC492ECBB3DE5675892ADB205E74D0E72991B624B86607419.
- Missing Node and altered archive failed as expected in 722 and 1007 ms. Offline setup, fast, full and actual run.bat twice via launcher.ps1 exited 0 in 51526, 6436, 14400 and 6028 ms respectively. Full included eight tests, recovery and browser. The copy was rebuilt from the ZIP, the pinned Node archive and npm content cache alone. No existing node_modules or ledger was copied. Logs and SHA-256 files are retained beside folio.zip.

## Evidence matrix

| Requirement | Executed evidence |
|---|---|
| C1 | test/registry.ts registration permissions, suspension and duplicate commands |
| C2 | test/registry.ts transaction input size and event count, test/presentation.ts batch generation, scripts/benchmark.mjs |
| C3 | test/registry.ts and test/http.ts membership, revocation, siblings, reopening |
| C4 | test/presentation.ts salted claims, malformed data and decoded QR. test/http.ts disclosure and origin boundaries |
| C5 | scripts/browser.mjs keyboard and click flows. docs/desk-*.png and docs/*-mobile.png inspected |
| C6 | test/store.ts, scripts/recovery.mjs, test/http.ts and scripts/launcher.ps1 |
| C7 | node.lock, package-lock.json, npm audit and scripts/release.ps1. Windows offline checks passed. Final online and offline evidence belongs beside the exact candidate |

## Clean online and offline candidate

PowerShell 7 ./scripts/release.ps1 -Online exited 0 at .runtime/r-29252da171. Both ZIP builds matched SHA-256 BD9B77776F549F89F4946366711EE70D3887D016C63183675BA298707ED1EC70. All 47 source entries matched before and after each copy. Direct ZIP inspection verified entry hashes, exclusion of runtime, database, dependency and log files, and absence of the local owner path. This snapshot predates this status entry and the review draft.

| Stage | Exit | ms |
|---|---:|---:|
| Missing Node, altered archive | 1 each expected | 729, 672 |
| Online café setup, fast, full | 0 each | 52522, 5929, 18248 |
| Offline café rebuilt setup, fast, full | 0 each | 48184, 7293, 13946 |
| Launcher save and reopen | 0 | 5455 |

Each fast includes type checking, browser bundle and eight Hardhat tests. Each full adds interrupted process recovery and Chrome. See commands.jsonl, per-stage logs, before.sha256, online-after.sha256, offline-after.sha256, after.sha256 and zip.sha256 adjacent to the candidate. The documentation-inclusive review snapshot has separate external hashes and stage results.

## Next action

Await independent review of the supplied tree and evidence. Compare the review candidate with .runtime/r-29252da171/before.sha256 for documentation-only differences. No independent PASS yet.
