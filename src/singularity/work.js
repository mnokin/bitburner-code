/** @param {NS} ns */
export async function main(ns) {
    const parseTarget = (value, fallback) => {
        if (value === undefined) return fallback;
        if (typeof value === "boolean") return Number.NaN;
        return Number(value);
    };
    const targetHack = parseTarget(ns.args[0], 500);
    const targetCha = parseTarget(ns.args[1], 300);
    const fieldInput = ns.args[2]?.toString() ?? ns.enums.JobField.software;
    const field = Object.values(ns.enums.JobField).find(value => value === fieldInput);
    const focus = false;

    if (!Number.isFinite(targetHack) || targetHack < 0 || !Number.isFinite(targetCha) || targetCha < 0) {
        ns.tprint("ERREUR : Les objectifs de hacking et de charisme doivent être des nombres positifs ou nuls.");
        return;
    }
    if (!field) {
        ns.tprint(`ERREUR : Domaine d'emploi invalide : ${fieldInput}`);
        return;
    }

    /** @type {Array<{name: CompanyName, city: CityName, faction: FactionName, server: string}>} */
    const megacorps = [
        { name: "ECorp", city: "Aevum", faction: "ECorp", server: "ecorp" },
        { name: "MegaCorp", city: "Sector-12", faction: "MegaCorp", server: "megacorp" },
        { name: "KuaiGong International", city: "Chongqing", faction: "KuaiGong International", server: "kuai-gong" },
        { name: "Four Sigma", city: "Sector-12", faction: "Four Sigma", server: "4sigma" },
        { name: "NWO", city: "Volhaven", faction: "NWO", server: "nwo" },
        { name: "Blade Industries", city: "Sector-12", faction: "Blade Industries", server: "blade" },
        { name: "OmniTek Incorporated", city: "Volhaven", faction: "OmniTek Incorporated", server: "omnitek" },
        { name: "Bachman & Associates", city: "Aevum", faction: "Bachman & Associates", server: "b-and-a" },
        { name: "Clarke Incorporated", city: "Aevum", faction: "Clarke Incorporated", server: "clarkinc" },
        { name: "Fulcrum Technologies", city: "Aevum", faction: "Fulcrum Secret Technologies", server: "fulcrumassets" }
    ];

    const uniCity = "Volhaven";
    const uniName = "ZB Institute of Technology";

    ns.disableLog("ALL");
    ns.ui.openTail();
    const windowSize = ns.ui.windowSize();
    const WIDTH = 560;
    const HEIGHT = 170;
    ns.ui.resizeTail(WIDTH, HEIGHT);
    ns.ui.moveTail(windowSize[0] - WIDTH - 20, windowSize[1] - HEIGHT - 20);
    ns.ui.setTailTitle("Corporate Faction Farm");
    ns.ui.setTailFontSize(13);

    let currentCompany = "Entraînement initial";

    function updateTail(status, details = "") {
        const player = ns.getPlayer();
        ns.clearLog();
        ns.print(`Objectifs : Hacking ${targetHack} | Charisme ${targetCha}`);
        ns.print(`Niveaux : Hacking ${player.skills.hacking.toFixed(1)} | Charisme ${player.skills.charisma.toFixed(1)}`);
        ns.print(`Entreprise : ${currentCompany}`);
        ns.print(`État : ${status}`);
        if (details) ns.print(details);
    }

    /** @param {string} start @param {string} target @returns {string[] | null} */
    function findPath(start, target) {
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

    /** @param {string} serverName @returns {Promise<boolean>} */
    async function tryInstallBackdoor(serverName) {
        if (!ns.serverExists(serverName)) {
            updateTail("Serveur introuvable", serverName);
            return false;
        }

        const server = ns.getServer(serverName);
        if (server.backdoorInstalled) return true;

        const requiredHackingSkill = ns.getServerRequiredHackingLevel(serverName);
        if (!server.hasAdminRights) {
            updateTail("Backdoor ignorée : accès root requis", serverName);
            return false;
        }
        if (ns.getPlayer().skills.hacking < requiredHackingSkill) {
            updateTail("Backdoor en attente du niveau de hacking", `Requis : ${requiredHackingSkill}`);
            return false;
        }

        const start = ns.singularity.getCurrentServer();
        const path = findPath(start, serverName);
        if (!path) {
            updateTail("Route introuvable", serverName);
            return false;
        }

        let connectedIndex = 0;
        let installed = false;
        try {
            for (let i = 1; i < path.length; i++) {
                if (!ns.singularity.connect(path[i])) {
                    updateTail("Connexion échouée", `Impossible de rejoindre ${path[i]}`);
                    return false;
                }
                connectedIndex = i;
            }

            updateTail("Installation de la backdoor", serverName);
            await ns.singularity.installBackdoor();
            installed = true;
            ns.tprint(`Backdoor installée sur ${serverName} !`);
        } catch (error) {
            updateTail("Échec de l'installation de la backdoor", `${serverName} : ${String(error)}`);
            ns.tprint(`ERREUR : Backdoor impossible sur ${serverName} : ${String(error)}`);
        } finally {
            for (let i = connectedIndex - 1; i >= 0; i--) {
                if (!ns.singularity.connect(path[i])) {
                    updateTail("Retour réseau impossible", `Impossible de revenir à ${path[i]}`);
                    ns.tprint(`ERREUR : Impossible de revenir à ${path[i]} après la tentative de backdoor.`);
                    break;
                }
            }
        }

        return installed;
    }

    /** @param {CityName} destination */
    async function ensureCity(destination) {
        while (ns.getPlayer().city !== destination) {
            const money = ns.getServerMoneyAvailable("home");
            if (money < 200000) {
                updateTail("En attente d'argent pour voyager", `${destination} : ${ns.format.number(money, 0)} / 200 000 $`);
                await ns.sleep(10000);
                continue;
            }

            if (ns.singularity.travelToCity(destination)) {
                updateTail("Voyage en cours", destination);
                await ns.sleep(1000);
            } else {
                updateTail("Voyage échoué, nouvel essai", destination);
                await ns.sleep(10000);
            }
        }
    }

    /**
     * @param {string} statName
     * @param {() => number} getCurrentLevel
     * @param {number} targetLevel
     * @param {UniversityClassType} courseName
     */
    async function trainStat(statName, getCurrentLevel, targetLevel, courseName) {
        if (getCurrentLevel() >= targetLevel) return;

        await ensureCity(uniCity);
        while (getCurrentLevel() < targetLevel) {
            const currentWork = ns.singularity.getCurrentWork();
            if (!currentWork || currentWork.type !== "CLASS" || currentWork.classType !== courseName) {
                if (!ns.singularity.universityCourse(uniName, courseName, focus)) {
                    updateTail(`Impossible de démarrer le cours : ${statName}`, uniName);
                    await ns.sleep(10000);
                    continue;
                }
            }
            updateTail(`Étude : ${statName}`, `Niveau ${getCurrentLevel().toFixed(1)} / ${targetLevel}`);
            await ns.sleep(10000);
        }
        updateTail(`Objectif atteint : ${statName}`, `Niveau ${getCurrentLevel().toFixed(1)}`);
    }

    await trainStat("Hacking", () => ns.getPlayer().skills.hacking, targetHack, ns.enums.UniversityClassType.algorithms);
    await trainStat("Charisme", () => ns.getPlayer().skills.charisma, targetCha, ns.enums.UniversityClassType.leadership);

    for (const corp of megacorps) {
        if (ns.getPlayer().factions.includes(corp.faction)) {
            currentCompany = corp.name;
            updateTail("Faction déjà rejointe");
            continue;
        }

        if (ns.singularity.checkFactionInvitations().includes(corp.faction)) {
            if (!ns.singularity.joinFaction(corp.faction) && !ns.getPlayer().factions.includes(corp.faction)) {
                updateTail("Échec de l'adhésion à la faction", corp.faction);
                ns.tprint(`ERREUR : Impossible de rejoindre ${corp.faction}.`);
                return;
            }
            ns.tprint(`Faction rejointe : ${corp.faction} !`);
            continue;
        }

        currentCompany = corp.name;
        await tryInstallBackdoor(corp.server);
        await ensureCity(corp.city);

        while (true) {
            const server = ns.getServer(corp.server);
            if (!server.backdoorInstalled) await tryInstallBackdoor(corp.server);

            if (ns.singularity.checkFactionInvitations().includes(corp.faction)) {
                if (!ns.singularity.joinFaction(corp.faction) && !ns.getPlayer().factions.includes(corp.faction)) {
                    updateTail("Échec de l'adhésion à la faction", corp.faction);
                    ns.tprint(`ERREUR : Impossible de rejoindre ${corp.faction}.`);
                    return;
                }
                ns.tprint(`Faction débloquée et rejointe : ${corp.faction} !`);
                break;
            }

            const currentRep = ns.singularity.getCompanyRep(corp.name);
            const requiredRep = server.backdoorInstalled ? 300000 : 400000;
            updateTail("Farm de réputation", `${ns.format.number(currentRep, 0)} / ${ns.format.number(requiredRep, 0)} rép.`);
            if (currentRep >= requiredRep) {
                await ns.sleep(5000);
                continue;
            }

            const promotion = ns.singularity.applyToCompany(corp.name, field);
            const currentWork = ns.singularity.getCurrentWork();
            let workStatus = promotion ? `Promotion : ${promotion}` : "Farm de réputation";
            if (!currentWork || currentWork.type !== "COMPANY" || currentWork.companyName !== corp.name) {
                if (!ns.singularity.workForCompany(corp.name, focus)) {
                    workStatus = "Impossible de démarrer le travail";
                }
            }

            updateTail(workStatus, `${ns.format.number(currentRep, 0)} / ${ns.format.number(requiredRep, 0)} rép.`);
            await ns.sleep(30000);
        }
    }

    updateTail("Terminé", "Toutes les factions de mégacorporations ont été débloquées.");
    ns.tprint("Toutes les factions de mégacorporations ont été débloquées !");
}
