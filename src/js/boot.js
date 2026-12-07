/** @param {NS} ns */
export async function main(ns) {

    ns.run("/sys/cloud.js");
    ns.run("/sys/contracts.js");
    ns.run("/sys/gang.js");

    if (ns.fileExists("Formulas.exe", "home")) {
        ns.run("/sys/formulas.js", 1, ...ns.args);
    } else {
        ns.run("/sys/hwgw.js", 1, ...ns.args);
    }

}
