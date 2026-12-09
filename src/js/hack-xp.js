/** @param {NS} ns */
export async function main(ns) {
    ns.disableLog("ALL");
    ns.ui.openTail();

    const WIDTH = 320;
    const HEIGHT = 135;
    const TARGET = "joesguns";
    const WORKER = "/js/workers/xp.js";
    const WORKER_RAM = ns.getScriptRam(WORKER);

    ns.ui.resizeTail(WIDTH, HEIGHT);

    ns.ui.setTailTitle("Xp Farm: Hack");
    ns.ui.setTailFontSize(13);


    if (!ns.fileExists(WORKER, "home")) {
        ns.tprint(`Le script ${WORKER} est introuvable sur home. Veuillez le créer avant de lancer ce script.`);
        return;
    }


    // 1. Ouvre les ports et prend le contrôle de joesguns si ce n'est pas déjà fait
    if (!ns.hasRootAccess(TARGET)) {
        if (ns.fileExists("BruteSSH.exe", "home")) ns.brutessh(TARGET);
        ns.nuke(TARGET);
    }

    // 2. Récupère tous les serveurs du réseau (Cloud Servers + serveurs publics)
    const allServers = scanAllServers(ns);
    let totalThreads = 0;
    let serversUsed = 0;

    for (const server of allServers) {
        if (!ns.hasRootAccess(server)) continue;

        // Copie le worker sur le serveur distant
        if (server !== "home") {
            await ns.scp(WORKER, server, "home");
            // Stoppe les anciens scripts de hacking classiques sur les Cloud Servers pour libérer toute la RAM
            ns.killall(server);
        }

        // Calcule la RAM disponible (on garde 32 Go libres sur home pour ton script de gang)
        const maxRam = ns.getServerMaxRam(server);
        const usedRam = ns.getServerUsedRam(server);
        const reserve = server === "home" ? 32 : 0;
        const freeRam = Math.max(0, maxRam - usedRam - reserve);

        const threads = Math.floor(freeRam / WORKER_RAM);
        if (threads > 0) {
            ns.exec(WORKER, server, threads, TARGET);
            totalThreads += threads;
            serversUsed++;
        }
    }

    // 3. Affiche le suivi en temps réel du gain d'XP
    while (true) {
        ns.clearLog();
        const player = ns.getPlayer();
        const xpRate = ns.getTotalScriptExpGain(); // XP gagnée par seconde par tous les scripts

        ns.print(`🚀 FARM XP PUR EN COURS SUR : ${TARGET.toUpperCase()}`);
        ns.print(`🖥️ Serveurs actifs : ${serversUsed}`);
        ns.print(`🧵 Threads déployés : ${ns.format.number(totalThreads, 0)}`);
        ns.print(`⚡ Vitesse XP       : +${ns.format.number(xpRate, 2)} XP/sec`);
        ns.print(`🎯 Niveau Hacking   : ${player.skills.hacking} / 3000`);
        await ns.sleep(2000);
    }
}

function scanAllServers(ns) {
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
    return Array.from(visited);
}
