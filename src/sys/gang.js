/** @param {NS} ns */
export async function main(ns) {

    ns.disableLog("ALL");

    const windowSize = ns.ui.windowSize();
    const  WIDTH = 600;
    const  HEIGHT = 400;
    ns.ui.resizeTail(WIDTH, HEIGHT);
    ns.ui.moveTail(windowSize[0] - WIDTH - 20, windowSize[1] - HEIGHT - 20);
    ns.ui.setTailTitle("Gang Manager");
    ns.ui.setTailFontSize(14);
    ns.ui.openTail();

    const membersnames = [
        "Shiro",
        "Haku",
        "Nezuko",
        "Renji",
        "Mei",
        "Sora",
        "Kaede",
        "Taro",
        "Akira",
        "Hinata",
        "Kaito",
        "Yuna"
    ];

    while (true) {
        ns.clearLog();

        if (!ns.gang.inGang()) {
            ns.print("⏳ En attente de la création du gang...");
            await ns.sleep(5000);
            continue;
        }

        const myGang = ns.gang.getGangInformation();

        // 1. Recrutement automatique
        while (ns.gang.canRecruitMember()) {
            const count = ns.gang.getMemberNames().length;
            const name = membersnames[count] || `Membre-${count + 1}`;
            ns.gang.recruitMember(name);
        }

        const members = ns.gang.getMemberNames();
        const allEquipment = ns.gang.getEquipmentNames();
        const memberRows = [];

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

            // 4. Assignation des tâches
            const updatedInfo = ns.gang.getMemberInformation(member);
            const avgCombat = (updatedInfo.str + updatedInfo.def + updatedInfo.dex + updatedInfo.agi) / 4;
            const wantedPenalty = 1 - myGang.wantedPenalty;

            if (myGang.wantedLevel > 10 && wantedPenalty > 0.10 && avgCombat > 150) {
                ns.gang.setMemberTask(member, "Vigilante Justice");
            } else if (avgCombat < 80) {
                ns.gang.setMemberTask(member, "Train Combat");
            } else if (members.length < 12) {
                if (avgCombat < 150) {
                    ns.gang.setMemberTask(member, "Mug People");
                } else if (avgCombat < 250) {
                    ns.gang.setMemberTask(member, "Strongarm Civilians");
                } else {
                    // Génère beaucoup plus de respect pour débloquer les 12 membres vite
                    ns.gang.setMemberTask(member, "Terrorism");
                }
            } else {
                if (avgCombat < 500) {
                    ns.gang.setMemberTask(member, "Train Combat");
                } else if (myGang.territory < 0.99 && member === members[0]) {
                    ns.gang.setMemberTask(member, "Territory Warfare");
                } else {
                    ns.gang.setMemberTask(member, "Human Trafficking");
                }
            }

            // Préparation de la ligne de résumé pour le tableau
            const finalInfo = ns.gang.getMemberInformation(member);
            const gearCount = finalInfo.upgrades.length + finalInfo.augmentations.length;
            memberRows.push({
                name: member.padEnd(10),
                task: finalInfo.task.padEnd(21),
                combat: ns.format.number(avgCombat, 1).padStart(7),
                gear: `${gearCount}/${allEquipment.length - 4}`.padStart(6),
                asc: `x${nextAscRatio.toFixed(2)}`.padStart(6)
            });
        }

        // 5. Gestion sécurisée des guerres de territoire
        const lowestWinChance = getLowestWinChance(ns, myGang.faction);
        const canWar = members.length === 12 && myGang.territory < 1 && lowestWinChance > 0.65;
        ns.gang.setTerritoryWarfare(canWar);

        // --- AFFICHAGE DU TABLEAU DE BORD ---
        const incomePerSec = myGang.moneyGainRate * 5; // 1 tick = 200ms -> x5 pour /sec
        const respectPerSec = myGang.respectGainRate * 5;
        const penaltyPct = ((1 - myGang.wantedPenalty) * 100).toFixed(1);
        const territoryPct = (myGang.territory * 100).toFixed(2);
        const warStatus = canWar ? `⚔️ ACTIF (Win min: ${(lowestWinChance * 100).toFixed(0)}%)` : `🛡️ PAUSE (Win min: ${(lowestWinChance * 100).toFixed(0)}%)`;

        let gangValue = `🏴 GANG : ${myGang.faction}`;
        let revenuesValue = `💰 Revenus : ${ns.format.number(incomePerSec)}€/s`;
        let territoryValue = `🗺️ Territoire : ${territoryPct}%`;

        ns.print(`${gangValue.padEnd(21)}  | 👥 Membres : ${members.length}/12`);
        ns.print(`${revenuesValue.padEnd(20)} | ⭐ Respect : ${ns.format.number(myGang.respect)} (+${ns.format.number(respectPerSec)}/s)`);
        ns.print(`${territoryValue.padEnd(20)} | 🚨 Pénalité Wanted : ${penaltyPct}%`);
        ns.print(`⚔️ Guerre : ${warStatus}`);
        ns.print(`╭────────────┬───────────────────────┬─────────┬────────┬────────╮`);
        ns.print(`│ MEMBRE     │ TÂCHE EN COURS        │ COMBAT  │ ÉQUIP. │ ASC.   │`);
        ns.print(`├────────────┼───────────────────────┼─────────┼────────┼────────┤`);

        for (const r of memberRows) {
            ns.print(`│ ${r.name.padEnd(10)} │ ${r.task.padEnd(21)} │ ${r.combat.padEnd(7)} │ ${r.gear.padEnd(6)} │ ${r.asc.padEnd(6)} │`);
        }
        ns.print(`╰────────────┴───────────────────────┴─────────┴────────┴────────╯`);

        await ns.sleep(5000);
    }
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
