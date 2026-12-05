# Verification report

Testing took place in Codex Cloud on 5 December 2026 using Debian 13 x86-64, Node.js 24.22.3, npm 11.19.1 and system Chromium 156.0.8078.79. A lockfile installation, strict TypeScript check, ESLint, formatting check and Vite production build succeeded. The local development server rendered the practice screen. The npm dependency audit reported zero known vulnerabilities.

## Automated results

| Check                                                                  | Observed result                                                                                                               |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Vitest domain, property, statistical, component and integration suites | 53 passed across 7 files                                                                                                      |
| V8 coverage of application logic                                       | 91.93% statements, 87.23% branches                                                                                            |
| Scoring                                                                | 100% statements and branches                                                                                                  |
| Scheduling                                                             | 98.24% statements, 100% branches                                                                                              |
| Backup validation and merge                                            | 100% statements and branches                                                                                                  |
| Playwright against the production build                                | 8 Chromium tests passed                                                                                                       |
| Axe scans                                                              | No violations for the configured A/AA rules in the three primary views at 390, 820 and 1440 pixels wide, and in dark Settings |

Coverage gates are enforced in vite.config.ts. The accessibility results cover the states, browser and rules exercised. Screen-reader and physical-device checks remain open. Firefox and WebKit projects are configured in CI. The package-download proxy returned HTTP 403 for their Playwright binaries. The cloud draft requests cdn.playwright.dev and playwright.download.prss.microsoft.com. Those two browser suites still need execution once downloads are allowed.

## Traceability

| Requirement                                                                 | Implementation                                             | Verification                                                                                       |
| --------------------------------------------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Ordered domain, valid input and orientation independence                    | domain/multiplication.ts                                   | domain.test.ts, scheduler.test.ts, interface.test.tsx                                              |
| Evidence caps, timing thresholds, recent recovery and same-day practice     | domain/scoring.ts and config.ts                            | domain.test.ts, scheduler.test.ts and generated profiles                                           |
| Interleaving, delayed retries, empty categories, fairness and review stages | domain/scheduler.ts and scoring.ts                         | scheduler.test.ts with seeded simulations and five-standard-error category bounds; offline journey |
| No duplicate or partial writes; recoverable session                         | data/store.ts and services/useLearning.ts                  | storage.test.ts, data-integrity.test.ts, failure.test.tsx and two-tab browser journey              |
| Pause, finish, abandon, valid timing and keyboard/keypad feedback           | ui/Practice.tsx                                            | interface.test.tsx, failure.test.tsx and browser interruption journey                              |
| Means, coverage, times tables, matrix, fact details and trends              | ui/Progress.tsx                                            | empty, partial and fully mastered component fixtures; browser fact inspection                      |
| Portable export, strict import, atomic restore and conflict handling        | data/backup.ts, services/exportFile.ts and ui/Settings.tsx | data-integrity.test.ts, storage.test.ts, platform.test.tsx and offline backup journey              |
| Offline reopen, responsive navigation, update safety                        | manifest, cache builder and usePwa.ts                      | journeys.spec.ts, update.spec.ts and platform.test.tsx                                             |
| Installation, native sharing and storage eviction on real devices           | manifest, icons and settings                               | Physical checks in manual.md                                                                       |
| Reproducible release                                                        | package-lock.json and .github/workflows/verify.yml         | Local installation, format, lint, types, coverage, audit and build                                 |

The update test serves two successive worker versions on a local origin, stages the update during a session, pauses, applies it and verifies that the attempt remains. The offline journey closes its original tab and reopens the application offline, exports, resets, restores, merges twice and compares the final raw attempt and session records against the original export. The quota test injects a storage error inside a real transaction implementation. Browser automation separately exercises native Chromium IndexedDB. Version 1 has no previously released database or backup version to migrate.

## Performance measurements

One run of npm run bench on an Intel Xeon Platinum 8573C cloud host, with four CPU cores and 32 GiB available through cgroups. The benchmark uses a reproducible mix of facts, answers and timings. Times are elapsed milliseconds from Node's performance clock. Browser rendering, physical mobile storage latency and native share-sheet time are outside these measurements.

| Operation                               | 10,000 attempts | 100,000 attempts |
| --------------------------------------- | --------------: | ---------------: |
| Rebuild all 144 profiles                |            14.8 |             84.9 |
| Draw 100 questions with cached profiles |            19.6 |              9.8 |
| Serialize full backup                   |            43.4 |            425.2 |
| Validate full JSON backup               |           193.1 |            915.6 |
| Merge matching records                  |            43.7 |            148.7 |
| Exported JSON size                      |         3.36 MB |         33.67 MB |

The larger case ran second in the same process and benefited from runtime warm-up. Large imports parse and validate in memory. Devices with limited memory may take longer or reach storage limits. Historical reports replay recorded evidence when opened. Long-running datasets and low-end phones merit additional device testing.

## Distribution status

The source and production output were built in the shared checkout. The Cloud installation and startup instructions were saved as a reviewable draft. Publication of that environment, hosted deployment and testing of a restored environment in a new task are separate release actions.
