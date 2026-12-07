/** @param {NS} ns */
export async function main(ns) {
    ns.disableLog("ALL");

    const windowSize = ns.ui.windowSize();
    const  WIDTH = 600;
    const  HEIGHT = 140;
    ns.ui.resizeTail(WIDTH, HEIGHT);
    ns.ui.moveTail(windowSize[0] - WIDTH - 20, windowSize[1] - HEIGHT - 440);
    ns.ui.setTailTitle("Cloud Auto-Upgrade");
    ns.ui.setTailFontSize(14);
    ns.ui.openTail();

    const initialRam = 8;
    const waitMs = 1000;
    const reportedUpgradeFailures = new Set();

    function updateSummary(status, details = "") {
        const servers = ns.cloud.getServerNames();
        const ramLimit = ns.cloud.getRamLimit();
        const totalRam = servers.reduce((sum, hostname) => sum + ns.getServerMaxRam(hostname), 0);

        ns.clearLog();
        ns.print(`Serveurs     : ${servers.length}/${ns.cloud.getServerLimit()}`);
        ns.print(`RAM totale   : ${ns.format.ram(totalRam)} / ${ns.format.ram(ramLimit)} max`);
        ns.print(`Argent dispo : ${ns.format.number(ns.getServerMoneyAvailable("home"), 2)}€`);
        ns.print(`Situation    : ${status}`);
        if (details) ns.print(`Détail       : ${details}`);
    }

    while (true) {
        const servers = ns.cloud.getServerNames();
        const serverLimit = ns.cloud.getServerLimit();

        if (servers.length < serverLimit) {
            const purchaseCost = ns.cloud.getServerCost(initialRam);
            const hostname = `node-${servers.length}`;
            if (ns.getServerMoneyAvailable("home") >= purchaseCost) {
                const purchasedHostname = ns.cloud.purchaseServer(hostname, initialRam);
                if (!purchasedHostname) {
                    ns.tprint(`ERREUR : Impossible d'acheter un serveur de ${initialRam} Go.`);
                    return;
                }
                updateSummary("Serveur acheté", `${purchasedHostname} à ${ns.format.ram(initialRam)}`);
            } else {
                updateSummary(
                    "En attente de fonds pour l'achat",
                    `${hostname} coûte ${ns.format.number(purchaseCost, 2)}€`
                );
            }
            await ns.sleep(waitMs);
            continue;
        }

        const ramLimit = ns.cloud.getRamLimit();
        const upgradeCandidates = servers
            .map(hostname => ({ hostname, ram: ns.getServerMaxRam(hostname) }))
            .filter(server => server.ram < ramLimit)
            .sort((a, b) => a.ram - b.ram);

        if (upgradeCandidates.length === 0) {
            updateSummary("Terminé", "Tous les serveurs cloud sont au maximum");
            ns.tprint("Tous les serveurs cloud sont au maximum. Arrêt d'auto-cloud.");
            return;
        }

        const nextServer = upgradeCandidates[0];
        const nextRam = Math.min(nextServer.ram * 2, ramLimit);
        const nextCost = ns.cloud.getServerUpgradeCost(nextServer.hostname, nextRam);
        if (ns.getServerMoneyAvailable("home") < nextCost) {
            updateSummary(
                "En attente de fonds pour l'upgrade",
                `${nextServer.hostname} : ${ns.format.ram(nextServer.ram)} -> ${ns.format.ram(nextRam)} (${ns.format.number(nextCost, 2)}€)`
            );
        } else {
            updateSummary(
                "Upgrade disponible",
                `${nextServer.hostname} : ${ns.format.ram(nextServer.ram)} -> ${ns.format.ram(nextRam)} (${ns.format.number(nextCost, 2)}€)`
            );
        }

        for (const server of upgradeCandidates) {
            const targetRam = Math.min(server.ram * 2, ramLimit);
            const upgradeCost = ns.cloud.getServerUpgradeCost(server.hostname, targetRam);
            if (upgradeCost < 0) {
                ns.tprint(`ERREUR : Coût invalide pour upgrader ${server.hostname} à ${targetRam} Go.`);
                return;
            }
            if (ns.getServerMoneyAvailable("home") < upgradeCost) continue;

            if (ns.cloud.upgradeServer(server.hostname, targetRam)) {
                reportedUpgradeFailures.delete(server.hostname);
                updateSummary(
                    "Serveur upgradé",
                    `${server.hostname} à ${ns.format.ram(targetRam)}`
                );
                break;
            }

            if (!reportedUpgradeFailures.has(server.hostname)) {
                ns.tprint(`ERREUR : Échec de l'upgrade de ${server.hostname} à ${targetRam} Go; nouvelle tentative ultérieure.`);
                reportedUpgradeFailures.add(server.hostname);
            }
        }

        await ns.sleep(waitMs);
    }
}
