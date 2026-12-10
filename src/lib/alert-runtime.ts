// Plain JavaScript. n8n runs this string as-is, so it stays free of TypeScript.
export const alertRuntimeSource = `
function createAlertRuntime(crypto) {
  var markets = {
    BTC: { krakenPair: "XBTUSDC", krakenAsset: "XXBT", bitvavo: "BTC-EUR", okx: "BTC-USDC" },
    ETH: { krakenPair: "ETHUSDC", krakenAsset: "XETH", bitvavo: "ETH-EUR", okx: "ETH-USDC" },
    SOL: { krakenPair: "SOLUSDC", krakenAsset: "SOL", bitvavo: "SOL-EUR", okx: "SOL-USDC" },
    XRP: { krakenPair: "XRPUSDC", krakenAsset: "XXRP", bitvavo: "XRP-EUR", okx: "XRP-USDC" },
    ADA: { krakenPair: "ADAUSDC", krakenAsset: "ADA", bitvavo: "ADA-EUR", okx: "ADA-USDC" },
    DOGE: { krakenPair: "XDGUSDC", krakenAsset: "XXDG", bitvavo: "DOGE-EUR", okx: "DOGE-USDC" },
    LINK: { krakenPair: "LINKUSDC", krakenAsset: "LINK", bitvavo: "LINK-EUR", okx: "LINK-USDC" },
    AVAX: { krakenPair: "AVAXUSDC", krakenAsset: "AVAX", bitvavo: "AVAX-EUR", okx: "AVAX-USDC" },
    DOT: { krakenPair: "DOTUSDC", krakenAsset: "DOT", bitvavo: "DOT-EUR", okx: "DOT-USDC" },
    LTC: { krakenPair: "LTCUSDC", krakenAsset: "XLTC", bitvavo: "LTC-EUR", okx: "LTC-USDC" }
  };

  function decimal(value, places) {
    if (!isFinite(value)) return "0";
    var text = value.toFixed(places);
    if (text.indexOf(".") === -1) return text;
    return text.replace(/0+$/, "").replace(/\\.$/, "");
  }

  function clampPercent(value, fallback) {
    var parsed = typeof value === "number" ? value : Number(value);
    if (!isFinite(parsed) || Math.floor(parsed) !== parsed || parsed < 1 || parsed > 100) return fallback;
    return parsed;
  }

  function symbolFromTicker(raw) {
    var text = String(raw || "").trim().toUpperCase();
    if (!text) return null;
    if (text.indexOf(":") !== -1) text = text.split(":").pop() || text;
    text = text.replace(/[-/]/g, "");
    if (text === "XBT") return "BTC";
    if (text.indexOf("XBT") === 0) text = "BTC" + text.slice(3);
    var quotes = ["USDT", "USDC", "USD", "EUR"];
    for (var i = 0; i < quotes.length; i += 1) {
      var quote = quotes[i];
      if (text.length > quote.length && text.slice(-quote.length) === quote) {
        var base = text.slice(0, -quote.length);
        return base === "XBT" ? "BTC" : base;
      }
    }
    if (/^[A-Z0-9]{2,10}$/.test(text)) return text;
    return null;
  }

  function tokenOk(given, expected) {
    var left = Buffer.from(String(given));
    var right = Buffer.from(String(expected || ""));
    if (!expected || left.length !== right.length) {
      if (right.length) crypto.timingSafeEqual(right, right);
      return false;
    }
    return crypto.timingSafeEqual(left, right);
  }

  function asRecord(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    return value;
  }

  function payloadOf(raw) {
    var root = asRecord(raw) || {};
    var body = root.body;
    if (typeof body === "string") {
      try {
        var parsed = JSON.parse(body);
        if (asRecord(parsed)) return asRecord(parsed);
      } catch (error) { /* the message was not JSON */ }
    }
    var record = asRecord(body);
    if (record && (record.token || record.symbol || record.ticker || record.side || record.action)) return record;
    if (root.token || root.symbol || root.ticker || root.side || root.action) return root;
    return record || root;
  }

  function marketFor(symbol, exchangeId) {
    var known = markets[symbol];
    if (exchangeId === "bitvavo") return { pair: known ? known.bitvavo : symbol + "-EUR", asset: symbol, quote: "EUR" };
    if (exchangeId === "okx") return { pair: known ? known.okx : symbol + "-USDC", asset: symbol, quote: "USDC" };
    return { pair: known ? known.krakenPair : symbol + "USDC", asset: known ? known.krakenAsset : symbol, quote: "USDC" };
  }

  function plan(input) {
    var openPct = clampPercent(input.openPct, 20);
    var closePct = clampPercent(input.closePct, 100);
    var usedClose = input.closeOverride == null ? closePct : clampPercent(input.closeOverride, closePct);
    if (input.side === "close") {
      var amount = input.positionAmount * usedClose / 100;
      var quoteAmount = amount * input.price;
      if (!(input.positionAmount > 0)) return { action: "skip", amount: 0, quoteAmount: 0, percent: usedClose, reason: "No coin on this exchange to close." };
      if (!(amount > 0) || !(quoteAmount >= 5)) return { action: "skip", amount: 0, quoteAmount: 0, percent: usedClose, reason: "The close is under 5." };
      return { action: "sell", amount: amount, quoteAmount: quoteAmount, percent: usedClose, reason: "Close " + usedClose + "% of the coin." };
    }
    var spend = input.totalQuote * openPct / 100;
    var cap = input.freeQuote * 0.99;
    if (spend > cap) spend = cap;
    if (!(input.price > 0)) return { action: "skip", amount: 0, quoteAmount: 0, percent: openPct, reason: "No price for this coin." };
    if (!(spend >= 5)) return { action: "skip", amount: 0, quoteAmount: spend, percent: openPct, reason: "Not enough free cash for 5." };
    return { action: "buy", amount: spend / input.price, quoteAmount: spend, percent: openPct, reason: "Open " + openPct + "% of total wealth." };
  }

  function form(fields) {
    return Object.keys(fields).map(function (key) {
      return encodeURIComponent(key) + "=" + encodeURIComponent(String(fields[key]));
    }).join("&");
  }

  function bitvavoSign(secret, timestamp, method, path, body) {
    return crypto.createHmac("sha256", secret).update(String(timestamp) + method + path + (body || "")).digest("hex");
  }

  function okxSign(secret, timestamp, method, path, body) {
    return crypto.createHmac("sha256", secret).update(timestamp + method + path + (body || "")).digest("base64");
  }

  function krakenSign(secret, nonce, path, postData) {
    var hash = crypto.createHash("sha256").update(String(nonce) + postData).digest();
    return crypto.createHmac("sha512", Buffer.from(secret, "base64")).update(Buffer.concat([Buffer.from(path), hash])).digest("base64");
  }

  function safeReason(status, body) {
    var message = "";
    var record = asRecord(body);
    if (record) {
      if (typeof record.error === "string") message = record.error;
      else if (Array.isArray(record.error) && record.error.length) message = String(record.error[0]);
      else if (typeof record.msg === "string") message = record.msg;
      else if (typeof record.sMsg === "string") message = record.sMsg;
    }
    if (!message || message.length > 180 || /key|secret|sign|passphrase|token|api-?key/i.test(message)) {
      return status ? "The exchange refused the order (" + status + ")." : "The exchange refused the order.";
    }
    return message;
  }

  async function fetchJson(fetchImpl, url, init) {
    try {
      var response = await fetchImpl(url, Object.assign({ signal: AbortSignal.timeout(8000) }, init || {}));
      var body = null;
      try { body = await response.json(); } catch (error) { body = null; }
      return { ok: !!response.ok, status: response.status || 0, body: body };
    } catch (error) {
      return { ok: false, status: 0, body: null };
    }
  }

  function krakenLast(body, pair) {
    var result = body && body.result;
    if (!result || typeof result !== "object") return null;
    var keys = Object.keys(result);
    for (var i = 0; i < keys.length; i += 1) {
      var key = keys[i];
      var asset = pair.indexOf("XBT") === 0 ? "XBT" : pair.replace("USDC", "");
      var match = key === pair || key.indexOf(pair) !== -1 || (key.indexOf(asset) !== -1 && key.indexOf("USDC") !== -1);
      if (!match) continue;
      var last = result[key] && result[key].c && Number(result[key].c[0]);
      if (isFinite(last) && last > 0) return last;
    }
    return null;
  }

  function krakenPrices(body) {
    var prices = {};
    Object.keys(markets).forEach(function (symbol) {
      var pair = markets[symbol].krakenPair;
      var last = krakenLast(body, pair);
      if (last) prices[pair] = last;
    });
    return prices;
  }

  function bitvavoPrices(body) {
    var prices = {};
    var rows = Array.isArray(body) ? body : [];
    rows.forEach(function (row) {
      if (!row || typeof row.market !== "string") return;
      var price = Number(row.price);
      if (isFinite(price) && price > 0) prices[row.market] = price;
    });
    return prices;
  }

  function eurPerUsdc(krakenBody, prices) {
    var last = krakenLast(krakenBody, "USDCEUR") || krakenLast(krakenBody, "USDCZEUR");
    if (last) return last;
    var bitvavo = Number(prices["USDC-EUR"]);
    return isFinite(bitvavo) && bitvavo > 0 ? bitvavo : null;
  }

  function convert(amount, from, to, rate) {
    if (!isFinite(amount)) return null;
    if (from === to) return amount;
    if (!isFinite(rate) || rate <= 0) return null;
    if (from === "EUR" && to === "USDC") return amount / rate;
    if (from === "USDC" && to === "EUR") return amount * rate;
    return null;
  }

  function bitvavoBook(body, prices) {
    if (!Array.isArray(body)) return null;
    var eur = 0;
    var free = 0;
    var positions = {};
    body.forEach(function (row) {
      if (!row || typeof row.symbol !== "string") return;
      var available = Number(row.available);
      var inOrder = Number(row.inOrder);
      var amount = (isFinite(available) ? available : 0) + (isFinite(inOrder) ? inOrder : 0);
      if (row.symbol === "EUR") {
        eur += amount;
        free = isFinite(available) ? available : 0;
        return;
      }
      var price = Number(prices[row.symbol + "-EUR"]);
      if (isFinite(price)) eur += amount * price;
      if (isFinite(available) && available > 0) positions[row.symbol] = available;
    });
    return { name: "Bitvavo", quote: "EUR", equity: eur, free: free, positions: positions };
  }

  function krakenBook(body, prices, rate) {
    var balances = body && body.result;
    if (!balances || typeof balances !== "object" || Array.isArray(balances)) return null;
    var usdc = Number(balances.USDC);
    if (!isFinite(usdc)) usdc = 0;
    var free = usdc;
    var positions = {};
    Object.keys(markets).forEach(function (symbol) {
      var asset = markets[symbol].krakenAsset;
      var amount = Number(balances[asset] || balances[symbol] || 0);
      if (!(amount > 0)) return;
      positions[symbol] = amount;
      var price = Number(prices[markets[symbol].krakenPair]);
      if (isFinite(price)) usdc += amount * price;
    });
    var eur = Number(balances.ZEUR || balances.EUR || 0);
    if (eur > 0 && isFinite(rate) && rate > 0) usdc += eur / rate;
    return { name: "Kraken", quote: "USDC", equity: usdc, free: free, positions: positions };
  }

  function okxBook(body) {
    var data = body && Array.isArray(body.data) ? body.data[0] : null;
    if (!data || (body.code !== undefined && String(body.code) !== "0")) return null;
    var equity = Number(data.totalEq);
    var free = 0;
    var positions = {};
    var details = Array.isArray(data.details) ? data.details : [];
    details.forEach(function (row) {
      if (!row || typeof row.ccy !== "string") return;
      var available = Number(row.availBal || row.eq || 0);
      if (row.ccy === "USDC") free = isFinite(available) ? available : 0;
      if (row.ccy === "USDC" || row.ccy === "USDT" || row.ccy === "USD" || row.ccy === "EUR") return;
      if (isFinite(available) && available > 0) positions[row.ccy] = available;
    });
    return { name: "OKX", quote: "USDC", equity: isFinite(equity) ? equity : null, free: free, positions: positions };
  }

  function result(ok, reason, extra) {
    var base = { ok: ok, reason: reason, exchange: null, symbol: null, side: null, quoteAmount: null, amount: null, orderId: null, included: null };
    return Object.assign(base, extra || {});
  }

  async function privateCall(fetchImpl, exchangeId, keys, request) {
    if (exchangeId === "kraken") {
      var krakenSignValue = krakenSign(keys.secret, request.nonce, request.path, request.body);
      return fetchJson(fetchImpl, "https://api.kraken.com" + request.path, {
        method: "POST",
        headers: { "API-Key": keys.key, "API-Sign": krakenSignValue, "Content-Type": "application/x-www-form-urlencoded" },
        body: request.body
      });
    }
    if (exchangeId === "bitvavo") {
      var timestamp = Date.now();
      var signature = bitvavoSign(keys.secret, timestamp, request.method, request.path, request.body || "");
      return fetchJson(fetchImpl, "https://api.bitvavo.com" + request.path, {
        method: request.method,
        headers: {
          "Bitvavo-Access-Key": keys.key,
          "Bitvavo-Access-Signature": signature,
          "Bitvavo-Access-Timestamp": String(timestamp),
          "Bitvavo-Access-Window": "10000",
          "Content-Type": "application/json"
        },
        body: request.body || undefined
      });
    }
    var okxTime = new Date().toISOString();
    var okxSignature = okxSign(keys.secret, okxTime, request.method, request.path, request.body || "");
    return fetchJson(fetchImpl, "https://www.okx.com" + request.path, {
      method: request.method,
      headers: {
        "OK-ACCESS-KEY": keys.key,
        "OK-ACCESS-SIGN": okxSignature,
        "OK-ACCESS-TIMESTAMP": okxTime,
        "OK-ACCESS-PASSPHRASE": keys.passphrase,
        "Content-Type": "application/json"
      },
      body: request.body || undefined
    });
  }

  function accepted(exchangeId, response) {
    if (!response || response.status === 0 || response.status >= 500) return false;
    var body = response.body;
    if (exchangeId === "kraken") return !!(body && Array.isArray(body.error) && body.error.length === 0 && body.result && body.result.txid);
    if (exchangeId === "bitvavo") return !!(response.ok && body && (body.orderId || body.order_id));
    return !!(body && String(body.code) === "0" && Array.isArray(body.data) && body.data[0] && body.data[0].ordId);
  }

  function orderIdOf(exchangeId, body) {
    if (!body) return null;
    if (exchangeId === "kraken" && body.result && Array.isArray(body.result.txid)) return String(body.result.txid[0] || "") || null;
    if (exchangeId === "bitvavo") return body.orderId ? String(body.orderId) : null;
    if (body.data && body.data[0] && body.data[0].ordId) return String(body.data[0].ordId);
    return null;
  }

  function orderRequest(exchangeId, market, side, quoteAmount, amount, nonce, quoteStyle) {
    if (exchangeId === "kraken") {
      var fields = { nonce: nonce, pair: market.pair, type: side, ordertype: "market", volume: quoteStyle ? decimal(quoteAmount, 2) : decimal(amount, 8) };
      if (quoteStyle) fields.oflags = "viqc";
      var post = form(fields);
      return { method: "POST", path: "/0/private/AddOrder", body: post, nonce: nonce };
    }
    if (exchangeId === "bitvavo") {
      var bitvavo = { market: market.pair, side: side, orderType: "market" };
      if (quoteStyle) bitvavo.amountQuote = decimal(quoteAmount, 2);
      else bitvavo.amount = decimal(amount, 8);
      return { method: "POST", path: "/v2/order", body: JSON.stringify(bitvavo), nonce: nonce };
    }
    var okx = { instId: market.pair, tdMode: "cash", side: side, ordType: "market", sz: quoteStyle ? decimal(quoteAmount, 2) : decimal(amount, 8), tgtCcy: quoteStyle ? "quote_ccy" : "base_ccy" };
    return { method: "POST", path: "/api/v5/trade/order", body: JSON.stringify(okx), nonce: nonce };
  }

  function parseJson(value) {
    if (!value) return null;
    if (typeof value === "object") return value;
    try { return JSON.parse(String(value)); } catch (error) { return null; }
  }

  function deskConfig(config) {
    var exchangeId = String(config && config.exchangeId || "");
    var openPct = config ? config.openPct : null;
    var closePct = config ? config.closePct : null;
    var flowId = String(config && config.flowId || "");
    var flowLinks = parseJson(config && config.flows);
    if (flowLinks && !flowId && flowLinks.tradingview) exchangeId = String(flowLinks.tradingview);
    else if (flowLinks && flowId && flowLinks[flowId]) exchangeId = String(flowLinks[flowId]);
    var table = parseJson(config && config.percents);
    var row = table && exchangeId ? table[exchangeId] : null;
    if (row) {
      openPct = row.openPct;
      closePct = row.closePct;
    }
    return { token: config && config.token, flowId: flowId, exchangeId: exchangeId, openPct: openPct, closePct: closePct };
  }

  async function handle(raw, config, keys, fetchImpl, nonce) {
    config = deskConfig(config);
    var payload = payloadOf(raw);
    if (!tokenOk(payload.token, config && config.token)) return result(false, "Rejected.");
    var symbol = symbolFromTicker(payload.symbol || payload.ticker || payload.pair);
    if (!symbol) return result(false, "The alert needs a symbol.");
    var action = String(payload.side || payload.action || "").trim().toLowerCase();
    if (action === "short") return result(false, "Shorts stay on the Orbit flow.", { symbol: symbol });
    if (action !== "buy" && action !== "long" && action !== "sell" && action !== "close") return result(false, "The alert side must be buy or sell.", { symbol: symbol });
    var side = action === "buy" || action === "long" ? "open" : "close";
    var exchangeId = String(config.exchangeId || "");
    if (exchangeId !== "kraken" && exchangeId !== "bitvavo" && exchangeId !== "okx") return result(false, "This flow is not linked to an exchange.", { symbol: symbol });
    var keyBag = keys && keys[exchangeId];
    if (!keyBag || !keyBag.key || !keyBag.secret || (exchangeId === "okx" && !keyBag.passphrase)) {
      var missingName = exchangeId === "bitvavo" ? "Bitvavo" : exchangeId === "okx" ? "OKX" : "Kraken";
      return result(false, missingName + " keys are not in n8n yet.", { symbol: symbol, exchange: exchangeId });
    }
    var market = marketFor(symbol, exchangeId);
    var pairList = Object.keys(markets).map(function (name) { return markets[name].krakenPair; }).join(",");
    var fxCall = fetchJson(fetchImpl, "https://api.kraken.com/0/public/Ticker?pair=USDCEUR");
    var bitvavoCall = fetchJson(fetchImpl, "https://api.bitvavo.com/v2/ticker/price");
    var krakenCall = fetchJson(fetchImpl, "https://api.kraken.com/0/public/Ticker?pair=" + pairList);
    var okxCall = exchangeId === "okx" ? fetchJson(fetchImpl, "https://www.okx.com/api/v5/market/ticker?instId=" + encodeURIComponent(market.pair)) : Promise.resolve(null);
    var opened = await Promise.all([fxCall, bitvavoCall, krakenCall, okxCall]);
    var prices = bitvavoPrices(opened[1] && opened[1].body);
    var krakenMap = krakenPrices(opened[2] && opened[2].body);
    var rate = eurPerUsdc(opened[0] && opened[0].body, prices);
    var okxLast = null;
    if (opened[3] && opened[3].body && Array.isArray(opened[3].body.data) && opened[3].body.data[0]) okxLast = Number(opened[3].body.data[0].last);
    var accounts = [];
    var unread = [];
    if (keys.kraken) {
      var krakenNonce = String(Number(nonce) + 1);
      var krakenBody = form({ nonce: krakenNonce });
      var krakenBalance = await privateCall(fetchImpl, "kraken", keys.kraken, { method: "POST", path: "/0/private/Balance", body: krakenBody, nonce: krakenNonce });
      var kraken = krakenBook(krakenBalance.body, krakenMap, rate);
      if (kraken) accounts.push(kraken);
      else unread.push("Kraken");
    } else unread.push("Kraken");
    if (keys.bitvavo) {
      var bitvavoBalance = await privateCall(fetchImpl, "bitvavo", keys.bitvavo, { method: "GET", path: "/v2/balance", body: "", nonce: nonce });
      var bitvavo = bitvavoBook(bitvavoBalance.body, prices);
      if (bitvavo) accounts.push(bitvavo);
      else unread.push("Bitvavo");
    } else unread.push("Bitvavo");
    if (keys.okx) {
      var okxBalance = await privateCall(fetchImpl, "okx", keys.okx, { method: "GET", path: "/api/v5/account/balance", body: "", nonce: nonce });
      var okx = okxBook(okxBalance.body);
      if (okx && okx.equity !== null) accounts.push(okx);
      else unread.push("OKX");
    } else unread.push("OKX");
    var target = null;
    accounts.forEach(function (account) {
      if (account.name.toLowerCase() === exchangeId) target = account;
    });
    if (!target) return result(false, "Could not read the account.", { symbol: symbol, exchange: exchangeId });
    var price = exchangeId === "bitvavo" ? Number(prices[market.pair]) : exchangeId === "okx" ? okxLast : Number(krakenMap[market.pair]);
    if (!isFinite(price) || price <= 0) return result(false, "No price for this coin.", { symbol: symbol, exchange: exchangeId });
    var total = 0;
    var counted = [];
    var leftOut = unread.slice();
    accounts.forEach(function (account) {
      var value = convert(account.equity, account.quote, market.quote, rate);
      if (value == null) leftOut.push(account.name);
      else {
        total += value;
        counted.push(account.name);
      }
    });
    var included = counted.join(", ");
    if (leftOut.length) included += (included ? ". " : "") + leftOut.join(", ") + " not in the total.";
    var closeOverride = payload.closePct == null || payload.closePct === "" ? null : Number(payload.closePct);
    var planned = plan({
      side: side,
      openPct: config.openPct,
      closePct: config.closePct,
      closeOverride: closeOverride,
      totalQuote: total,
      freeQuote: target.free,
      price: price,
      positionAmount: Number(target.positions[symbol] || 0)
    });
    if (planned.action === "skip") return result(false, planned.reason, { symbol: symbol, exchange: exchangeId, included: included || null });
    var quoteStyle = planned.action === "buy";
    var first = await privateCall(fetchImpl, exchangeId, keyBag, orderRequest(exchangeId, market, planned.action, planned.quoteAmount, planned.amount, String(Number(nonce) + 2), quoteStyle));
    var used = first;
    if (quoteStyle && !accepted(exchangeId, first) && first.status > 0 && first.status < 500) {
      used = await privateCall(fetchImpl, exchangeId, keyBag, orderRequest(exchangeId, market, planned.action, planned.quoteAmount, planned.amount, String(Number(nonce) + 3), false));
    }
    if (!accepted(exchangeId, used)) {
      return result(false, safeReason(used.status, used.body), { symbol: symbol, exchange: exchangeId, side: planned.action, quoteAmount: Number(planned.quoteAmount.toFixed(2)), amount: Number(planned.amount.toFixed(8)), included: included || null });
    }
    return result(true, planned.reason, {
      symbol: symbol,
      exchange: exchangeId,
      side: planned.action,
      quoteAmount: Number(planned.quoteAmount.toFixed(2)),
      amount: Number(planned.amount.toFixed(8)),
      orderId: orderIdOf(exchangeId, used.body),
      included: included || null
    });
  }

  return { handle: handle, symbolFromTicker: symbolFromTicker, plan: plan, marketFor: marketFor };
}
`;
