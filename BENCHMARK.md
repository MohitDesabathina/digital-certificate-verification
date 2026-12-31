# Local performance

Run node scripts/benchmark.mjs under the pinned Node 24.22.3. Raw timings, gas and host metadata are in [samples.json](docs/samples.json). Windows 10.0.26300, i5-12500T, 12 logical processors, 16,845,889,536 bytes RAM. One client, sequential loopback requests on a newly deployed simulated chain with a local SQLite store. Each batch includes proofs, a local transaction and durable journal insertion. Tests use synthetic identifiers and fresh random salts. The verification sample cycles through 30 two-field links, one per batch, after 1,110 credentials have been issued.

| Action | Samples | p50 ms | p95 ms | p99 ms | Gas range |
|---|---:|---:|---:|---:|---:|
| Issue 1 | 10 | 36.25 | 88.49 | 88.49 | 48051–48063 |
| Issue 10 | 10 | 66.84 | 92.66 | 92.66 | 48051–48063 |
| Issue 100 | 10 | 445.99 | 683.55 | 683.55 | 48051–48063 |
| Verify | 500 | 7.64 | 16.66 | 27.98 | Read only |

Nearest rank. With ten samples, p95 and p99 both select the maximum. No rejected requests. The local verification p95 passed the 250 ms target. Browser rendering, public networks, QR generation and chain replay on startup are outside the timed calls.

The committed JSON is a snapshot. A new run writes `.runtime/bench-*/samples.json` in a separate directory.
