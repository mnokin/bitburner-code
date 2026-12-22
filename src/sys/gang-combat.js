/** @param {NS} ns */
export async function main(ns) {
    ns.disableLog("ALL");
    ns.ui.openTail();

    const windowSize = ns.ui.windowSize();
    const WIDTH = 520;
    const HEIGHT = 430;
    const TARGET_WIN_CHANCE = 0.64; // Seuil minimum de chance de victoire pour lancer la guerre

    ns.ui.resizeTail(WIDTH, HEIGHT);
    ns.ui.moveTail(windowSize[0] - WIDTH - 20, windowSize[1] - HEIGHT - 20);
    ns.ui.setTailTitle("Gang Manager");
    ns.ui.setTailFontSize(13);



    const membersnames = [
        "Shiro", "Haku", "Nezuko", "Renji", "Mei", "Sora",
        "Kaede", "Taro", "Akira", "Hinata", "Kaito", "Yuna"
    ];

    while (true) {
        ns.clearLog();

        if (!ns.gang.inGang()) {
            ns.print("⏳ En attente de la création du gang...");
            await ns.sleep(5000);
            continue;
        }

        const hasFormulas = ns.fileExists("Formulas.exe", "home");
        const myGang = ns.gang.getGangInformation();

        // 1. Recrutement automatique
        while (ns.gang.canRecruitMember()) {
            const count = ns.gang.getMemberNames().length;
            const name = membersnames[count] || `Membre-${count + 1}`;
            ns.gang.recruitMember(name);
        }

        const members = ns.gang.getMemberNames();
        const allEquipment = ns.gang.getEquipmentNames();
        const taskStats = ns.gang.getTaskNames().map(t => ns.gang.getTaskStats(t));
        const memberRows = [];

        // Détermine combien de membres doivent nettoyer le Wanted (1 sur 4 max si pénalité > 8%)
        const wantedPenalty = 1 - myGang.wantedPenalty;
        const needVigilante = myGang.wantedLevel > 10 && wantedPenalty > 0.08;
        let vigilanteAssigned = 0;
        const maxVigilantes = Math.max(1, Math.floor(members.length / 4));
        let lowestWinChance = getLowestWinChance(ns, myGang.faction);

        for (const member of members) {
            const info = ns.gang.getMemberInformation(member);

            // 2. Ascension automatique (dès que le gain moyen atteint x1.8)
            const ascResult = ns.gang.getAscensionResult(member);
            let nextAscRatio = 1.0;
            if (ascResult) {
                nextAscRatio = (ascResult.str + ascResult.def + ascResult.dex + ascResult.agi) / 4;
                if (nextAscRatio >= 1.8) {
                    ns.gang.ascendMember(member);
                    nextAscRatio = 1.0;
                }
            }

            // 3. Achat automatique d'équipement (si en banque > 5x le coût)
            for (const eq of allEquipment) {
                const eqType = ns.gang.getEquipmentType(eq);
                if (eqType !== "Rootkit" && !info.upgrades.includes(eq) && !info.augmentations.includes(eq)) {
                    const cost = ns.gang.getEquipmentCost(eq);
                    if (ns.getServerMoneyAvailable("home") > cost * 5) {
                        ns.gang.purchaseEquipment(member, eq);
                    }
                }
            }

            // 4. Assignation des tâches (Mode Formulas vs Mode Classique)
            const updatedInfo = ns.gang.getMemberInformation(member);
            const avgCombat = (updatedInfo.str + updatedInfo.def + updatedInfo.dex + updatedInfo.agi) / 4;
            let chosenTask = "Train Combat";

            if (needVigilante && vigilanteAssigned < maxVigilantes && avgCombat > 150) {
                chosenTask = "Vigilante Justice";
                vigilanteAssigned++;
            } else if (avgCombat < 80) {
                chosenTask = "Train Combat";
            } else if (members.length === 12 && avgCombat < 5000) {
                chosenTask = "Train Combat";
            } else if (members.length === 12 && myGang.territory < 0.99 && lowestWinChance < TARGET_WIN_CHANCE) {
                // Tout le gang monte le Power en sécurité (guerre en PAUSE) jusqu'à dépasser 65%
                chosenTask = "Territory Warfare";
            } else if (members.length === 12 && myGang.territory < 0.99 && member === members[1]) {
                // Une fois la guerre lancée, seul Shiro maintient le Power pendant que les 11 autres font du cash
                chosenTask = "Territory Warfare";
            } else if (hasFormulas) {
                // MODE FORMULAS : Calcul exact du meilleur rendement
                const goal = members.length < 12 ? "respect" : "money";
                chosenTask = getBestTaskWithFormulas(ns, myGang, updatedInfo, taskStats, goal);
            } else {
                // MODE CLASSIQUE (sans Formulas.exe)
                if (members.length < 12) {
                    if (avgCombat < 150) chosenTask = "Mug People";
                    else if (avgCombat < 250) chosenTask = "Strongarm Civilians";
                    else chosenTask = "Terrorism";
                } else {
                    chosenTask = "Human Trafficking";
                }
            }


            ns.gang.setMemberTask(member, chosenTask);

            // Préparation de la ligne de résumé pour le tableau
            const finalInfo = ns.gang.getMemberInformation(member);
            const gearCount = finalInfo.upgrades.length + finalInfo.augmentations.length;
            memberRows.push({
                name: member.padEnd(10),
                task: finalInfo.task.padEnd(21),
                combat: ns.format.number(avgCombat, 1).padStart(7),
                gear: `${gearCount}/${allEquipment.length}`.padStart(6),
                asc: `x${nextAscRatio.toFixed(2)}`.padStart(6)
            });
        }

        // 5. Gestion sécurisée des guerres de territoire
        lowestWinChance = getLowestWinChance(ns, myGang.faction);
        const canWar = members.length === 12 && myGang.territory < 1 && lowestWinChance > TARGET_WIN_CHANCE;
        ns.gang.setTerritoryWarfare(canWar);

        // --- AFFICHAGE DU TABLEAU DE BORD ---
        const incomePerSec = myGang.moneyGainRate * 5;
        const respectPerSec = myGang.respectGainRate * 5;
        const penaltyPct = ((1 - myGang.wantedPenalty) * 100).toFixed(1);
        const territoryPct = (myGang.territory * 100).toFixed(2);
        const modeTag = hasFormulas ? "🧠 Formulas" : "⚙️ Standard";
        const warStatus = canWar
            ? `⚔️ ACTIF (Win min: ${(lowestWinChance * 100).toFixed(0)}%)`
            : `🛡️ PAUSE (Win min: ${(lowestWinChance * 100).toFixed(0)}%)`;

        const gangValue = `🏴 GANG : ${myGang.faction}`;
        const revenuesValue = `💰 Revenus : ${ns.format.number(incomePerSec, 2)}€/s`;
        const territoryValue = `🗺️ Territoire : ${territoryPct}%`;

        ns.print(`${gangValue.padEnd(23)} | 👥 Membres : ${members.length}/12 (${modeTag})`);
        ns.print(`${revenuesValue.padEnd(23)} | ⭐ Respect : ${ns.format.number(myGang.respect, 2)} (+${ns.format.number(respectPerSec, 2)}/s)`);
        ns.print(`${territoryValue.padEnd(23)} | 🚨 Pénalité Wanted : ${penaltyPct}%`);
        ns.print(`⚔️ Guerre : ${warStatus}`);
        ns.print(`╭────────────┬───────────────────────┬─────────┬────────┬────────╮`);
        ns.print(`│ MEMBRE     │ TÂCHE EN COURS        │ COMBAT  │ ÉQUIP. │ ASC.   │`);
        ns.print(`├────────────┼───────────────────────┼─────────┼────────┼────────┤`);

        for (const r of memberRows) {
            ns.print(`│ ${r.name} │ ${r.task} │ ${r.combat} │ ${r.gear} │ ${r.asc} │`);
        }
        ns.print(`╰────────────┴───────────────────────┴─────────┴────────┴────────╯`);

        await ns.sleep(5000);
    }
}

/** Calcule mathématiquement la tâche la plus rentable avec Formulas.exe */
function getBestTaskWithFormulas(ns, gang, member, taskStats, goal) {
    let bestTask = "Mug People";
    let bestGain = -1;

    for (const task of taskStats) {
        // Ignore les tâches non-criminelles ou d'entraînement
        if (!task.isCombat || task.name === "Train Combat" || task.name === "Territory Warfare" || task.name === "Vigilante Justice") {
            continue;
        }

        const gain = goal === "respect"
            ? ns.formulas.gang.respectGain(gang, member, task)
            : ns.formulas.gang.moneyGain(gang, member, task);

        if (gain > bestGain) {
            bestGain = gain;
            bestTask = task.name;
        }
    }
    return bestTask;
}

function getLowestWinChance(ns, myFaction) {
    const others = ns.gang.getAllGangInformation();
    let lowest = 1;
    for (const [faction, data] of Object.entries(others)) {
        if (faction === myFaction || data.territory <= 0) continue;
        const chance = ns.gang.getChanceToWinClash(faction);
        if (chance < lowest) lowest = chance;
    }
    return lowest;
}
