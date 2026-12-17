/** @param {NS} ns */
export async function main(ns) {
    const corp = ns.corporation;

    while (true) {
        // On parcourt toutes tes divisions (Agri, Tobacco, etc.)
        for (const divName of corp.getCorporation().divisions) {
            const division = corp.getDivision(divName);

            // On parcourt toutes les villes de chaque division
            for (const city of division.cities) {
                const office = corp.getOffice(divName, city);

                // Si l'énergie moyenne est sous 99, on achète du thé
                if (office.avgEnergy < 99) {
                    corp.buyTea(divName, city);
                }

                // Si le moral moyen est sous 99, on fait une fête à 500k€ par employé
                if (office.avgMorale < 99) {
                    corp.throwParty(divName, city, 500000);
                }
            }
        }

        // On attend 10 secondes (1 cycle de jeu) avant de revérifier
        await ns.sleep(10000);
    }
}
