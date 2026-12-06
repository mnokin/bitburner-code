# Bitburner Code Automation

A collection of Netscript/JavaScript scripts for automating part of the progression in [Bitburner](https://bitburner-official.github.io/).

The project includes automation for exploiting servers, purchasing private servers, programming contracts, Hacknet, RAM sharing, and cloud server management.

## About AI usage

This project was primarily coded with AI.

## Quick start

From the Bitburner terminal, run the bootstrap script:

```text
run /js/boot.js
```

`boot.js` automatically launches:

- `/js/auto-cloud.js`
- `/js/auto-contracts.js`
- `/js/mcp.js`

To stop a persistent script, use:

```text
kill <pid>
```

The list of active scripts is available with:

```text
ps
```

## Main automation

### HWGW manager

```text
run /js/mcp.js [number_of_targets]
```

or
```text
run /js/auto-hwgw.js [number_of_targets]
```

The manager selects up to `number_of_targets` accessible servers, prepares their money and security levels, then distributes `hack`, `grow`, and `weaken` actions across servers with sufficient RAM. The default value is `5`.

The worker scripts are located in:

- `/js/hwgw/`

### Obtaining root access

```text
run /js/auto-root.js
```

The script scans the network, opens available ports using the `.exe` files present on `home`, obtains root access, and displays the commands needed to install backdoors on servers associated with factions.

### Private servers

```text
run /js/auto-cloud.js
```

Automatically purchases 8 GB private servers until the server limit is reached, then doubles their RAM progressively up to the maximum. The script exits once every server is fully upgraded and waits when there is not enough cash for the next purchase or upgrade.

The scripts under `/cloud/` are experimental utilities or utilities for specific cloud server management scenarios:

```text
run /cloud/build.js
run /cloud/clean.js
run /cloud/upgrade.js
run /cloud/info.js
```

### Hacknet

```text
run /js/auto-hacknet.js
```

Purchases Hacknet nodes and improves their level, RAM, and cores. The maximum budget is limited to 2% of the cash available on `home`.

Current limits:

- 12 nodes
- Level 100
- 16 GB of RAM per node
- 4 cores per node

### RAM sharing

Start:

```text
run /js/auto-share.js
```

Stop:

```text
run /js/auto-share.js stop
```

Start mode uses available RAM on servers with root access, except `home`, while reserving 32 GB on `home`. Stop mode kills only instances of `share.js`.

### Coding contracts

```text
run /js/auto-contracts.js
```

Scans servers every 10 minutes and attempts to solve known contracts with `/js/contracts/solvers.js`. Unsupported types are reported in the terminal.

### Information

Display the money and security information for a server:

```text
run /js/info.js joesguns
```

## Project structure

```text
src/
├── js/
│   ├── boot.js             # Automatic entry point
│   ├── mcp.js              # HWGW action manager
│   ├── auto-hwgw.js        # Batched HWGW manager
│   ├── auto-root.js        # Automatic root access
│   ├── auto-cloud.js       # Private server purchasing
│   ├── auto-hacknet.js     # Hacknet management
│   ├── auto-share.js       # RAM sharing deployment
│   ├── auto-contracts.js   # Periodic contract solver
│   ├── info.js             # Target information
│   ├── actions/            # Weaken, grow, and hack workers
│   ├── hwgw/               # Dedicated batching workers
│   ├── contracts/          # Contract solvers
│   └── archives/           # Old experiments
└── cloud/                  # Cloud management scripts
```
## Note

Paths beginning with `/js/` are absolute Netscript paths; they must match the locations visible from Bitburner, not the repository's local paths.


## Development

### Prerequisites

- Bitburner
- [Bitburner VS Code Sync](https://github.com/bitburner-official/bitburner-vscode-sync) or another way to copy the files into Bitburner's `src/` folder
- VS Code (recommended)
- Sync port: `12525` (optional)
- Synced directory: `src/`

### Installation

1. Install Bitburner VS Code Sync in VS Code.
2. Enable the connection on port `12526` in Bitburner.
3. Sync the contents of the repository's `src/` folder to Bitburner.
4. Verify that the scripts are available under `/js/...` and `/cloud/...`.

The project uses `NetscriptDefinitions.d.ts` and `NetscriptGlobals.d.ts` to provide autocomplete and JavaScript checking in VS Code.


VS Code uses `tsconfig.json`, `NetscriptDefinitions.d.ts`, and `NetscriptGlobals.d.ts` to analyze the JavaScript scripts.

To check types, run this at the project root:

```bash
npx tsc --noEmit
```
