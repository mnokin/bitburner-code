/** @param {NS} ns */
export async function main(ns) {
    const corp = ns.corporation;
    const cities = ["Aevum", "Chongqing", "Sector-12", "New Tokyo", "Ishima", "Volhaven"];

    // Noms exacts de tes divisions (à adapter si besoin)
    const waterDiv = "WTR";
    const targetDivs = ["AGR"];

    // Répartition des employés (doit totaliser 1.0)
    // Priorité à la production (Operations/Engineer), au management et à la R&D (qualité)
    const jobRatios = {
        "Operations": 0.30,
        "Engineer": 0.25,
        "Business": 0.05,
        "Management": 0.20,
        "Research & Development": 0.2,
        "Intern": 0
    };

    // Ratio des matériaux de boost pour Water Utilities
    const boostTargets = {
        "Real Estate": 0.65,
        "AI Cores": 0.35
    };

    const matSizes = {
        "Hardware": 0.06,
        "Robots": 0.5,
        "AI Cores": 0.1,
        "Real Estate": 0.005
    };

    const boostStorageRatio = 0.70;

    // 1. Configuration initiale des exportations et de la vente
    for (const city of cities) {
        if (corp.hasUnlock("Smart Supply")) {
            corp.setSmartSupply(waterDiv, city, true);
        }

        for (const target of targetDivs) {
            if (corp.getCorporation().divisions.includes(target)) {
                corp.cancelExportMaterial(waterDiv, city, target, city, "Water");
                corp.exportMaterial(waterDiv, city, target, city, "Water", "-IPROD");
            }
        }

        corp.sellMaterial(waterDiv, city, "Water", "MAX", "MP");
    }

    ns.tprint("Water Utilities : Exportations actives. Démarrage de la gestion auto (Employés + Boost)...");

    // 2. Boucle principale (exécutée à chaque cycle de 10 secondes)
    while (true) {
        for (const city of cities) {
            // --- A. GESTION DES EMPLOYÉS ---
            const office = corp.getOffice(waterDiv, city);

            // Recrute tant qu'il y a des places libres dans le bureau
            while (office.numEmployees < office.size) {
                if (!corp.hireEmployee(waterDiv, city)) break;
                office.numEmployees++;
            }

            // Répartit les employés selon les ratios définis
            const totalEmp = office.numEmployees;
            if (totalEmp > 0) {
                let assignedCount = 0;
                const assignments = {};

                // Calcul des postes arrondis à l'entier inférieur
                for (const [job, ratio] of Object.entries(jobRatios)) {
                    const count = Math.floor(totalEmp * ratio);
                    assignments[job] = count;
                    assignedCount += count;
                }

                // Attribue le reste (dû aux arrondis) au poste Operations
                assignments["Operations"] += (totalEmp - assignedCount);

                // Réinitialise à 0 avant d'appliquer la nouvelle répartition proprement
                for (const job of Object.keys(jobRatios)) {
                    await corp.setJobAssignment(waterDiv, city, job, 0);
                }
                for (const [job, count] of Object.entries(assignments)) {
                    await corp.setJobAssignment(waterDiv, city, job, count);
                }
            }

            // --- B. GESTION DES MATÉRIAUX DE BOOST ---
            const warehouse = corp.getWarehouse(waterDiv, city);
            const availableBoostSpace = warehouse.size * boostStorageRatio;

            for (const [mat, ratio] of Object.entries(boostTargets)) {
                const targetAmount = Math.floor((availableBoostSpace * ratio) / matSizes[mat]);
                const currentAmount = corp.getMaterial(waterDiv, city, mat).stored;
                const diff = targetAmount - currentAmount;

                if (diff > 0) {
                    corp.buyMaterial(waterDiv, city, mat, diff / 10);
                } else {
                    corp.buyMaterial(waterDiv, city, mat, 0);
                }
            }
        }

        await ns.sleep(10000);
    }
}
