/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog("ALL");

  if (!ns.fileExists("Formulas.exe", "home")) {
    ns.tprint("❌ ERREUR : Formulas.exe est introuvable sur 'home' !");
    return;
  }

  const MAX_TARGETS = ns.args[0] || 6;
  const HACK_PERCENT = 0.50; // Vole 50% par vague
  const SPACER = 30;         // 30ms entre H -> W1 -> G -> W2

  const workers = [
    "/js/hwgw/weaken.js",
    "/js/hwgw/grow.js",
    "/js/hwgw/hack.js",
    "/js/hwgw/share.js"
  ];
  const syncedServers = new Set(["home"]);
  const prepTimers = new Map();


  const WIDTH = 800;
  const HEIGHT = 240;

  ns.ui.setTailTitle("Formulas HWGW");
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

  // Sélection des cibles par simulation parfaite (Formulas)
  function getTopTargets(rootedServers, player) {
    return rootedServers
      .filter(s => ns.getServerMaxMoney(s) > 0 && ns.getServerRequiredHackingLevel(s) <= player.skills.hacking)
      .map(s => {
        // On simule le serveur dans son état idéal (argent max, sécu min)
        const idealServer = ns.getServer(s);
        idealServer.hackDifficulty = idealServer.minDifficulty;
        idealServer.moneyAvailable = idealServer.moneyMax;

        const wTime = ns.formulas.hacking.weakenTime(idealServer, player);
        const hChance = ns.formulas.hacking.hackChance(idealServer, player);
        const hPercent = ns.formulas.hacking.hackPercent(idealServer, player);

        if (hPercent <= 0) return { name: s, score: 0 };

        // Calcul du coût en threads d'une vague idéale pour évaluer la rentabilité par Go de RAM
        const hThreads = Math.max(1, Math.floor(HACK_PERCENT / hPercent));
        const moneyStolen = idealServer.moneyMax * Math.min(0.99, hThreads * hPercent);

        // Score = Argent volé * Chance de succès / Temps de Weaken
        const score = (moneyStolen * hChance) / wTime;
        return { name: s, score };
      })
      .filter(t => t.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_TARGETS)
      .map(t => t.name);
  }

  function getFreeRam(server) {
    const reserve = server === "home" ? 64 : 0;
    return Math.max(0, ns.getServerMaxRam(server) - ns.getServerUsedRam(server) - reserve);
  }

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
        ns.exec(script, server, toRun, target, delay, Math.random());
        remaining -= toRun;
      }
    }
    return threadsNeeded - remaining;
  }

  while (true) {
    const player = ns.getPlayer();
    const rooted = getRootedServers();
    const ramServers = rooted.filter(s => ns.getServerMaxRam(s) > 0);
    const targets = getTopTargets(rooted, player);
    const now = Date.now();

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
      const serverObj = ns.getServer(target);
      const maxMoney = serverObj.moneyMax;
      const curMoney = serverObj.moneyAvailable;
      const minSec = serverObj.minDifficulty;
      const curSec = serverObj.hackDifficulty;

      const isPrepped = curSec <= minSec + 0.5 && curMoney >= maxMoney * 0.98;

      if (!isPrepped) {
        // --- PHASE 1 : PRÉPARATION AVEC FORMULAS ---
        const prepEnd = prepTimers.get(target) || 0;
        if (now < prepEnd) {
          statusDisplay.push({ target, state: "PREP (En cours)", info: `${Math.ceil((prepEnd - now) / 1000)}s` });
          continue;
        }

        const wTime = ns.formulas.hacking.weakenTime(serverObj, player);
        const gTime = ns.formulas.hacking.growTime(serverObj, player);

        if (curSec > minSec + 0.5) {
          const wThreads = Math.ceil((curSec - minSec) / 0.05);
          distribute("/js/hwgw/weaken.js", wThreads, target, 0, ramServers);
          prepTimers.set(target, now + wTime + 200);
          statusDisplay.push({ target, state: "PREP WEAKEN", info: `${wThreads} thr` });
        } else {
          // Calcul exact des threads de grow avec Formulas !
          const gThreads = Math.ceil(ns.formulas.hacking.growThreads(serverObj, player, maxMoney));
          const wThreads = Math.ceil((gThreads * 0.004) / 0.05) + 2;

          const gDelay = Math.max(0, wTime - gTime - SPACER);
          distribute("/js/hwgw/grow.js", gThreads, target, gDelay, ramServers);
          distribute("/js/hwgw/weaken.js", wThreads, target, 0, ramServers);
          prepTimers.set(target, now + wTime + 200);
          statusDisplay.push({ target, state: "PREP GROW+W", info: `${gThreads + wThreads} thr` });
        }

      } else {
        // --- PHASE 2 : BATCHING HWGW PARFAIT (Simulation sur état idéal) ---
        const idealServer = { ...serverObj, moneyAvailable: maxMoney, hackDifficulty: minSec };

        const hPercent = ns.formulas.hacking.hackPercent(idealServer, player);
        if (hPercent <= 0) continue;

        const hThreads = Math.max(1, Math.floor(HACK_PERCENT / hPercent));
        const actualHackPct = Math.min(0.99, hThreads * hPercent);

        // On simule le serveur juste après le Hack pour calculer le Grow exact nécessaire !
        const postHackServer = {
          ...idealServer,
          moneyAvailable: maxMoney * (1 - actualHackPct),
          hackDifficulty: minSec + (hThreads * 0.002)
        };

        // growThreads calcule le nombre exact de threads pour remonter à maxMoney (avec +2% de marge de sécu)
        const gThreads = Math.ceil(ns.formulas.hacking.growThreads(postHackServer, player, maxMoney) * 1.02);
        const w1Threads = Math.ceil((hThreads * 0.002) / 0.05) + 1;
        const w2Threads = Math.ceil((gThreads * 0.004) / 0.05) + 1;

        const batchTotalThreads = hThreads + w1Threads + gThreads + w2Threads;
        const batchRamNeeded = batchTotalThreads * 1.75;

        if (totalFreeRam >= batchRamNeeded) {
          // Temps calculés sur l'état idéal (garantit que les vagues suivantes sont calées au millimètre)
          const wTime = ns.formulas.hacking.weakenTime(idealServer, player);
          const gTime = ns.formulas.hacking.growTime(idealServer, player);
          const hTime = ns.formulas.hacking.hackTime(idealServer, player);

          const hDelay = Math.max(0, wTime - hTime - SPACER);
          const w1Delay = 0;
          const gDelay = Math.max(0, wTime - gTime + SPACER);
          const w2Delay = SPACER * 2;

          distribute("/js/hwgw/hack.js", hThreads, target, hDelay, ramServers);
          distribute("/js/hwgw/weaken.js", w1Threads, target, w1Delay, ramServers);
          distribute("/js/hwgw/grow.js", gThreads, target, gDelay, ramServers);
          distribute("/js/hwgw/weaken.js", w2Threads, target, w2Delay, ramServers);

          totalFreeRam -= batchRamNeeded;
          statusDisplay.push({ target, state: "⚡ FORMULA HWGW", info: `${batchTotalThreads} thr/vague` });
        } else {
          statusDisplay.push({ target, state: "RAM PLEINE", info: `Besoin ${ns.format.ram(batchRamNeeded)}` });
        }
      }
    }

    // --- PARTAGE DE RAM (Pendant les creux, home en dernier) ---
    const ramReserveForBatcher = totalRam * 0.15;
    let sharableRam = totalFreeRam - ramReserveForBatcher;

    if (sharableRam > 4) {
      const shareServers = [...ramServers].sort((a, b) => (a === "home" ? 1 : b === "home" ? -1 : 0));
      for (const server of shareServers) {
        if (sharableRam < 4) break;
        const free = getFreeRam(server);
        const possible = Math.floor(Math.min(free, sharableRam) / 4.0);
        if (possible > 0) {
          ns.exec("/js/hwgw/share.js", server, possible, Math.random());
          sharableRam -= possible * 4.0;
        }
      }
    }

    // --- TABLEAU DE BORD ---
    ns.clearLog();
    const ramPct = ((usedRam / totalRam) * 100).toFixed(1);
    const sharePower = ns.getSharePower().toFixed(2);
    ns.print(`RAM: ${ns.format.ram(usedRam)} / ${ns.format.ram(totalRam)} (${ramPct}%) | Hack: ${ns.getHackingLevel()} | Share: ${sharePower}`);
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

    await ns.sleep(150);
  }
}
