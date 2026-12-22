/** @param {NS} ns */
export async function main(ns) {
    ns.disableLog("ALL");
    ns.ui.openTail();

    const windowSize = ns.ui.windowSize();
    const WIDTH = 520;
    const HEIGHT = 90;
    ns.ui.resizeTail(WIDTH, HEIGHT);
    ns.ui.moveTail(windowSize[0] - WIDTH - 20, windowSize[1] - HEIGHT - 20);
    ns.ui.setTailTitle("Training & University");
    ns.ui.setTailFontSize(13);

    let target = 1000; // Premier palier visé
    const step = 1000; // Augmentation du palier (+20)
    const focus = false; // Passez à true pour garder le focus

    function progressBar(value, goal, width = 20) {
        const pct = Math.max(0, Math.min(1, value / goal));
        const filled = Math.round(pct * width);
        return `[${"#".repeat(filled)}${"-".repeat(width - filled)}] ${(pct * 100).toFixed(0).padStart(3, " ")}%`;
    }

    function updateSummary(status) {
        const player = ns.getPlayer();
        ns.clearLog();
        ns.print(`Palier : ${target}  |  Ville : ${player.city}`);
        ns.print(`Argent : ${ns.format.number(player.money, 2)}€`);
        ns.print(`Situation : ${status}`);
    }

    /** @type {Array<{workout: GymType, skill: "strength"|"defense"|"dexterity"|"agility"}>} */
    const gymStats = [
        { workout: "str", skill: "strength" },
        { workout: "def", skill: "defense" },
        { workout: "dex", skill: "dexterity" },
        { workout: "agi", skill: "agility" }
    ];

    /** @type {Array<{course: UniversityClassType, skill: "hacking"|"charisma"}>} */
    const uniStats = [
        { course: "Algorithms", skill: "hacking" },
        { course: "Leadership", skill: "charisma" }
    ];

    while (true) {
        updateSummary("Préparation du prochain entraînement");
        for (const stat of gymStats) {
            if (ns.getPlayer().skills[stat.skill] >= target) continue;

            while (ns.getPlayer().city !== "Sector-12") {
                if (ns.singularity.travelToCity("Sector-12")) break;
                updateSummary(`En attente de $200k pour voyager à Sector-12`);
                await ns.sleep(5000);
            }

            ns.singularity.gymWorkout("Powerhouse Gym", stat.workout, focus);
            updateSummary(`Entraînement : ${stat.skill}`);

            while (ns.getPlayer().skills[stat.skill] < target) {
                updateSummary(`Entraînement : ${stat.skill}`);
                await ns.sleep(2000);
            }
        }

        // 2. Études à ZB Institute of Technology (Volhaven)
        for (const item of uniStats) {
            // Si la stat est déjà au-dessus de l'objectif, on passe directement à la suivante
            if (ns.getPlayer().skills[item.skill] >= target) continue;

            // Voyage à Volhaven si nécessaire
            while (ns.getPlayer().city !== "Volhaven") {
                if (ns.singularity.travelToCity("Volhaven")) break;
                updateSummary(`En attente de $200k pour voyager à Volhaven`);
                await ns.sleep(5000);
            }

            // On lance le cours UNE SEULE FOIS
            ns.singularity.universityCourse("ZB Institute of Technology", item.course, focus);
            updateSummary(`Étude : ${item.skill}`);

            // On attend simplement que le niveau atteigne la cible
            while (ns.getPlayer().skills[item.skill] < target) {
                updateSummary(`Étude : ${item.skill}`);
                await ns.sleep(2000);
            }
        }

        updateSummary(`Palier ${target} atteint !`);
        await ns.sleep(1000);
        target += step;
    }
}
