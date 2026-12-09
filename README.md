# Bitburner Code Automation

A collection of JavaScript Netscript scripts for automating parts of [Bitburner](https://bitburner-official.github.io/).

## About AI usage

This project was primarily coded with AI.

## Quick start

Synchronize the repository's `src/` directory with Bitburner, then run the bootstrap script:

```text
run /js/boot.js [number_of_targets]
```

The bootstrap starts:

- `/sys/cloud.js` to purchase and upgrade cloud servers
- `/sys/contracts.js` to scan and solve coding contracts
- `/sys/gang.js` to manage a gang, if one is available
- `/sys/hwgw.js` to prepare and batch hacking targets

The optional target count is passed to the HWGW manager. Persistent scripts can be stopped with `kill <pid>`; use `ps` to see processes on the current server.

## Automation

### HWGW manager

```text
run /sys/hwgw.js [number_of_targets]
```

Selects up to the requested number of rooted targets, prepares their money and security, and schedules hack, grow, and weaken workers across available servers. The default is 5 targets, or 6 when `Formulas.exe` is available. The manager also uses spare RAM for share workers between batches.

### Cloud servers

```text
run /sys/cloud.js
```

Automatically buys 8 GB cloud servers until the server limit is reached, then upgrades them progressively to the per-server RAM limit. It waits for funds when needed and exits when all servers are fully upgraded.

For a fixed 25-server setup:

```text
run /bin/build.js
```

This fills the available server slots up to 25 with 8 GB servers, then upgrades the first 25 servers to 256 GB each (or the highest supported power-of-two RAM below that target). It waits for enough money to complete each purchase or upgrade.

### Root access and gang management

```text
run /bin/root.js
```

Scans the network, uses available port-opening programs to gain root access, and reports when faction servers are ready for a backdoor.

```text
run /sys/gang.js
```

Waits for gang membership, then recruits members, manages ascensions and equipment, assigns tasks, and controls territory warfare.

### Hacknet

```text
run /sys/hacknet.js
```

Purchases and upgrades Hacknet nodes while limiting each action to 2% of the cash available on `home`. Its current targets are 12 nodes, level 100, 16 GB RAM, and 4 cores per node.

### RAM sharing

```text
run /js/share-all.js
```

Copies and launches the share worker on rooted servers with enough free RAM, including `home` and cloud servers. The launcher exits after deployment; the workers keep sharing. It does not kill other scripts or reserve RAM. To stop a worker, use `ps` on its server and then `kill <pid>`.

The worker `/js/workers/share.js` runs one 10-second share cycle by default. The `share-all.js` launcher passes the `loop` argument to keep its workers running continuously.

### Coding contracts

```text
run /sys/contracts.js
```

Scans servers for coding contracts and attempts supported solutions every 10 minutes. Solver implementations are in `/js/contracts/solvers.js`; unsupported contract types are reported.

## Other utilities

| In-game path | Purpose |
| --- | --- |
| `/js/find.js <server>` | Prints a sequence of `connect` commands to reach a server. |
| `/bin/psall.js` | Summarizes processes and RAM use across rooted servers. |
| `/js/info.js [server]` | Displays money and security details; defaults to `joesguns`. |
| `/js/intel.js` | Ranks infiltration locations by reputation reward per level. |
| `/js/go.js [opponent] [board_size]` | Plays IPvGO; supports board sizes 5, 7, 9, or 13. |
| `/js/market.js` | Trades stocks using forecast data. Requires TIX API and 4S Market Data TIX API. |
| `/js/hack-xp.js` | Farms hacking experience on `joesguns`. **Warning:** kills all scripts on every rooted non-home server before deploying its workers. |
| `/js/upgrade.js` | Previews cloud-server upgrades; pass `confirm` to execute them. |

`/js/market-batcher.js` is experimental and requires `/js/hwgw/market-action.js` and `/js/hwgw/share.js` on `home`; those workers are not currently included in this repository.

## Project structure

```text
src/
├── bin/              # Root access, server setup, process and infiltration utilities
├── js/
│   ├── contracts/    # Coding contract solvers and listings
│   └── workers/      # Hack, grow, weaken, share, and XP workers
└── sys/              # Cloud, contracts, gang, Hacknet, and HWGW managers
```

Paths are relative to `src/`: for example, `src/sys/hwgw.js` appears in Bitburner as `/sys/hwgw.js`.

## Development

- Bitburner
- [Bitburner VS Code Sync](https://github.com/bitburner-official/bitburner-vscode-sync) or another way to sync `src/`
- VS Code (recommended)
- Sync port: `12526` (configured in `.vscode/settings.json`)

### Setup

1. Install Bitburner VS Code Sync.
2. Enable the connection on port `12526` in Bitburner.
3. Sync the repository's `src/` directory.
4. Verify scripts are available at their paths relative to `src/`, such as `/js/boot.js` and `/sys/hwgw.js`.

The project uses `NetscriptDefinitions.d.ts` and `NetscriptGlobals.d.ts` for API types and editor support. Run the TypeScript check from the repository root:

```bash
npx tsc --noEmit
```
