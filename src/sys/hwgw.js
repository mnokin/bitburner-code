/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog("ALL");

  const MAX_TARGETS = Math.max(1, Number.parseInt(ns.args[0]?.toString() ?? "5", 10) || 5);
  const HACK_PERCENT = 0.15; // Vole 25% par vague (idéal avec beaucoup de RAM)


  const SPACER = 30; // 30ms d'écart entre chaque action d'une vague

  const workers = ["/js/hwgw/weaken.js", "/js/hwgw/grow.js", "/js/hwgw/hack.js", "/js/hwgw/share.js"];
  const syncedServers = new Set(["home"]);
  const prepTimers = new Map(); // Évite de spammer la phase de préparation
  const batchTimers = new Map(); // Évite de lancer une préparation pendant un batch actif
  const hackEndTimes = new Map();

  const WIDTH = 800;
  const HEIGHT = 90 + MAX_TARGETS * 30;

  ns.ui.setTailTitle("Batcher HWGW");
  ns.ui.setTailFontSize(14);
  ns.ui.openTail();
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

  function getTopTargets(rootedServers) {
    const maxReqHack = Math.max(1, Math.floor(ns.getHackingLevel() * 0.75));
    return rootedServers
      .filter(s => ns.getServerMaxMoney(s) > 0 && ns.getServerRequiredHackingLevel(s) <= maxReqHack)
      .map(s => {
        const score = ((ns.getServerMaxMoney(s) / ns.getServerMinSecurityLevel(s)) * ns.hackAnalyzeChance(s)) / ns.getWeakenTime(s);
        return { name: s, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_TARGETS)
      .map(t => t.name);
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

        const action = process.filename.endsWith("/hwgw/hack.js")
          ? "hack"
          : process.filename.endsWith("/hwgw/grow.js")
            ? "grow"
            : process.filename.endsWith("/hwgw/weaken.js")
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
        if (process.filename === "/js/hwgw/share.js") ns.kill(process.pid);
      }
    }
  }

  // Distribue les threads sur le réseau et retourne le nombre lancé
  function distribute(script, threadsNeeded, target, delay, ramServers) {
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
        ns.exec(script, server, toRun, target, delay, Math.random());
        remaining -= toRun;
      }
    }
    return threadsNeeded - remaining;
  }

  while (true) {
    const rooted = getRootedServers();
    const ramServers = rooted.filter(s => ns.getServerMaxRam(s) > 0);
    const targets = getTopTargets(rooted);
    const now = Date.now();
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
      const maxMoney = ns.getServerMaxMoney(target);
      const curMoney = ns.getServerMoneyAvailable(target);
      const minSec = ns.getServerMinSecurityLevel(target);
      const curSec = ns.getServerSecurityLevel(target);

      const prepEnd = prepTimers.get(target) || 0;
      if (now < prepEnd) {
        statusDisplay.push({ target, state: "PREP (En cours)", info: `${Math.ceil((prepEnd - now) / 1000)}s` });
        continue;
      }

      const isPrepped = curSec <= minSec + 0.5 && curMoney >= maxMoney * 0.99;

      if (!isPrepped) {
        // --- PHASE 1 : PRÉPARATION DU SERVEUR ---
        const batchEnd = batchTimers.get(target) || 0;
        if (now < batchEnd) {
          statusDisplay.push({ target, state: "BATCH EN COURS", info: `${Math.ceil((batchEnd - now) / 1000)}s` });
          continue;
        }

        const wTime = ns.getWeakenTime(target);
        const gTime = ns.getGrowTime(target);

        if (curSec > minSec + 0.5) {
          const wThreads = Math.ceil((curSec - minSec) / 0.05);
          distribute("/js/hwgw/weaken.js", wThreads, target, 0, ramServers);
          prepTimers.set(target, now + wTime + 200);
          statusDisplay.push({ target, state: "PREP WEAKEN", info: `${wThreads} thr` });
        } else {
          const mult = maxMoney / Math.max(1, curMoney);
          const gThreads = Math.ceil(ns.growthAnalyze(target, mult));
          const wThreads = Math.ceil((gThreads * 0.004) / 0.05) + 2; // +2 de marge de sécurité

          // On synchronise Grow et Weaken pour qu'ils finissent ensemble
          const gDelay = Math.max(0, wTime - gTime - SPACER);
          distribute("/js/hwgw/grow.js", gThreads, target, gDelay, ramServers);
          distribute("/js/hwgw/weaken.js", wThreads, target, 0, ramServers);
          prepTimers.set(target, now + wTime + 200);
          statusDisplay.push({ target, state: "PREP GROW+W", info: `${gThreads + wThreads} thr` });
        }

      } else {
        // --- PHASE 2 : BATCHING HWGW ---
        const hPercent = ns.hackAnalyze(target);
        if (hPercent <= 0) continue;

        const hThreads = Math.max(1, Math.floor(HACK_PERCENT / hPercent));
        const actualHackPct = Math.min(0.99, hThreads * hPercent);

        // Calcul des threads de compensation avec une légère marge de sécurité (+5%)
        const growMult = 1 / (1 - actualHackPct);
        const gThreads = Math.ceil(ns.growthAnalyze(target, growMult) * 1.05);

        const w1Threads = Math.ceil((hThreads * 0.002) / 0.05) + 1;
        const w2Threads = Math.ceil((gThreads * 0.004) / 0.05) + 2;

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
          const wTime = ns.getWeakenTime(target);
          const gTime = ns.getGrowTime(target);
          const hTime = ns.getHackTime(target);

          // Calcul des délais pour un atterrissage séquentiel parfait : H -> W1 -> G -> W2
          const hDelay = Math.max(0, wTime - hTime - SPACER);
          const w1Delay = 0;
          const gDelay = Math.max(0, wTime - gTime + SPACER);
          const w2Delay = SPACER * 2;

          const launchedHackThreads = distribute("/js/hwgw/hack.js", hThreads, target, hDelay, ramServers);
          if (launchedHackThreads > 0) {
            const endTimes = hackEndTimes.get(target) || [];
            endTimes.push(now + hDelay + hTime);
            hackEndTimes.set(target, endTimes);
          }
          distribute("/js/hwgw/weaken.js", w1Threads, target, w1Delay, ramServers);
          distribute("/js/hwgw/grow.js", gThreads, target, gDelay, ramServers);
          distribute("/js/hwgw/weaken.js", w2Threads, target, w2Delay, ramServers);

          batchTimers.set(target, now + wTime + w2Delay + 200);
          totalFreeRam -= batchRamNeeded;
          statusDisplay.push({ target, state: "BATCHING", info: `${batchTotalThreads} thr/vague` });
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
          ns.exec("/js/hwgw/share.js", server, possible, Math.random());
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
    ns.print(`RAM: ${ns.format.ram(usedRam)} / ${ns.format.ram(totalRam)} (${ramPct}%) | Hack: ${ns.getHackingLevel()} | Share: ${sharePower}`);
    //ns.print(`TOP RAM: ${topRamConsumers || "aucun processus actif"}`);

    ns.print(`╭──────────────────┬──────────────────┬──────────────────────┬────────────┬───────────╮`);
    ns.print(`│ CIBLE            │ ÉTAT             │ DÉTAILS              │ ARGENT     │ SÉCU      │`);
    ns.print(`├──────────────────┼──────────────────┼──────────────────────┼────────────┼───────────┤`);


    for (const item of statusDisplay) {
      const t = item.target;
      const mPct = ((ns.getServerMoneyAvailable(t) / ns.getServerMaxMoney(t)) * 100).toFixed(0).padStart(3, " ");
      const sec = `${ns.getServerSecurityLevel(t).toFixed(1)}/${ns.getServerMinSecurityLevel(t).toFixed(1)}`;
      const money = ns.format.number(ns.getServerMoneyAvailable(t), 0);

      ns.print(
        `│ ${t.padEnd(16, " ")} │ ${item.state.padEnd(16, " ")} │ ${item.info.padEnd(20, " ")} │ ${mPct.padStart(3, " ")}% ${money.padStart(4, " ")}€ │ ${sec.padStart(9, " ")} │`
      );
    }
    ns.print(`╰──────────────────┴──────────────────┴──────────────────────┴────────────┴───────────╯`);

    // Pause très courte (150ms) pour enchaîner les vagues rapidement !
    await ns.sleep(150);
  }
}
