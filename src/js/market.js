/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog("ALL");

  // Vérification des accès API (syntaxe v2.6+)
  if (!ns.stock.hasTixApiAccess() || !ns.stock.has4SDataTixApi()) {
    ns.tprint("❌ ERREUR : Achète d'abord 'TIX API Access' et '4S Market Data TIX API' au WSE (Aevum) !");
    return;
  }

  const BUY_THRESH = 0.60;    // Achète si >= 60% de chance de monter
  const SELL_THRESH = 0.52;   // Vend si <= 52% de chance de monter
  const KEEP_CASH = 1e9;      // Garde toujours $1 milliard en liquide par sécurité
  const MIN_TX = 10e6;        // Évite les micro-achats < $10m (frais de $100k par transaction)

  ns.ui.openTail();
  ns.ui.resizeTail(620, 320);

  while (true) {
    const symbols = ns.stock.getSymbols();
    let totalPortfolioValue = 0;
    let totalProfit = 0;

    // 1. VENTE : On vend d'abord les actions dont la tendance s'essouffle
    for (const sym of symbols) {
      const [shares, avgPrice] = ns.stock.getPosition(sym);
      if (shares > 0) {
        const forecast = ns.stock.getForecast(sym);
        const bidPrice = ns.stock.getBidPrice(sym);

        if (forecast <= SELL_THRESH) {
          const salePrice = ns.stock.sellStock(sym, shares);
          if (salePrice > 0) {
            const gain = (salePrice - avgPrice) * shares - 100000;
            ns.print(`🔴 VENTE ${sym} : ${ns.format.number(shares, 1)} actions | Gain: $${ns.format.number(gain, 2)}`);
          }
        } else {
          totalPortfolioValue += shares * bidPrice;
          totalProfit += (bidPrice - avgPrice) * shares;
        }
      }
    }

    // 2. ACHAT : On trie les meilleures opportunités (Forecast + Volatilité)
    const opportunities = symbols
      .map(sym => ({
        sym,
        forecast: ns.stock.getForecast(sym),
        volatility: ns.stock.getVolatility(sym),
        score: (ns.stock.getForecast(sym) - 0.5) * ns.stock.getVolatility(sym)
      }))
      .filter(s => s.forecast >= BUY_THRESH)
      .sort((a, b) => b.score - a.score);

    for (const opp of opportunities) {
      const sym = opp.sym;
      const availableCash = ns.getServerMoneyAvailable("home") - KEEP_CASH;
      if (availableCash < MIN_TX) break;

      const [ownedShares] = ns.stock.getPosition(sym);
      const maxShares = ns.stock.getMaxShares(sym);
      const canBuyShares = maxShares - ownedShares;

      if (canBuyShares > 0) {
        const askPrice = ns.stock.getAskPrice(sym);
        const affordableShares = Math.floor((availableCash - 100000) / askPrice);
        const sharesToBuy = Math.min(canBuyShares, affordableShares);

        if (sharesToBuy > 0 && (sharesToBuy * askPrice) >= MIN_TX) {
          const boughtPrice = ns.stock.buyStock(sym, sharesToBuy);
          if (boughtPrice > 0) {
            totalPortfolioValue += sharesToBuy * askPrice;
            ns.print(`🟢 ACHAT ${sym} (${(opp.forecast * 100).toFixed(0)}%) : $${ns.format.number(sharesToBuy * boughtPrice, 2)}`);
          }
        }
      }
    }

    // --- TABLEAU DE BORD BOURSE ---
    ns.clearLog();
    const cash = ns.getServerMoneyAvailable("home");
    ns.print(`📈 BOT BOURSIER WSE | Liquide: $${ns.format.number(cash, 2)}`);
    ns.print(`💼 Portefeuille: $${ns.format.number(totalPortfolioValue, 2)} | Plus-value latente: $${ns.format.number(totalProfit, 2)}`);
    ns.print("------------------------------------------------------------------");
    ns.print("SYMBOLE | TENDANCE | VALEUR POSITION | PLUS-VALUE");
    ns.print("------------------------------------------------------------------");

    for (const sym of symbols) {
      const [shares, avgPrice] = ns.stock.getPosition(sym);
      if (shares > 0) {
        const bid = ns.stock.getBidPrice(sym);
        const val = shares * bid;
        const pnl = (bid - avgPrice) * shares;
        const fc = `${(ns.stock.getForecast(sym) * 100).toFixed(1)}%`;

        ns.print(
          `${sym.padEnd(7, " ")} | ${fc.padEnd(8, " ")} | $${ns.format.number(val, 2).padEnd(14, " ")} | $${ns.format.number(pnl, 2)}`
        );
      }
    }

    await ns.sleep(4000);
  }
}
