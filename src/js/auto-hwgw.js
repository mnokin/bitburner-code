/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog("ALL");

  const MAX_TARGETS = ns.args[0] || 5; // 3 à 5 cibles suffisent pour saturer 215 TB
  const HACK_PERCENT = 0.50; // Vole 50% par vague (idéal avec beaucoup de RAM)
  const SPACER = 30; // 30ms d'écart entre chaque action d'une vague

  const workers = ["/js/hwgw/weaken.js", "/js/hwgw/grow.js", "/js/hwgw/hack.js", "/js/hwgw/share.js"];
  const syncedServers = new Set(["home"]);
  const prepTimers = new Map(); // Évite de spammer la phase de préparation

  const WIDTH = 800;
  const HEIGHT = 50 + 10 * MAX_TARGETS;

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

    // 1. Synchronisation unique des scripts workers
    for (const s of ramServers) {
      if (!syncedServers.has(s)) {
        await ns.scp(workers, s, "home");
        syncedServers.add(s);
      }
    }

    const totalRam = ramServers.reduce((acc, s) => acc + ns.getServerMaxRam(s), 0);
    const usedRam = ramServers.reduce((acc, s) => acc + ns.getServerUsedRam(s), 0);
    let totalFreeRam = ramServers.reduce((acc, s) => acc + getFreeRam(s), 0);

    const statusDisplay = [];

    for (const target of targets) {
      const maxMoney = ns.getServerMaxMoney(target);
      const curMoney = ns.getServerMoneyAvailable(target);
      const minSec = ns.getServerMinSecurityLevel(target);
      const curSec = ns.getServerSecurityLevel(target);

      const isPrepped = curSec <= minSec + 0.5 && curMoney >= maxMoney * 0.99;

      if (!isPrepped) {
        // --- PHASE 1 : PRÉPARATION DU SERVEUR ---
        const prepEnd = prepTimers.get(target) || 0;
        if (now < prepEnd) {
          statusDisplay.push({ target, state: "PREP (En cours)", info: `${Math.ceil((prepEnd - now) / 1000)}s` });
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

        // Si on a assez de RAM libre pour toute la vague complète, on tire !
        if (totalFreeRam >= batchRamNeeded) {
          const wTime = ns.getWeakenTime(target);
          const gTime = ns.getGrowTime(target);
          const hTime = ns.getHackTime(target);

          // Calcul des délais pour un atterrissage séquentiel parfait : H -> W1 -> G -> W2
          const hDelay = Math.max(0, wTime - hTime - SPACER);
          const w1Delay = 0;
          const gDelay = Math.max(0, wTime - gTime + SPACER);
          const w2Delay = SPACER * 2;

          distribute("/js/hwgw/hack.js", hThreads, target, hDelay, ramServers);
          distribute("/js/hwgw/weaken.js", w1Threads, target, w1Delay, ramServers);
          distribute("/js/hwgw/grow.js", gThreads, target, gDelay, ramServers);
          distribute("/js/hwgw/weaken.js", w2Threads, target, w2Delay, ramServers);

          totalFreeRam -= batchRamNeeded;
          statusDisplay.push({ target, state: "🔥 BATCHING", info: `${batchTotalThreads} thr/vague` });
        } else {
          statusDisplay.push({ target, state: "RAM PLEINE", info: `Besoin ${ns.format.ram(batchRamNeeded)}` });
        }
      }
    }

    // --- PARTAGE DE RAM (Pendant les creux) ---
    // On garde 20% de RAM libre en réserve pour les prochaines vagues du Batcher
    const ramReserveForBatcher = totalRam * 0.20;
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
    const ramPct = ((usedRam / totalRam) * 100).toFixed(1);
    const sharePower = ns.getSharePower().toFixed(2);
    ns.print(`🚀 BATCHER HWGW | RAM: ${ns.format.ram(usedRam)} / ${ns.format.ram(totalRam)} (${ramPct}%) | Hack: ${ns.getHackingLevel()} | Share: ${sharePower}`);
    ns.print("------------------------------------------------------------------------");
    ns.print("CIBLE            | ÉTAT            | DÉTAILS         | ARGENT   | SÉCU");
    ns.print("------------------------------------------------------------------------");

    for (const item of statusDisplay) {
      const t = item.target;
      const mPct = ((ns.getServerMoneyAvailable(t) / ns.getServerMaxMoney(t)) * 100).toFixed(0).padStart(3, " ");
      const sec = `${ns.getServerSecurityLevel(t).toFixed(1)}/${ns.getServerMinSecurityLevel(t).toFixed(0)}`;

      ns.print(
        `${t.padEnd(16, " ")} | ${item.state.padEnd(15, " ")} | ${item.info.padEnd(15, " ")} | ${mPct}%     | ${sec}`
      );
    }

    // Pause très courte (150ms) pour enchaîner les vagues rapidement !
    await ns.sleep(150);
  }
}
