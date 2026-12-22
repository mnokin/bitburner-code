/** @param {NS} ns */
export async function main(ns) {
    const factionInput = ns.args[0]?.toString();
    const faction = Object.values(ns.enums.FactionName).find(name => name === factionInput);
    const neuroFluxArg = ns.args[1];
    const neuroFluxValue = typeof neuroFluxArg === "string" ? neuroFluxArg.toLowerCase() : neuroFluxArg;
    const buyNeuroFlux = neuroFluxValue === true || neuroFluxValue === "true";

    if (!faction) {
        ns.tprint('ERREUR : Indique le nom exact d’une faction. Exemple : run /singularity/augmentation.js "Slum Snakes"');
        return;
    }
    if (neuroFluxValue !== undefined && neuroFluxValue !== true && neuroFluxValue !== false
        && neuroFluxValue !== "true" && neuroFluxValue !== "false") {
        ns.tprint("ERREUR : Le deuxième argument doit être true ou false.");
        return;
    }
    if (!ns.getPlayer().factions.includes(faction)) {
        ns.tprint(`ERREUR : Tu n'es pas encore membre de la faction "${faction}".`);
        return;
    }
    const factionName = /** @type {FactionName} */ (faction);

    ns.disableLog("ALL");
    ns.ui.openTail();

    const factionAugs = ns.singularity.getAugmentationsFromFaction(factionName);
    const standardAugs = factionAugs.filter(aug => aug !== "NeuroFlux Governor");
    const windowSize = ns.ui.windowSize();
    const WIDTH = 620;
    const HEIGHT = 320;
    ns.ui.resizeTail(WIDTH, HEIGHT);
    ns.ui.moveTail(windowSize[0] - WIDTH - 20, windowSize[1] - HEIGHT - 20);
    ns.ui.setTailTitle(`Augmentations : ${factionName}`);
    ns.ui.setTailFontSize(13);

    const failedAugs = new Set();
    let boughtCount = 0;
    let nfgCount = 0;

    function updateTail(status, details = []) {
        const ownedAugs = ns.singularity.getOwnedAugmentations(true);
        const ownedCount = standardAugs.filter(aug => ownedAugs.includes(aug)).length;
        const factionRep = ns.singularity.getFactionRep(factionName);
        const money = ns.getServerMoneyAvailable("home");
        const progress = standardAugs.length > 0
            ? Math.round((ownedCount / standardAugs.length) * 20)
            : 20;

        ns.clearLog();
        ns.print(`Faction : ${factionName}`);
        ns.print(`Réputation : ${ns.format.number(factionRep, 0)}`);
        ns.print(`Augmentations : ${ownedCount}/${standardAugs.length} | Achetées par ce script : ${boughtCount}`);
        ns.print(`[${"#".repeat(progress)}${"-".repeat(20 - progress)}]`);
        ns.print(`Argent disponible : ${ns.format.number(money, 2)}$`);
        if (buyNeuroFlux) ns.print(`NeuroFlux Governor acheté : ${nfgCount} niveau(x)`);
        ns.print(`État : ${status}`);

        for (const detail of details.slice(0, 7)) ns.print(detail);
        if (details.length > 7) ns.print(`… et ${details.length - 7} autre(s).`);
    }

    function getPendingDetails() {
        const ownedAugs = ns.singularity.getOwnedAugmentations(true);
        const factionRep = ns.singularity.getFactionRep(factionName);
        const money = ns.getServerMoneyAvailable("home");

        return standardAugs
            .filter(aug => !ownedAugs.includes(aug))
            .map(aug => {
                if (factionRep < ns.singularity.getAugmentationRepReq(aug)) {
                    return `${aug} — réputation insuffisante`;
                }

                const missingPrereqs = ns.singularity.getAugmentationPrereq(aug)
                    .filter(prereq => !ownedAugs.includes(prereq));
                if (missingPrereqs.length > 0) {
                    return `${aug} — prérequis : ${missingPrereqs.join(", ")}`;
                }

                const price = ns.singularity.getAugmentationPrice(aug);
                if (money < price) {
                    return `${aug} — fonds insuffisants (${ns.format.number(price - money, 2)}$ manquants)`;
                }
                if (failedAugs.has(aug)) return `${aug} — achat refusé par le jeu`;
                return `${aug} — non achetée`;
            });
    }

    const candidates = standardAugs
        .filter(aug => !ns.singularity.getOwnedAugmentations(true).includes(aug))
        .sort((a, b) => ns.singularity.getAugmentationPrice(b) - ns.singularity.getAugmentationPrice(a));

    while (true) {
        let boughtAugmentation = false;
        const ownedAugs = ns.singularity.getOwnedAugmentations(true);
        const factionRep = ns.singularity.getFactionRep(factionName);

        for (const aug of candidates) {
            if (ownedAugs.includes(aug) || failedAugs.has(aug)) continue;
            if (factionRep < ns.singularity.getAugmentationRepReq(aug)) continue;

            const prereqs = ns.singularity.getAugmentationPrereq(aug);
            if (!prereqs.every(prereq => ownedAugs.includes(prereq))) continue;

            const price = ns.singularity.getAugmentationPrice(aug);
            if (ns.getServerMoneyAvailable("home") < price) continue;

            if (ns.singularity.purchaseAugmentation(factionName, aug)) {
                boughtCount++;
                boughtAugmentation = true;
                updateTail(`Achat réussi : ${aug}`);
                break;
            }

            failedAugs.add(aug);
            updateTail(`Achat refusé : ${aug}`);
        }

        if (!boughtAugmentation) break;
    }

    let neuroFluxStatus = "";
    if (buyNeuroFlux) {
        if (!factionAugs.includes("NeuroFlux Governor")) {
            neuroFluxStatus = "NeuroFlux Governor indisponible chez cette faction";
        } else {
            while (true) {
                const nfgPrice = ns.singularity.getAugmentationPrice("NeuroFlux Governor");
                const nfgRep = ns.singularity.getAugmentationRepReq("NeuroFlux Governor");
                const money = ns.getServerMoneyAvailable("home");
                const currentRep = ns.singularity.getFactionRep(factionName);

                if (money < nfgPrice) {
                    neuroFluxStatus = `NeuroFlux en attente : ${ns.format.number(nfgPrice - money, 2)}$ manquants`;
                    break;
                }
                if (currentRep < nfgRep) {
                    neuroFluxStatus = `NeuroFlux en attente : ${ns.format.number(nfgRep - currentRep, 0)} réputation manquante`;
                    break;
                }
                if (!ns.singularity.purchaseAugmentation(factionName, "NeuroFlux Governor")) {
                    neuroFluxStatus = "Achat de NeuroFlux Governor refusé";
                    break;
                }

                nfgCount++;
                updateTail("Achat de NeuroFlux Governor");
            }
        }
    }

    const pendingDetails = getPendingDetails();
    if (neuroFluxStatus) pendingDetails.push(neuroFluxStatus);
    const finalStatus = pendingDetails.length === 0
        ? "Terminé : toutes les augmentations accessibles ont été achetées"
        : "Terminé : certains achats restent bloqués";
    updateTail(finalStatus, pendingDetails);
    ns.tprint(`Terminé pour ${factionName} : ${boughtCount} augmentation(s) achetée(s), ${nfgCount} niveau(x) de NeuroFlux Governor.`);
}
