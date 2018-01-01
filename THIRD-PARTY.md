# Dependencies and synthetic data

The source package excludes the Node distribution, downloaded dependencies, generated JavaScript, chain state, credentials and caches. Node 24.22.3 archive digests come from https://nodejs.org/dist/v24.22.3/SHASUMS256.txt. See LICENSE in the extracted runtime for notices.

The npm lock pins 190 package entries with integrity values, including optional platform variants. License identifiers are recorded per package in package-lock.json. memorystream 0.3.1 uses the older licenses field in its package metadata and includes an MIT license. The lock otherwise declares MIT, ISC, MPL-2.0, Apache-2.0, 0BSD and a combined Apache-2.0 and MIT expression. Consult the respective packages for full terms before redistribution.

The initial npm audit reported 11 affected packages through tmp, uuid and zod. Exact overrides in package.json produced zero findings in the follow-up. The change exceeds several upstream dependency ranges. Both audit outputs are under docs. The overrides passed the exercised local workflows. Untested Hardhat features may behave differently. The npm audit only covers published advisories in its database.

All institution names, diplomas, identifiers, example results and browser captures are synthetic. Hardhat simulated accounts are for local development only. Never fund them or use them outside this demo.
