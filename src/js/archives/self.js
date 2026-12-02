/** @param {NS} ns */
export async function main(ns) {

  const scriptFile = "/js/hack1.js";
  const ramPerThread = ns.getScriptRam(scriptFile);
  const server = "home";
  const target = ns.args.length > 0 ? ns.args[0] : "n00dles";

  ns.scriptKill(scriptFile);

  let ramAvailable = ns.getServerMaxRam(server) - 16;
  let threads = Math.floor(ramAvailable / ramPerThread);
  if (threads > 0) {
    let pid = ns.exec("/js/hack1.js", server, threads, target);
    ns.tprint("running ", threads, " on ", server, " [PID: ", pid, "]");
  } else {
    ns.tprint("not enough memory on ", server);
  }
}