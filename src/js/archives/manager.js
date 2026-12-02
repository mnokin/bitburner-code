/** @param {NS} ns */
export async function main(ns) {
    const target = ns.args[0] || "phantasy";
    const host = ns.getHostname();
    const moneyThresh = ns.getServerMaxMoney(target) * 0.85;
    const securityThresh = ns.getServerMinSecurityLevel(target) + 2;

    while (true) {
        // Calcul de la RAM libre sur le serveur actuel (en gardant 10 Go de marge sur home)
        const reserve = host === "home" ? 16 : 0;
        const freeRam = ns.getServerMaxRam(host) - ns.getServerUsedRam(host) - reserve;
        const maxThreads = Math.floor(freeRam / 1.75);

        if (maxThreads > 0) {
            if (ns.getServerSecurityLevel(target) > securityThresh) {
                ns.run("/js/weaken.js", maxThreads, target);
                await ns.sleep(ns.getWeakenTime(target) + 200);
            } else if (ns.getServerMoneyAvailable(target) < moneyThresh) {
                ns.run("/js/grow.js", maxThreads, target);
                await ns.sleep(ns.getGrowTime(target) + 200);
            } else {
                // On limite les threads de hack pour ne voler que ~25% du serveur
                const hackPercent = ns.hackAnalyze(target);
                const idealHackThreads = Math.max(1, Math.floor(0.25 / hackPercent));
                const threadsToUse = Math.min(maxThreads, idealHackThreads);

                ns.run("/js/hack.js", threadsToUse, target);
                await ns.sleep(ns.getHackTime(target) + 200);
            }
        } else {
            await ns.sleep(1000);
        }
    }
}
