/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog("ALL");
  ns.ui.openTail();

  if (!ns.stock.hasTixApiAccess() || !ns.stock.has4SDataTixApi()) {
    ns.tprint("ERREUR : Le market intégré nécessite TIX API et 4S Market Data TIX API.");
    return;
  }

  const hasFormulas = ns.fileExists("Formulas.exe", "home");
  const defaultMaxTargets = hasFormulas ? 6 : 5;
  const MAX_TARGETS = Math.max(1, Number.parseInt(ns.args[0]?.toString() ?? `${defaultMaxTargets}`, 10) || defaultMaxTargets);
  const SPACER = 30; // 30ms d'écart entre chaque action d'une vague
  const BUY_THRESHOLD = 0.60;
  const SELL_THRESHOLD = 0.52;
  const MARKET_BULLISH_THRESHOLD = 0.60;
  const MARKET_BEARISH_THRESHOLD = 0.40;
  const KEEP_CASH = 1e9;
  const MIN_TX = 10e6;

  const workers = ["/js/workers/weaken.js", "/js/workers/grow.js", "/js/workers/hack.js", "/js/workers/share.js"];
  const syncedServers = new Set(["home"]);
  const prepTimers = new Map(); // Évite de spammer la phase de préparation
  const batchTimers = new Map(); // Évite de lancer une préparation pendant un batch actif
  const hackEndTimes = new Map();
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
  let lastTradeAt = 0;
  let recentTrades = ["Aucun trade effectué"];

  const WIDTH = 930;
  const HEIGHT = 180 + MAX_TARGETS * 30;

  ns.ui.setTailTitle("HWGW");
  ns.ui.setTailFontSize(13);
  ns.ui.resizeTail(WIDTH, HEIGHT);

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
    return Array.from(visited).filter(s => ns.hasRootAccess(s));
  }

  function getStockServer(symbol, organization, rootedServers) {
    const mappedHost = STOCK_SERVER_OVERRIDES[symbol];
    if (mappedHost) {
      const mappedServer = rootedServers.find(server => server.toLowerCase() === mappedHost.toLowerCase());
      if (mappedServer && ns.getServerMaxMoney(mappedServer) > 0) return mappedServer;
    }

    const normalizedOrganization = organization.toLowerCase();
    if (!normalizedOrganization) return undefined;

    return rootedServers
      .map(server => ({
        server,
        organization: (ns.getServer(server).organizationName ?? "").toLowerCase(),
        maxMoney: ns.getServerMaxMoney(server)
      }))
      .filter(item => item.organization &&
        (item.organization.includes(normalizedOrganization) || normalizedOrganization.includes(item.organization)))
      .sort((a, b) => Number(b.maxMoney > 0) - Number(a.maxMoney > 0) || b.maxMoney - a.maxMoney)[0]?.server;
  }

  function getMarketOpportunities(rootedServers, player) {
    return ns.stock.getSymbols().map(symbol => {
      const forecast = ns.stock.getForecast(symbol);
      const volatility = ns.stock.getVolatility(symbol);
      const organization = ns.stock.getOrganization(symbol);
      const server = getStockServer(symbol, organization, rootedServers);
      if (!server || ns.getServerMaxMoney(server) <= 0 || ns.getServerRequiredHackingLevel(server) > player.skills.hacking) {
        return { symbol, forecast, volatility, server, score: 0 };
      }

      const maxMoney = ns.getServerMaxMoney(server);
      const minDifficulty = ns.getServerMinSecurityLevel(server);
      const idealServer = {
        ...ns.getServer(server),
        moneyMax: maxMoney,
        minDifficulty,
        moneyAvailable: maxMoney,
        hackDifficulty: minDifficulty
      };
      const weakenTime = hasFormulas
        ? ns.formulas.hacking.weakenTime(idealServer, player)
        : ns.getWeakenTime(server);
      const hackChance = hasFormulas
        ? ns.formulas.hacking.hackChance(idealServer, player)
        : ns.hackAnalyzeChance(server);

      return {
        symbol,
        forecast,
        volatility,
        server,
        score: weakenTime > 0
          ? (maxMoney * hackChance * volatility * Math.abs(forecast - 0.5)) / weakenTime
          : 0
      };
    });
  }

  function tradeStocks(opportunities, now) {
    if (now - lastTradeAt < 4000) return;

    const trades = [];
    for (const opportunity of opportunities) {
      const [shares, averagePrice] = ns.stock.getPosition(opportunity.symbol);
      if (shares <= 0 || opportunity.forecast > SELL_THRESHOLD) continue;

      const salePrice = ns.stock.sellStock(opportunity.symbol, shares);
      if (salePrice > 0) {
        const profit = (salePrice - averagePrice) * shares - 100000;
        trades.push(`V ${opportunity.symbol} ${ns.format.number(profit, 2)}$`);
      } else {
        trades.push(`ERREUR vente ${opportunity.symbol}`);
      }
    }

    const buyCandidates = opportunities
      .filter(opportunity => opportunity.forecast >= BUY_THRESHOLD)
      .sort((a, b) => b.score - a.score);
    for (const opportunity of buyCandidates) {
      const availableCash = ns.getServerMoneyAvailable("home") - KEEP_CASH;
      if (availableCash < MIN_TX) break;

      const [ownedShares] = ns.stock.getPosition(opportunity.symbol);
      const remainingShares = ns.stock.getMaxShares(opportunity.symbol) - ownedShares;
      const askPrice = ns.stock.getAskPrice(opportunity.symbol);
      const affordableShares = askPrice > 0
        ? Math.floor((availableCash - 100000) / askPrice)
        : 0;
      const sharesToBuy = Math.min(remainingShares, affordableShares);
      if (sharesToBuy <= 0 || sharesToBuy * askPrice < MIN_TX) continue;

      const purchasePrice = ns.stock.buyStock(opportunity.symbol, sharesToBuy);
      if (purchasePrice > 0) {
        trades.push(`A ${opportunity.symbol} ${ns.format.number(sharesToBuy * purchasePrice, 2)}$`);
      } else {
        trades.push(`ERREUR achat ${opportunity.symbol}`);
      }
    }

    recentTrades = trades.length > 0 ? trades.slice(-3) : ["Aucun ordre sur le dernier cycle"];
    lastTradeAt = now;
  }

  function getPortfolio(symbols) {
    const positions = [];
    let totalValue = 0;
    let totalProfit = 0;

    for (const symbol of symbols) {
      const [shares, averagePrice] = ns.stock.getPosition(symbol);
      if (shares <= 0) continue;
      const bidPrice = ns.stock.getBidPrice(symbol);
      const value = shares * bidPrice;
      const profit = (bidPrice - averagePrice) * shares;
      totalValue += value;
      totalProfit += profit;
      positions.push({ symbol, shares, value, profit });
    }

    return { positions, totalValue, totalProfit };
  }

  function getFreeRam(server) {
    const reserve = server === "home" ? 64 : 0; // On garde 64GB sur home par sécurité
    return Math.max(0, ns.getServerMaxRam(server) - ns.getServerUsedRam(server) - reserve);
  }

  function getTotalFreeRam(servers) {
    return servers.reduce((acc, server) => acc + getFreeRam(server), 0);
  }

  function getRamUsageByScript(servers) {
    const usage = new Map();
    for (const server of servers) {
      for (const process of ns.ps(server)) {
        const ram = ns.getScriptRam(process.filename, server) * process.threads;
        if (ram > 0) usage.set(process.filename, (usage.get(process.filename) || 0) + ram);
      }
    }
    return [...usage].sort((a, b) => b[1] - a[1]);
  }

  function getActiveWorkers(servers) {
    const active = new Map();
    for (const server of servers) {
      for (const process of ns.ps(server)) {
        const target = process.args[0];
        if (typeof target !== "string") continue;

        const action = process.filename.endsWith("/workers/hack.js")
          ? "hack"
          : process.filename.endsWith("/workers/grow.js")
            ? "grow"
            : process.filename.endsWith("/workers/weaken.js")
              ? "weaken"
              : null;
        if (!action) continue;

        const counts = active.get(target) || { hack: 0, grow: 0, weaken: 0 };
        counts[action] += process.threads;
        active.set(target, counts);
      }
    }
    return active;
  }

  function formatCountdown(milliseconds) {
    const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
    const minutes = Math.floor(seconds / 60);
    return minutes > 0 ? `${minutes}m${seconds % 60}s` : `${seconds}s`;
  }

  function stopSharing(servers) {
    for (const server of servers) {
      for (const process of ns.ps(server)) {
        if (process.filename === "/js/workers/share.js") ns.kill(process.pid);
      }
    }
  }

  // Distribue les threads sur le réseau et retourne le nombre lancé
  function distribute(script, threadsNeeded, target, delay, ramServers, stock = false) {
    let remaining = threadsNeeded;
    const isHack = script.includes("hack.js");

    const sorted = [...ramServers].sort((a, b) => {
      if (a === "home") return isHack ? 1 : -1;
      if (b === "home") return isHack ? -1 : 1;
      return isHack ? getFreeRam(a) - getFreeRam(b) : getFreeRam(b) - getFreeRam(a);
    });

    for (const server of sorted) {
      if (remaining <= 0) break;
      const possible = Math.floor(getFreeRam(server) / 1.75);
      if (possible > 0) {
        const toRun = Math.min(possible, remaining);
        // Le 3ème argument (Math.random) rend chaque instance unique pour Bitburner
        ns.exec(script, server, toRun, target, delay, stock, Math.random());
        remaining -= toRun;
      }
    }
    return threadsNeeded - remaining;
  }

  while (true) {
    const player = ns.getPlayer();
    const rooted = getRootedServers();
    const ramServers = rooted.filter(s => ns.getServerMaxRam(s) > 0);
    const now = Date.now();
    const stockSymbols = ns.stock.getSymbols();
    const opportunities = getMarketOpportunities(rooted, player);
    tradeStocks(opportunities, now);
    const targetMarkets = new Map();
    const targets = [];
    const stockTargets = opportunities
      .filter(opportunity =>
        opportunity.server &&
        ns.getServerMaxMoney(opportunity.server) > 0 &&
        ns.getServerRequiredHackingLevel(opportunity.server) <= player.skills.hacking &&
        opportunity.score > 0 &&
        (opportunity.forecast >= MARKET_BULLISH_THRESHOLD || opportunity.forecast <= MARKET_BEARISH_THRESHOLD)
      )
      .sort((a, b) => b.score - a.score);
    for (const opportunity of stockTargets) {
      if (!opportunity.server || targetMarkets.has(opportunity.server)) continue;
      targets.push(opportunity.server);
      targetMarkets.set(opportunity.server, opportunity);
      if (targets.length >= MAX_TARGETS) break;
    }
    const portfolio = getPortfolio(stockSymbols);

    for (const [target, endTimes] of hackEndTimes) {
      const pending = endTimes.filter(endTime => endTime + 1000 >= now);
      if (pending.length > 0) hackEndTimes.set(target, pending);
      else hackEndTimes.delete(target);
    }

    // 1. Synchronisation unique des scripts workers
    for (const s of ramServers) {
      if (!syncedServers.has(s)) {
        await ns.scp(workers, s, "home");
        syncedServers.add(s);
      }
    }

    const totalRam = ramServers.reduce((acc, s) => acc + ns.getServerMaxRam(s), 0);
    let totalFreeRam = getTotalFreeRam(ramServers);
    const activeWorkers = getActiveWorkers(ramServers);
    let minBatchRamNeeded = Infinity;
    let sharingStopped = false;

    const statusDisplay = [];

    for (const target of targets) {
      const market = targetMarkets.get(target);
      const stockHack = market.forecast <= MARKET_BEARISH_THRESHOLD;
      const stockGrow = market.forecast >= MARKET_BULLISH_THRESHOLD;
      const maxMoney = ns.getServerMaxMoney(target);
      const curMoney = ns.getServerMoneyAvailable(target);
      const minSec = ns.getServerMinSecurityLevel(target);
      const curSec = ns.getServerSecurityLevel(target);

      const prepEnd = prepTimers.get(target) || 0;
      if (now < prepEnd) {
        statusDisplay.push({ target, state: "PREP (En cours)", info: `${formatCountdown(prepEnd - now)}` });
        continue;
      }

      const moneyThreshold = hasFormulas ? 0.98 : 0.99;
      const isPrepped = curSec <= minSec + 0.5 && curMoney >= maxMoney * moneyThreshold;

      if (!isPrepped) {
        // --- PHASE 1 : PRÉPARATION DU SERVEUR ---
        const batchEnd = batchTimers.get(target) || 0;
        if (now < batchEnd) {
          statusDisplay.push({ target, state: "BATCH EN COURS", info: `${formatCountdown(batchEnd - now)}` });
          continue;
        }

        const serverObj = ns.getServer(target);
        const wTime = hasFormulas
          ? ns.formulas.hacking.weakenTime(serverObj, player)
          : ns.getWeakenTime(target);
        const gTime = hasFormulas
          ? ns.formulas.hacking.growTime(serverObj, player)
          : ns.getGrowTime(target);

        if (curSec > minSec + 0.5) {
          const wThreads = Math.ceil((curSec - minSec) / 0.05);
          distribute("/js/workers/weaken.js", wThreads, target, 0, ramServers);
          prepTimers.set(target, now + wTime + 200);
          statusDisplay.push({ target, state: "PREP WEAKEN", info: `${wThreads} thr` });
        } else {
          const mult = maxMoney / Math.max(1, curMoney);
          const gThreads = hasFormulas
            ? Math.ceil(ns.formulas.hacking.growThreads(serverObj, player, maxMoney))
            : Math.ceil(ns.growthAnalyze(target, mult));
          const wThreads = Math.ceil((gThreads * 0.004) / 0.05) + 2; // +2 de marge de sécurité

          // On synchronise Grow et Weaken pour qu'ils finissent ensemble
          const gDelay = Math.max(0, wTime - gTime - SPACER);
          distribute("/js/workers/grow.js", gThreads, target, gDelay, ramServers, stockGrow);
          distribute("/js/workers/weaken.js", wThreads, target, 0, ramServers);
          prepTimers.set(target, now + wTime + 200);
          statusDisplay.push({ target, state: "PREP GROW+W", info: `${gThreads + wThreads} thr` });
        }

      } else {
        // --- PHASE 2 : BATCHING HWGW ---
        const idealServer = {
          ...ns.getServer(target),
          moneyAvailable: maxMoney,
          hackDifficulty: minSec
        };
        const hPercent = hasFormulas
          ? ns.formulas.hacking.hackPercent(idealServer, player)
          : ns.hackAnalyze(target);
        if (hPercent <= 0) continue;

        const targetHackPercent = stockGrow ? 0.50 : 0.10;
        const hThreads = Math.max(1, Math.floor(targetHackPercent / hPercent));
        let gThreads;
        if (hasFormulas) {
          const actualHackPct = Math.min(0.99, hThreads * hPercent);
          const postHackServer = {
            ...idealServer,
            moneyAvailable: maxMoney * (1 - actualHackPct),
            hackDifficulty: minSec + (hThreads * 0.002)
          };
          gThreads = Math.ceil(ns.formulas.hacking.growThreads(postHackServer, player, maxMoney) * 1.02);
        } else {
          const actualHackPct = Math.min(0.99, hThreads * hPercent);
          const growMult = 1 / (1 - actualHackPct);
          gThreads = Math.ceil(ns.growthAnalyze(target, growMult) * 1.05);
        }

        const w1Threads = Math.ceil((hThreads * 0.002) / 0.05) + 1;
        const w2Threads = Math.ceil((gThreads * 0.004) / 0.05) + (hasFormulas ? 1 : 2);

        const batchTotalThreads = hThreads + w1Threads + gThreads + w2Threads;
        const batchRamNeeded = batchTotalThreads * 1.75;
        minBatchRamNeeded = Math.min(minBatchRamNeeded, batchRamNeeded);

        // Si on a assez de RAM libre pour toute la vague complète, on tire !
        if (totalFreeRam < batchRamNeeded && !sharingStopped) {
          stopSharing(ramServers);
          totalFreeRam = getTotalFreeRam(ramServers);
          sharingStopped = true;
        }

        if (totalFreeRam >= batchRamNeeded) {
          const wTime = hasFormulas
            ? ns.formulas.hacking.weakenTime(idealServer, player)
            : ns.getWeakenTime(target);
          const gTime = hasFormulas
            ? ns.formulas.hacking.growTime(idealServer, player)
            : ns.getGrowTime(target);
          const hTime = hasFormulas
            ? ns.formulas.hacking.hackTime(idealServer, player)
            : ns.getHackTime(target);

          // Calcul des délais pour un atterrissage séquentiel parfait : H -> W1 -> G -> W2
          const hDelay = Math.max(0, wTime - hTime - SPACER);
          const w1Delay = 0;
          const gDelay = Math.max(0, wTime - gTime + SPACER);
          const w2Delay = SPACER * 2;

          const launchedHackThreads = distribute("/js/workers/hack.js", hThreads, target, hDelay, ramServers, stockHack);
          if (launchedHackThreads > 0) {
            const endTimes = hackEndTimes.get(target) || [];
            endTimes.push(now + hDelay + hTime);
            hackEndTimes.set(target, endTimes);
          }
          distribute("/js/workers/weaken.js", w1Threads, target, w1Delay, ramServers);
          distribute("/js/workers/grow.js", gThreads, target, gDelay, ramServers, stockGrow);
          distribute("/js/workers/weaken.js", w2Threads, target, w2Delay, ramServers);

          batchTimers.set(target, now + wTime + w2Delay + 200);
          totalFreeRam -= batchRamNeeded;
          statusDisplay.push({ target, state: hasFormulas ? "FORMULA HWGW" : "BATCHING", info: `${batchTotalThreads} thr/vague` });
        } else {
          const active = activeWorkers.get(target);
          if (active?.hack) {
            const nextHackEnd = hackEndTimes.get(target)?.[0] ?? now;
            statusDisplay.push({
              target,
              state: "HACK EN COURS",
              info: `${formatCountdown(nextHackEnd - now)}`
            });
          } else if (active && (active.grow || active.weaken)) {
            statusDisplay.push({
              target,
              state: "BATCH EN COURS",
              info: `G${active.grow} W${active.weaken} actifs`
            });
          } else {
            statusDisplay.push({ target, state: "RAM INSUFF.", info: `Besoin ${ns.format.ram(batchRamNeeded)}` });
          }
        }
      }
    }

    // --- PARTAGE DE RAM (Pendant les creux) ---
    // Keep room for another wave; retain the old 20% reserve when no target is ready.
    const ramReserveForBatcher = Number.isFinite(minBatchRamNeeded) && minBatchRamNeeded <= totalRam
      ? Math.max(totalRam * 0.20, minBatchRamNeeded)
      : totalRam * 0.20;
    const shareServers = [...ramServers].sort((a, b) => (a === "home" ? 1 : b === "home" ? -1 : 0));
    let sharableRam = totalFreeRam - ramReserveForBatcher;
    let sharedThreads = 0;

    if (sharableRam > 4) {
      for (const server of shareServers) {
        if (sharableRam < 4) break;
        const free = getFreeRam(server);
        const possible = Math.floor(Math.min(free, sharableRam) / 4.0); // share.js coûte 4.00 Go
        if (possible > 0) {
          ns.exec("/js/workers/share.js", server, possible, Math.random());
          sharableRam -= possible * 4.0;
          sharedThreads += possible;
        }
      }
    }

    // --- TABLEAU DE BORD ---
    ns.clearLog();
    const usedRam = ramServers.reduce((acc, s) => acc + ns.getServerUsedRam(s), 0);
    const ramPct = ((usedRam / totalRam) * 100).toFixed(1);
    const sharePower = ns.getSharePower().toFixed(2);
    const topRamConsumers = getRamUsageByScript(ramServers)
      .slice(0, 3)
      .map(([script, ram]) => `${script} ${ns.format.ram(ram)}`)
      .join(" | ");
    const modeTag = hasFormulas ? "🧠 Formulas" : "⚙️ Standard";
    ns.print(`RAM: ${ns.format.ram(usedRam)} / ${ns.format.ram(totalRam)} (${ramPct}%) | Hack: ${ns.getHackingLevel()} | Share: ${sharePower} | ${modeTag}`);
    ns.print(`Market 4S | Cash: ${ns.format.number(ns.getServerMoneyAvailable("home"), 2)}$ | Portefeuille: ${ns.format.number(portfolio.totalValue, 2)}$ | P/L latent: ${ns.format.number(portfolio.totalProfit, 2)}$`);
    ns.print(`Trades: ${recentTrades.join(" | ")}`);
    //ns.print(`TOP RAM: ${topRamConsumers || "aucun processus actif"}`);

    ns.print(`╭──────────────────┬──────────────────┬────────┬────────┬──────────────────────┬───────────────┬────────────╮`);
    ns.print(`│ CIBLE            │ ÉTAT             │ ACTION │ 4S     │ DÉTAILS              │ ARGENT        │ SÉCU       │`);
    ns.print(`├──────────────────┼──────────────────┼────────┼────────┼──────────────────────┼───────────────┼────────────┤`);

    for (const item of statusDisplay) {
      const t = item.target;
      const market = targetMarkets.get(t);
      const action = market?.forecast >= MARKET_BULLISH_THRESHOLD
        ? "GROW"
        : market?.forecast <= MARKET_BEARISH_THRESHOLD
          ? "HACK"
          : "-";
      const forecast = market ? `${(market.forecast * 100).toFixed(1)}%` : "-";
      const mPct = ((ns.getServerMoneyAvailable(t) / ns.getServerMaxMoney(t)) * 100).toFixed(0).padStart(3, " ");
      const sec = `${ns.getServerSecurityLevel(t).toFixed(1)}/${ns.getServerMinSecurityLevel(t).toFixed(1)}`;
      const money = ns.format.number(ns.getServerMoneyAvailable(t), 0);

      ns.print(
        `│ ${t.slice(0, 16).padEnd(16, " ")} │ ${item.state.slice(0, 16).padEnd(16, " ")} │ ${action.padEnd(6, " ")} │ ${forecast.padStart(6, " ")} │ ${item.info.slice(0, 20).padEnd(20, " ")} │ ${mPct}% ${money.padStart(7, " ")}$ │ ${sec.padStart(10, " ")} │`
      );
    }
    ns.print(`╰──────────────────┴──────────────────┴────────┴────────┴──────────────────────┴───────────────┴────────────╯`);
    if (portfolio.positions.length > 0) {
      ns.print(`Positions: ${portfolio.positions.slice(0, 4)
        .map(position => `${position.symbol} ${ns.format.number(position.shares, 0)} sh. (${ns.format.number(position.profit, 2)}$)`)
        .join(" | ")}`);
    }

    // Pause très courte (150ms) pour enchaîner les vagues rapidement !
    await ns.sleep(150);
  }
}
