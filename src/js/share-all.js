/** @param {NS} ns */
export async function main(ns) {
    ns.disableLog("ALL");

    const WORKER = "/js/workers/share.js";
    const workerRam = ns.getScriptRam(WORKER, "home");
    if (!ns.fileExists(WORKER, "home") || workerRam <= 0) {
        ns.tprint(`ERREUR : Worker introuvable ou RAM invalide : ${WORKER}`);
        return;
    }

    const visited = new Set(["home", ...ns.cloud.getServerNames()]);
    /** @type {string[]} */
    const queue = [...visited];
    while (queue.length > 0) {
        const current = queue.shift();
        if (current === undefined) continue;

        for (const neighbor of ns.scan(current)) {
            if (!visited.has(neighbor)) {
                visited.add(neighbor);
                queue.push(neighbor);
            }
        }
    }

    let serversUsed = 0;
    let totalThreads = 0;
    const errors = [];

    for (const server of visited) {
        if (!ns.hasRootAccess(server)) continue;

        if (server !== "home" && !(await ns.scp(WORKER, server, "home"))) {
            errors.push(`Échec de copie du worker vers ${server}.`);
            continue;
        }

        const serverWorkerRam = ns.getScriptRam(WORKER, server);
        if (serverWorkerRam <= 0) {
            errors.push(`Worker introuvable ou RAM invalide sur ${server}.`);
            continue;
        }

        const freeRam = Math.max(0, ns.getServerMaxRam(server) - ns.getServerUsedRam(server));
        const threads = Math.floor((freeRam + 1e-9) / serverWorkerRam);
        if (threads <= 0) continue;

        const pid = ns.exec(WORKER, server, threads, "loop");
        if (pid === 0) {
            errors.push(`Impossible de lancer share.js sur ${server}.`);
            continue;
        }

        serversUsed++;
        totalThreads += threads;
    }

    ns.tprint(`Share lancé sur ${serversUsed} serveurs avec ${ns.format.number(totalThreads, 0)} threads.`);
    for (const error of errors) ns.tprint(`ERREUR : ${error}`);
}
