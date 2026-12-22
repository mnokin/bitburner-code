/** @param {NS} ns */
export async function main(ns) {
    ns.disableLog("ALL");

    const resetInfo = ns.getResetInfo();
    const hasSingularity = resetInfo.currentNode === 4 || (resetInfo.ownedSF.get(4) ?? 0) > 0;
    if (!hasSingularity) {
        ns.tprint("ERREUR : L'installation automatique des backdoors nécessite Singularity (BN4 ou SF4).");
        return;
    }

    ns.ui.openTail();
    const windowSize = ns.ui.windowSize();
    const WIDTH = 560;
    const HEIGHT = 360;
    ns.ui.resizeTail(WIDTH, HEIGHT);
    ns.ui.moveTail(windowSize[0] - WIDTH - 20, windowSize[1] - HEIGHT - 20);
    ns.ui.setTailTitle("Backdoors réseau");
    ns.ui.setTailFontSize(13);

    const startServer = ns.singularity.getCurrentServer();
    const purchasedServers = new Set(ns.cloud.getServerNames());
    const portOpeners = [
        { file: "BruteSSH.exe", open: ns.brutessh },
        { file: "FTPCrack.exe", open: ns.ftpcrack },
        { file: "relaySMTP.exe", open: ns.relaysmtp },
        { file: "HTTPWorm.exe", open: ns.httpworm },
        { file: "SQLInject.exe", open: ns.sqlinject }
    ].filter(opener => ns.fileExists(opener.file, "home"));

    const servers = scanAllServers(ns).filter(server =>
        server !== "home" && !purchasedServers.has(server)
    );
    const results = [];
    const candidates = [];
    let processed = 0;
    let currentTarget = "";
    let status = "Analyse du réseau";

    function updateTail() {
        const installedCount = results.filter(result => result.status.startsWith("Backdoor installée")).length;
        ns.clearLog();
        ns.print(`Départ : ${startServer}`);
        ns.print(`Progression : ${processed}/${servers.length} | Installées : ${installedCount}`);
        ns.print(`Serveur : ${currentTarget || "—"}`);
        ns.print(`État : ${status}`);
        ns.print("");
        for (const result of results.slice(-12)) {
            ns.print(`${result.status} : ${result.server}`);
        }
        if (results.length > 12) ns.print(`… et ${results.length - 12} autre(s).`);
    }

    for (const server of servers) {
        currentTarget = server;
        const serverData = ns.getServer(server);
        if (serverData.backdoorInstalled) {
            results.push({ server, status: "Déjà installée" });
            processed++;
            status = "Serveur déjà sécurisé";
            updateTail();
            continue;
        }

        if (!ns.hasRootAccess(server)) {
            const requiredPorts = ns.getServerNumPortsRequired(server);
            if (portOpeners.length < requiredPorts) {
                results.push({ server, status: `Ignoré : root requis (${requiredPorts} ports)` });
                processed++;
                status = "Prérequis root manquant";
                updateTail();
                continue;
            }

            for (const opener of portOpeners) opener.open(server);
            ns.nuke(server);
            if (!ns.hasRootAccess(server)) {
                results.push({ server, status: "Ignoré : impossible d'obtenir le root" });
                processed++;
                status = "Échec de l'accès root";
                updateTail();
                continue;
            }
        }

        const requiredHacking = ns.getServerRequiredHackingLevel(server);
        const hacking = ns.getPlayer().skills.hacking;
        if (hacking < requiredHacking) {
            results.push({ server, status: `Ignoré : hacking ${hacking}/${requiredHacking}` });
            processed++;
            status = "Niveau de hacking insuffisant";
            updateTail();
            continue;
        }

        candidates.push(server);
    }

    if (candidates.length > 0 && ns.singularity.isBusy()) {
        const work = ns.singularity.getCurrentWork();
        if (!ns.singularity.stopAction()) {
            for (const server of candidates) {
                results.push({ server, status: "Ignoré : impossible d'interrompre l'action en cours" });
                processed++;
            }
            status = "Arrêté : action du joueur toujours en cours";
            updateTail();
            ns.tprint("ERREUR : Impossible d'interrompre l'action du joueur; aucune backdoor n'a été installée.");
            return;
        }
        status = `Action ${work?.type ?? "inconnue"} interrompue`;
        updateTail();
        ns.tprint(`Action ${work?.type ?? "inconnue"} interrompue pour installer les backdoors.`);
    }

    for (const server of candidates) {
        currentTarget = server;
        status = "Connexion et installation";
        updateTail();

        const result = await installBackdoor(ns, startServer, server);
        results.push({
            server,
            status: result.installed
                ? "Backdoor installée"
                : `Échec : ${result.message}`
        });
        processed++;
        status = result.installed ? "Backdoor installée" : "Installation échouée";
        updateTail();
    }

    currentTarget = "";
    status = "Terminé";
    updateTail();

    const installedCount = results.filter(result => result.status.startsWith("Backdoor installée")).length;
    const skippedCount = results.length - installedCount;
    ns.tprint(`Terminé : ${installedCount} backdoor(s) installée(s), ${skippedCount} serveur(s) déjà sécurisé(s) ou ignoré(s).`);
}

/** @param {NS} ns @returns {string[]} */
function scanAllServers(ns) {
    const visited = new Set(["home"]);
    const queue = ["home"];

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

    return Array.from(visited);
}

/**
 * @param {NS} ns
 * @param {string} start
 * @param {string} target
 * @returns {Promise<{installed: boolean, message: string}>}
 */
async function installBackdoor(ns, start, target) {
    const path = findPath(ns, start, target);
    if (!path) return { installed: false, message: "route introuvable" };

    let connectedIndex = 0;
    let installed = false;
    let message = "";
    let returnError = "";

    try {
        for (let i = 1; i < path.length; i++) {
            if (!ns.singularity.connect(path[i])) {
                message = `connexion impossible vers ${path[i]}`;
                break;
            }
            connectedIndex = i;
        }

        if (!message) {
            await ns.singularity.installBackdoor();
            installed = true;
        }
    } catch (error) {
        message = String(error);
    } finally {
        for (let i = connectedIndex - 1; i >= 0; i--) {
            if (!ns.singularity.connect(path[i])) {
                returnError = `impossible de revenir à ${path[i]}`;
                break;
            }
        }
    }

    if (returnError) {
        ns.tprint(`ERREUR : ${target} : ${returnError}.`);
        message = message ? `${message}; ${returnError}` : returnError;
    }
    if (installed) ns.tprint(`Backdoor installée sur ${target}.`);
    return { installed, message };
}

/** @param {NS} ns @param {string} start @param {string} target @returns {string[] | null} */
function findPath(ns, start, target) {
    /** @type {string[][]} */
    const queue = [[start]];
    const visited = new Set([start]);

    while (queue.length > 0) {
        const path = queue.shift();
        if (!path) continue;

        const current = path[path.length - 1];
        if (current === target) return path;

        for (const neighbor of ns.scan(current)) {
            if (!visited.has(neighbor)) {
                visited.add(neighbor);
                queue.push([...path, neighbor]);
            }
        }
    }

    return null;
}