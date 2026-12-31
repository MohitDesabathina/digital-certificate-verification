# Folio · Digital Certificate Verification

Folio checks whether a diploma belongs to an issued batch and whether the issuer has revoked it. The Solidity registry and local presentation verifier let you trace a proof from issuance to invalidation.

[Implementation](contracts/Registry.sol) · [Tests](test/registry.ts) · [Specification](SPEC.md) · [Screenshot](docs/desk-light.png) · [CI runs](https://github.com/MohitDesabathina/digital-certificate-verification/actions/workflows/ci.yml)

[Regression test](https://github.com/MohitDesabathina/digital-certificate-verification/blob/93b87cbb8f5271298bce74c5f1e3757f95a25ac4/test/registry.ts#L26) · Compare the effect of suspending an issuer with permanently revoking one of its certificates.

> **Project history.** The [original specification](https://github.com/MohitDesabathina/digital-certificate-verification/blob/585cc8817fd73ae43f091ee145d61aace93126b1/SPEC.md#L3) uses 2018 as a portfolio label. It records implementation starting in December 2026. Commit dates include reconstructed milestones. Published on GitHub in December 2026. [Development notes](STATUS.md) explain the dates and the scope of the tests.

Use **Find diplomas** on the issuer desk to combine words from the recipient, qualification,
year, institution, serial or batch root. Status counts reflect the search. Changing a filter
clears the selection, QR link and any pending revocation confirmation. Reload for changes made
in other tabs. The desk reuses one in-memory snapshot per journal revision. The separate
verifier checks each presentation independently. Diplomas have no expiration date in this model.

Local synthetic credential registry. Solidity, Hardhat, TypeScript and React. All institutions and awards are fictional. No wallet or public chain is required.

![Issuer desk with three synthetic diplomas](docs/desk-light.png)

[Dark desk](docs/desk-dark.png) · [Valid mobile view](docs/valid-mobile.png) · [Revoked mobile view](docs/revoked-mobile.png)

## Start

| Platform | First install | Run | Verify | Evidence |
|---|---|---|---|---|
| Windows x64 | setup.bat | run.bat | verify.bat fast or verify.bat full | Tested locally |
| macOS arm64 and Intel | sh setup.sh | sh run.sh | sh verify.sh fast or sh verify.sh full | Shell syntax only. macOS is not runtime-verified |

Use a fresh directory. Setup downloads the Node 24.22.3 archive listed in node.lock and runs npm ci with lifecycle scripts disabled. npm verifies the integrity values in package-lock.json. The project imports the pinned solc-js compiler directly. Verification runs the Hardhat tests with --no-compile to avoid the separate downloader. Full verification also needs Google Chrome in its default location. Windows release checks use PowerShell 7.

For offline setup, copy the matching Node archive into .tools and the same platform's populated .tools/npm/_cacache into a fresh source copy. Use setup.bat offline or sh setup.sh offline. Do not copy node_modules across machines. Run verification after installation. Stop the two local listeners with Ctrl+C.

## Try the workflow

1. Open [the issuer desk](http://127.0.0.1:8741/). Enable Northbridge Institute.
2. Choose a qualification and issue a batch of 1 to 100 generated diplomas. The registry stores a single batch root on the simulated chain.
3. Select one credential. Choose the fields to share. Create the QR link and open it in the verifier. The default selection hides recipient and grade.
4. Suspend the issuer and check the link again. Re-enable to restore unrevoked diplomas. Revoke one diploma and confirm. The same link should now report Revoked even after restart.
5. At [the verifier](http://127.0.0.1:8742/verify), paste an existing presentation link or code to check current status.

## Privacy and limits

Loopback ports 8741 and 8742 separate issuer operations from verification. Any local client can operate the demonstration issuer desk. Use synthetic data only. QR links point to this machine's loopback address. Scanning on a different device without the same registry will not work. The URL fragment contains the selected data and proofs. It can appear in browser history. Treat the link as shareable only with intended readers. Repeated presentations may be correlated by commitment. Never fund Hardhat development accounts.

The app retains full records and salts in .runtime/registry.sqlite. SQLite stores a journal used to reconstruct the simulated deployment after restart. A local operator controls both. Verification confirms local membership and status, without proving an institution's external identity. Keep .runtime private. The desk reads all records, and startup replays all transactions. Large catalogues need pagination and checkpoints.

## Evidence

Run PowerShell 7 ./scripts/release.ps1 -Online for two deterministic source ZIPs and separate online and offline installations. Without -Online the script uses the existing npm and Node caches. The printed .runtime folder contains folio.zip, SHA-256 manifests, stage logs and commands.jsonl. Use the ZIP alone for source transfer. See STATUS.md, BENCHMARK.md and THIRD-PARTY.md for evidence and limitations.
