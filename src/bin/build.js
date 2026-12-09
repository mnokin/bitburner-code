/** @param {NS} ns */
export async function main(ns) {
    ns.disableLog("ALL");
    ns.ui.openTail();
    ns.ui.setTailTitle("Build servers");
    ns.ui.resizeTail(520, 180);

    const SERVER_COUNT = 25;
    const INITIAL_RAM = 8;
    const DESIRED_RAM = 256;
    const WAIT_MS = 1000;
    const serverLimit = ns.cloud.getServerLimit();
    const ramLimit = ns.cloud.getRamLimit();

    if (serverLimit < SERVER_COUNT) {
        ns.tprint(`ERREUR : La limite actuelle est de ${serverLimit} serveurs; 25 sont requis.`);
        return;
    }
    if (ramLimit < INITIAL_RAM) {
        ns.tprint(`ERREUR : La limite RAM actuelle (${ns.format.ram(ramLimit)}) est inférieure à ${ns.format.ram(INITIAL_RAM)}.`);
        return;
    }

    // 200 Go n'est pas un palier valide; 256 Go est le palier puissance de deux le plus proche.
    const targetRam = Math.min(DESIRED_RAM, 2 ** Math.floor(Math.log2(ramLimit)));
    if (targetRam < INITIAL_RAM) {
        ns.tprint(`ERREUR : La limite RAM actuelle ne permet pas ${ns.format.ram(INITIAL_RAM)} par serveur.`);
        return;
    }

    const purchaseCost = ns.cloud.getServerCost(INITIAL_RAM);
    if (!Number.isFinite(purchaseCost) || purchaseCost < 0) {
        ns.tprint(`ERREUR : Coût invalide pour acheter un serveur de ${INITIAL_RAM} Go.`);
        return;
    }

    while (true) {
        const servers = ns.cloud.getServerNames();
        const managedServers = servers.slice(0, SERVER_COUNT);
        const upgradedCount = managedServers.filter(hostname => ns.getServerMaxRam(hostname) >= targetRam).length;

        ns.clearLog();
        ns.print(`Serveurs : ${Math.min(servers.length, SERVER_COUNT)}/${SERVER_COUNT}`);
        ns.print(`Objectif RAM : ${ns.format.ram(targetRam)} par serveur`);
        ns.print(`RAM prête : ${upgradedCount}/${SERVER_COUNT}`);
        ns.print(`Argent : ${ns.format.number(ns.getServerMoneyAvailable("home"), 2)}€`);

        if (servers.length < SERVER_COUNT) {
            let index = servers.length;
            let hostname = `node-${index}`;
            while (servers.includes(hostname)) {
                hostname = `node-${++index}`;
            }

            if (ns.getServerMoneyAvailable("home") < purchaseCost) {
                ns.print(`En attente de fonds pour acheter ${hostname} (${ns.format.number(purchaseCost, 2)}€).`);
                await ns.sleep(WAIT_MS);
                continue;
            }

            const purchasedHostname = ns.cloud.purchaseServer(hostname, INITIAL_RAM);
            if (!purchasedHostname) {
                ns.tprint(`ERREUR : Impossible d'acheter ${hostname}.`);
                return;
            }
            ns.print(`Serveur acheté : ${purchasedHostname} (${ns.format.ram(INITIAL_RAM)}).`);
            await ns.sleep(WAIT_MS);
            continue;
        }

        const upgradeCandidates = managedServers
            .map(hostname => ({ hostname, ram: ns.getServerMaxRam(hostname) }))
            .filter(server => server.ram < targetRam)
            .sort((a, b) => a.ram - b.ram);

        if (upgradeCandidates.length === 0) {
            ns.print("Terminé : les 25 serveurs ont atteint leur objectif RAM.");
            ns.tprint(`Terminé : ${SERVER_COUNT} serveurs de ${ns.format.ram(targetRam)}.`);
            return;
        }

        const nextServer = upgradeCandidates[0];
        const upgradeCost = ns.cloud.getServerUpgradeCost(nextServer.hostname, targetRam);
        if (!Number.isFinite(upgradeCost) || upgradeCost < 0) {
            ns.tprint(`ERREUR : Coût invalide pour upgrader ${nextServer.hostname} à ${targetRam} Go.`);
            return;
        }
        if (ns.getServerMoneyAvailable("home") < upgradeCost) {
            ns.print(`En attente de fonds pour ${nextServer.hostname} : ${ns.format.ram(nextServer.ram)} -> ${ns.format.ram(targetRam)} (${ns.format.number(upgradeCost, 2)}€).`);
            await ns.sleep(WAIT_MS);
            continue;
        }
        if (!ns.cloud.upgradeServer(nextServer.hostname, targetRam)) {
            ns.tprint(`ERREUR : Échec de l'upgrade de ${nextServer.hostname} à ${targetRam} Go.`);
            return;
        }

        ns.print(`${nextServer.hostname} upgradé à ${ns.format.ram(targetRam)}.`);
        await ns.sleep(WAIT_MS);
    }
}
