/** @param {NS} ns */
export async function main(ns) {
    ns.disableLog("ALL");
    ns.ui.openTail();
    ns.ui.setTailTitle("Karma Farming");
    ns.ui.setTailFontSize(13);

    const TARGET_KARMA = -54000;
    const focus = false;

    // Liste de tous les crimes disponibles
    const crimes = [
        "Shoplift", "Rob Store", "Mug", "Larceny", "Deal Drugs",
        "Bond Forgery", "Traffick Arms", "Homicide", "Grand Theft Auto",
        "Kidnap", "Assassination", "Heist"
    ];

    while (ns.heart.break() > TARGET_KARMA) {
        let bestCrime = "Shoplift";
        let bestKarmaPerSec = 0;

        // Évalue chaque crime pour trouver le meilleur rendement Karma / seconde
        for (const crime of crimes) {
            const stats = ns.singularity.getCrimeStats(crime); // Récupère karma et durée (ms)
            const chance = ns.singularity.getCrimeChance(crime); // Récupère la probabilité (0 à 1)

            // Espérance de karma par seconde = (karma * chance de réussite) / durée en secondes
            const karmaPerSec = (stats.karma * chance) / (stats.time / 1000);

            if (karmaPerSec > bestKarmaPerSec) {
                bestKarmaPerSec = karmaPerSec;
                bestCrime = crime;
            }
        }

        const currentKarma = ns.heart.break();
        const chancePct = (ns.singularity.getCrimeChance(bestCrime) * 100).toFixed(1);
        const remainingKarma = Math.abs(TARGET_KARMA - currentKarma);
        const estMinutes = bestKarmaPerSec > 0 ? (remainingKarma / bestKarmaPerSec / 60).toFixed(1) : "∞";

        ns.clearLog();
        ns.print(`Karma : ${currentKarma.toFixed(0)} / ${TARGET_KARMA}`);
        ns.print(`Meilleur crime : ${bestCrime} (${chancePct}% de réussite)`);
        ns.print(`Vitesse : -${bestKarmaPerSec.toFixed(2)} karma/sec (~${estMinutes} min restantes)`);

        const waitTime = ns.singularity.commitCrime(bestCrime, focus);
        await ns.sleep(waitTime);
    }

    ns.tprint(`✅ -54 000 karma atteints ! Vous pouvez fonder votre gang.`);
}
