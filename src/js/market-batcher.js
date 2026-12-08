/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog("ALL");

  if (!ns.fileExists("Formulas.exe", "home")) {
    ns.tprint("ERREUR : Formulas.exe est requis pour lancer le market batcher.");
    return;
  }
  if (!ns.stock.hasTixApiAccess() || !ns.stock.has4SDataTixApi()) {
    ns.tprint("ERREUR : TIX API et 4S Market Data TIX API sont requis.");
    return;
  }

  const parsedTargetCount = Number(ns.args[0]);
  const maxTargets = Number.isInteger(parsedTargetCount) && parsedTargetCount > 0 ? parsedTargetCount : 5;
  const WORKER = "/js/hwgw/market-action.js";
  const SHARE_WORKER = "/js/hwgw/share.js";
  const STOCK_SERVER_OVERRIDES = {
    FLCM: "fulcrumtech",
    ECP: "ecorp",
    BLADE: "blade",
    NWO: "nwo",
    OMN: "omnia",
    OMEGA: "omega-net",
    SGC: "sigil",
    WDS: "wds"
  };
  const HOME_RESERVE = 64;
  const BATCH_RAM_RESERVE = 0.20;
  const KEEP_CASH = 1e9;
  const MIN_TX = 10e6;
  const BUY_THRESHOLD = 0.60;
  const SELL_THRESHOLD = 0.52;
  const BULLISH_THRESHOLD = 0.60;
  const BEARISH_THRESHOLD = 0.40;
  const HACK_PERCENT = 0.10;
  const SPACER = 30;
  const targetRuns = new Map();
  const syncedServers = new Set(["home"]);
  let lastTradeAt = 0;
  let lastShareScan = 0;
  let activeShareThreads = 0;
  const workerRam = ns.getScriptRam(WORKER, "home");
  const shareWorkerRam = ns.getScriptRam(SHARE_WORKER, "home");

  if (workerRam <= 0) {
    ns.tprint(`ERREUR : Worker introuvable : ${WORKER}`);
    return;
  }
  if (!ns.fileExists(WORKER, "home")) {
    ns.tprint(`ERREUR : Worker introuvable sur home : ${WORKER}`);
    return;
  }
  if (shareWorkerRam <= 0 || !ns.fileExists(SHARE_WORKER, "home")) {
    ns.tprint(`ERREUR : Worker introuvable sur home : ${SHARE_WORKER}`);
    return;
  }

  ns.ui.openTail();
  ns.ui.resizeTail(900, 420);

  function getRootedServers() {
    const visited = new Set(["home"]);
    const queue = ["home"];
    while (queue.length > 0) {
      const current = queue.shift();
      for (const neighbor of ns.scan(current)) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          queue.push(neighbor);
        }
      }
    }
    return Array.from(visited).filter(server => ns.hasRootAccess(server));
  }

  function getFreeRam(server) {
    const reserve = server === "home" ? HOME_RESERVE : 0;
    return Math.max(0, ns.getServerMaxRam(server) - ns.getServerUsedRam(server) - reserve);
  }

  function getStockServer(sym, organization, rooted) {
    const mappedHost = STOCK_SERVER_OVERRIDES[sym];
    if (mappedHost) {
      const mappedServer = rooted.find(host => host.toLowerCase() === mappedHost.toLowerCase());
      if (mappedServer && ns.getServerMaxMoney(mappedServer) > 0) return mappedServer;
    }

    const normalizedOrganization = organization.toLowerCase();
    return rooted
      .map(host => ({
        host,
        organizationName: ns.getServer(host).organizationName.toLowerCase(),
        maxMoney: ns.getServerMaxMoney(host)
      }))
      .filter(server =>
        server.organizationName &&
        normalizedOrganization &&
        (server.organizationName.includes(normalizedOrganization) ||
          normalizedOrganization.includes(server.organizationName))
      )
      .sort((a, b) => Number(b.maxMoney > 0) - Number(a.maxMoney > 0) || b.maxMoney - a.maxMoney)[0]?.host;
  }

  function planActions(actions, freeRam) {
    const availableRam = new Map(freeRam);
    const plans = [];
    const servers = [...availableRam.keys()].sort((a, b) => {
      if (a === "home") return 1;
      if (b === "home") return -1;
      return availableRam.get(b) - availableRam.get(a);
    });

    for (const action of actions) {
      let remaining = action.threads;
      const allocations = [];
      for (const server of servers) {
        if (remaining <= 0) break;
        const possible = Math.floor((availableRam.get(server) + 1e-9) / workerRam);
        const threads = Math.min(possible, remaining);
        if (threads <= 0) continue;
        allocations.push({ server, threads });
        availableRam.set(server, availableRam.get(server) - threads * workerRam);
        remaining -= threads;
      }
      if (remaining > 0) return null;
      plans.push({ action, allocations });
    }

    for (const [server, ram] of availableRam) freeRam.set(server, ram);
    return plans;
  }

  function launchActions(plans, target) {
    let success = true;
    for (const { action, allocations } of plans) {
      for (const { server, threads } of allocations) {
        const pid = ns.exec(
          WORKER,
          server,
          threads,
          action.name,
          target,
          action.delay,
          action.stock,
          Date.now() + Math.random()
        );
        if (pid === 0) {
          success = false;
          ns.print(`ERREUR : Impossible de lancer ${action.name} sur ${server} (${target}).`);
        }
      }
    }
    return success;
  }

  while (true) {
    const player = ns.getPlayer();
    const rooted = getRootedServers();
    const ramServers = rooted.filter(server => ns.getServerMaxRam(server) > 0);
    const errors = [];

    for (const server of ramServers) {
      if (syncedServers.has(server)) continue;
      if (await ns.scp([WORKER, SHARE_WORKER], server, "home")) {
        syncedServers.add(server);
      } else {
        errors.push(`ERREUR : Échec de copie des workers vers ${server}.`);
      }
    }

    const usableServers = ramServers.filter(server => syncedServers.has(server));
    const totalRam = usableServers.reduce((sum, server) => sum + ns.getServerMaxRam(server), 0);
    const usedRam = usableServers.reduce((sum, server) => sum + ns.getServerUsedRam(server), 0);
    const freeRam = new Map(usableServers.map(server => [server, getFreeRam(server)]));
    const opportunities = ns.stock.getSymbols().map(sym => {
      const forecast = ns.stock.getForecast(sym);
      const volatility = ns.stock.getVolatility(sym);
      const organization = ns.stock.getOrganization(sym);
      const server = getStockServer(sym, organization, rooted);
      const maxMoney = server ? ns.getServerMaxMoney(server) : 0;
      return {
        sym,
        forecast,
        volatility,
        server,
        score: server && maxMoney > 0
          ? ((maxMoney * ns.hackAnalyzeChance(server) * volatility) /
            ns.formulas.hacking.weakenTime(ns.getServer(server), player)) * Math.abs(forecast - 0.5)
          : 0
      };
    });

    if (Date.now() - lastTradeAt >= 4000) {
      for (const opportunity of opportunities) {
        const [shares] = ns.stock.getPosition(opportunity.sym);
        if (shares > 0 && opportunity.forecast <= SELL_THRESHOLD) {
          if (ns.stock.sellStock(opportunity.sym, shares) <= 0) {
            ns.print(`ERREUR : Vente impossible de ${opportunity.sym}.`);
          }
        }
      }

      const buyCandidates = opportunities
        .filter(opportunity => opportunity.forecast >= BUY_THRESHOLD)
        .sort((a, b) => b.score - a.score);
      for (const opportunity of buyCandidates) {
        const cash = ns.getServerMoneyAvailable("home") - KEEP_CASH;
        if (cash < MIN_TX) break;
        const [ownedShares] = ns.stock.getPosition(opportunity.sym);
        const remainingShares = ns.stock.getMaxShares(opportunity.sym) - ownedShares;
        const askPrice = ns.stock.getAskPrice(opportunity.sym);
        const sharesToBuy = askPrice > 0 ? Math.min(remainingShares, Math.floor((cash - 100000) / askPrice)) : 0;
        if (sharesToBuy <= 0 || sharesToBuy * askPrice < MIN_TX) continue;
        if (ns.stock.buyStock(opportunity.sym, sharesToBuy) <= 0) {
          ns.print(`ERREUR : Achat impossible de ${opportunity.sym}.`);
        }
      }
      lastTradeAt = Date.now();
    }

    const targets = opportunities
      .filter(opportunity =>
        opportunity.server &&
        ns.getServerMaxMoney(opportunity.server) > 0 &&
        ns.getServerRequiredHackingLevel(opportunity.server) <= player.skills.hacking &&
        (opportunity.forecast >= BULLISH_THRESHOLD || opportunity.forecast <= BEARISH_THRESHOLD)
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, maxTargets);

    const now = Date.now();
    const status = [];
    for (const opportunity of targets) {
      if (opportunity.server === undefined) continue;
      const target = opportunity.server;
      const server = {
        ...ns.getServer(target),
        moneyMax: ns.getServerMaxMoney(target),
        minDifficulty: ns.getServerMinSecurityLevel(target),
        moneyAvailable: ns.getServerMoneyAvailable(target),
        hackDifficulty: ns.getServerSecurityLevel(target)
      };
      const maxMoney = server.moneyMax;
      const minSecurity = server.minDifficulty;
      const isPrepped = server.hackDifficulty <= minSecurity + 0.5 && server.moneyAvailable >= maxMoney * 0.99;
      const runningTask = targetRuns.get(target);
      const direction = opportunity.forecast >= BULLISH_THRESHOLD ? "HAUSSE" : "BAISSE";

      if (runningTask && now < runningTask.availableAt) {
        status.push({
          target,
          sym: opportunity.sym,
          forecast: opportunity.forecast,
          state: runningTask.state,
          info: `${runningTask.info} · reste ${Math.ceil((runningTask.availableAt - now) / 1000)}s`
        });
        continue;
      }
      targetRuns.delete(target);

      const stockHack = direction === "BAISSE";
      const stockGrow = direction === "HAUSSE";
      if (!isPrepped) {
        const weakenTime = ns.formulas.hacking.weakenTime(server, player);
        let actions;
        let state;
        let info;
        if (server.hackDifficulty > minSecurity + 0.5) {
          const weakenThreads = Math.ceil((server.hackDifficulty - minSecurity) / 0.05);
          actions = [{ name: "weaken", threads: weakenThreads, delay: 0, stock: false }];
          state = "PREP WEAKEN";
          info = `Weaken: ${weakenThreads} threads`;
        } else {
          const growTime = ns.formulas.hacking.growTime(server, player);
          const growThreads = Math.ceil(ns.formulas.hacking.growThreads(server, player, maxMoney));
          const weakenThreads = Math.ceil((growThreads * 0.004) / 0.05) + 2;
          const growDelay = Math.max(0, weakenTime - growTime - SPACER);
          actions = [
            { name: "grow", threads: growThreads, delay: growDelay, stock: stockGrow },
            { name: "weaken", threads: weakenThreads, delay: 0, stock: false }
          ];
          state = "PREP GROW+W";
          info = `Grow: ${growThreads} · Weaken: ${weakenThreads}`;
        }

        const plans = planActions(actions, freeRam);
        if (!plans) {
          status.push({ target, sym: opportunity.sym, forecast: opportunity.forecast, state: "RAM INSUFFISANTE", info: "" });
        } else if (launchActions(plans, target)) {
          targetRuns.set(target, {
            availableAt: now + weakenTime + 200,
            state,
            info
          });
          status.push({ target, sym: opportunity.sym, forecast: opportunity.forecast, state, info });
        } else {
          status.push({ target, sym: opportunity.sym, forecast: opportunity.forecast, state: "ERREUR EXEC", info: "" });
        }
        continue;
      }

      const idealServer = { ...server, moneyAvailable: maxMoney, hackDifficulty: minSecurity };
      const hackPercent = ns.formulas.hacking.hackPercent(idealServer, player);
      if (hackPercent <= 0) {
        status.push({ target, sym: opportunity.sym, forecast: opportunity.forecast, state: "HACK INDISPONIBLE", info: "" });
        continue;
      }

      const targetHackPercent = direction === "HAUSSE" ? 0.50 : HACK_PERCENT;
      const hackThreads = Math.max(1, Math.floor(targetHackPercent / hackPercent));
      const actualHackPercent = Math.min(0.99, hackThreads * hackPercent);
      const postHackServer = {
        ...idealServer,
        moneyAvailable: maxMoney * (1 - actualHackPercent),
        hackDifficulty: minSecurity + hackThreads * 0.002
      };
      const growThreads = Math.ceil(ns.formulas.hacking.growThreads(postHackServer, player, maxMoney) * 1.02);
      const weaken1Threads = Math.ceil((hackThreads * 0.002) / 0.05) + 1;
      const weaken2Threads = Math.ceil((growThreads * 0.004) / 0.05) + 1;
      const weakenTime = ns.formulas.hacking.weakenTime(idealServer, player);
      const growTime = ns.formulas.hacking.growTime(idealServer, player);
      const hackTime = ns.formulas.hacking.hackTime(idealServer, player);
      const actions = [
        { name: "hack", threads: hackThreads, delay: Math.max(0, weakenTime - hackTime - SPACER), stock: stockHack },
        { name: "weaken", threads: weaken1Threads, delay: 0, stock: false },
        { name: "grow", threads: growThreads, delay: Math.max(0, weakenTime - growTime + SPACER), stock: stockGrow },
        { name: "weaken", threads: weaken2Threads, delay: SPACER * 2, stock: false }
      ];
      const plans = planActions(actions, freeRam);
      if (!plans) {
        status.push({ target, sym: opportunity.sym, forecast: opportunity.forecast, state: "RAM INSUFFISANTE", info: `${hackThreads + weaken1Threads + growThreads + weaken2Threads} threads` });
      } else if (launchActions(plans, target)) {
        const state = `HWGW ${direction}`;
        const info = `H: ${hackThreads} · W1: ${weaken1Threads} · G: ${growThreads} · W2: ${weaken2Threads}`;
        targetRuns.set(target, {
          availableAt: now + weakenTime + SPACER * 2 + 200,
          state,
          info
        });
        status.push({ target, sym: opportunity.sym, forecast: opportunity.forecast, state, info });
      } else {
        status.push({ target, sym: opportunity.sym, forecast: opportunity.forecast, state: "ERREUR EXEC", info: "" });
      }
    }

    const totalFreeRam = [...freeRam.values()].reduce((sum, ram) => sum + ram, 0);
    let shareableRam = totalFreeRam - totalRam * BATCH_RAM_RESERVE;
    const shareServers = [...freeRam.entries()].sort(([serverA, ramA], [serverB, ramB]) => {
      if (serverA === "home") return 1;
      if (serverB === "home") return -1;
      return ramB - ramA;
    });

    if (shareableRam >= shareWorkerRam) {
      for (const [server, free] of shareServers) {
        if (shareableRam < shareWorkerRam) break;
        const availableRam = Math.min(free, shareableRam);
        const threads = Math.floor((availableRam + 1e-9) / shareWorkerRam);
        if (threads <= 0) continue;

        const pid = ns.exec(SHARE_WORKER, server, threads, Date.now() + Math.random());
        if (pid === 0) {
          errors.push(`ERREUR : Impossible de lancer share.js sur ${server}.`);
          continue;
        }

        const usedShareRam = threads * shareWorkerRam;
        freeRam.set(server, free - usedShareRam);
        shareableRam -= usedShareRam;
      }
    }

    if (Date.now() - lastShareScan >= 4000) {
      activeShareThreads = ramServers.reduce((total, server) => {
        const serverShareThreads = ns.ps(server)
          .filter(process => process.filename.endsWith("/share.js"))
          .reduce((threads, process) => threads + process.threads, 0);
        return total + serverShareThreads;
      }, 0);
      lastShareScan = Date.now();
    }

    ns.clearLog();
    for (const error of errors) ns.print(error);
    const ramPercent = totalRam > 0 ? ((usedRam / totalRam) * 100).toFixed(1) : "0.0";
    const sharePower = ((ns.getSharePower() - 1) * 100).toFixed(1);
    ns.print(`MARKET FORMULA HWGW | RAM ${ns.format.ram(usedRam)}/${ns.format.ram(totalRam)} (${ramPercent}%) | Share +${sharePower}% (${activeShareThreads} threads actifs)`);
    ns.print("SOCIÉTÉ         | ACTION          | TENDANCE | DÉTAIL");
    ns.print("-----------------------------------------------------------------------");
    for (const item of status) {
      ns.print(
        `${item.sym.padEnd(15)} | ${item.state.padEnd(15)} | ${(item.forecast * 100).toFixed(1).padStart(6)}% | ${item.info} (${item.target})`
      );
    }

    await ns.sleep(150);
  }
}
