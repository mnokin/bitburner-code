/** @param {NS} ns */
export async function main(ns) {
    ns.disableLog("ALL");
    ns.ui.openTail();

    const windowSize = ns.ui.windowSize();
    const WIDTH = 560;
    const HEIGHT = 370;
    ns.ui.resizeTail(WIDTH, HEIGHT);
    ns.ui.moveTail(windowSize[0] - WIDTH - 20, windowSize[1] - HEIGHT - 20);
    ns.ui.setTailTitle("Dark Web Programs");
    ns.ui.setTailFontSize(13);

    const TOR_COST = 200000;
    /** @type {ProgramName[]} */
    const programs = [
        ns.enums.ProgramName.bruteSsh,
        ns.enums.ProgramName.autoLink,
        ns.enums.ProgramName.deepScan1,
        ns.enums.ProgramName.serverProfiler,
        ns.enums.ProgramName.ftpCrack,
        ns.enums.ProgramName.relaySmtp,
        ns.enums.ProgramName.deepScan2,
        ns.enums.ProgramName.httpWorm,
        ns.enums.ProgramName.sqlInject,
        ns.enums.ProgramName.darkscape,
        ns.enums.ProgramName.formulas,
    ];

    function updateTail(status) {
        const hasTor = ns.hasTorRouter();
        const ownedPrograms = programs.filter(program => ns.fileExists(program, "home"));
        const money = ns.getServerMoneyAvailable("home");
        const progress = Math.round((ownedPrograms.length / programs.length) * 20);

        ns.clearLog();
        ns.print(`Routeur TOR : ${hasTor ? "acheté" : "manquant"}`);
        ns.print(`Programmes : ${ownedPrograms.length}/${programs.length}`);
        ns.print(`[${"#".repeat(progress)}${"-".repeat(20 - progress)}]`);
        ns.print(`Argent : ${ns.format.number(money, 2)}$`);
        ns.print("");

        for (const program of programs) {
            const owned = ns.fileExists(program, "home");
            const cost = hasTor && !owned ? ns.singularity.getDarkwebProgramCost(program) : 0;
            const price = cost > 0 ? ` — ${ns.format.number(cost, 2)}$` : "";
            ns.print(`${owned ? "[✓]" : "[ ]"} ${program}${price}`);
        }

        ns.print("");
        ns.print(`État : ${status}`);
    }

    while (true) {
        let status = "Vérification des achats";

        if (!ns.hasTorRouter()) {
            const money = ns.getServerMoneyAvailable("home");
            if (money >= TOR_COST) {
                status = ns.singularity.purchaseTor()
                    ? "Routeur TOR acheté"
                    : "Échec de l'achat du routeur TOR";
            } else {
                status = `En attente de fonds pour le routeur TOR (${ns.format.number(TOR_COST - money, 2)}$ manquants)`;
            }
        }

        if (ns.hasTorRouter()) {
            for (const program of programs) {
                if (ns.fileExists(program, "home")) continue;

                const cost = ns.singularity.getDarkwebProgramCost(program);
                const money = ns.getServerMoneyAvailable("home");
                if (cost < 0) {
                    status = `Prix indisponible pour ${program}`;
                    break;
                }
                if (money < cost) {
                    status = `En attente de fonds pour ${program} (${ns.format.number(cost - money, 2)}$ manquants)`;
                    continue;
                }

                if (ns.singularity.purchaseProgram(program)) {
                    status = `Programme acheté : ${program}`;
                } else {
                    status = `Échec de l'achat : ${program}`;
                }
            }
        }

        const allProgramsOwned = programs.every(program => ns.fileExists(program, "home"));
        if (ns.hasTorRouter() && allProgramsOwned) {
            updateTail("Terminé : tous les programmes sont achetés");
            ns.tprint("Routeur TOR et tous les programmes du Dark Web sont achetés. Script terminé.");
            return;
        }

        updateTail(status);
        await ns.sleep(5000);
    }
}
