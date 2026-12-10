# Orbit

A local desk for an n8n round that reads ten Kraken pairs against USDC and trades both directions. The model picks its own setups, long or short, with a stop and a target per trade. A hard gate in the workflow may override that. This app turns the workflow on or off and keeps the log.

n8n starts the round itself, every hour at two minutes past, once the workflow is published. **Run now** in the app publishes the workflow and starts a round right away through the `Run Now` webhook, guarded by `ORBIT_RUN_TOKEN`.

## Start

```bash
npm install
npm run dev
```

The app listens on http://127.0.0.1:3000. The desk asks for `DESK_PASSWORD` before it opens.

### Orbit op je iPhone

1. Open de HTTPS-versie van Orbit in Safari. Je kunt dit ook vanaf het inlogscherm doen.
2. Tik op **Deel** (in sommige Safari-indelingen staat **Deel** onder **Meer**), scrol omlaag en tik op **Zet op beginscherm**. Ontbreekt de optie? Ga naar **Wijzig taken** en voeg deze toe.
3. Schakel **Open als webapp** in als je die optie ziet en tik op **Voeg toe**.
4. Open **Orbit** vanaf je beginscherm en ontgrendel de desk als daarom wordt gevraagd.

Orbit is een webapp, geen App Store-app. Je hebt een internetverbinding nodig om saldi en orders te zien of iets aan een flow te wijzigen.

The desk is split by exchange. A flow is one n8n workflow linked to one exchange, and each flow has its own on/off switch. The link is chosen on the flow and stored with the desk. Orbit starts on Kraken, and changing the link does not change the Orbit order path. Orbit on Kraken is the first. Another broker is another exchange with its own flow. Dashboard, open positions, analysis and the trade log are separate pages. Each round is an analysis id (`A-001`). Each fill is a trade number, linked to the round that opened it and the round that closed it. The desk follows your system theme by default. Choose Light or Dark in the header or Settings to keep that theme in the current browser.

`.env.local` holds the workflow id, that password, and `DATABASE_URL` from the Neon connection on Vercel. Fill in `N8N_API_KEY`. Create the key in n8n under Settings, API. Scopes: `workflow:read`, `workflow:create`, `workflow:update`, `workflow:activate`, `execution:list`, `execution:read`, `execution:reveal`, `dataTable:list`.

## What you still connect

The flow is named **Orbit** and stays unpublished until the switch flips: [Orbit](https://vincex34.app.n8n.cloud/workflow/BqMqaNPVxkVTT3Tt).

The **Orbit** node uses the credential **OpenAi account**, model `gpt-5.6-luna`. Without a working OpenAI key the round writes `model_offline` and no new order goes out. The desk rules on open positions still run.

The Kraken key and secret live in the n8n data table `orbit_kraken`. Permissions on that key: Query Funds, Query Open Orders & Trades, Query Closed Orders & Trades, Create & Modify Orders, Cancel/Close Orders. No Withdraw. Shorts run on Kraken margin with the same key, so margin trading must be enabled on the account. The desk reads Kraken wealth from the last Orbit round (free USDC plus Orbit's own positions), not from a second copy of that key.

Bitvavo and OKX balances are read-only. Put `BITVAVO_API_KEY` and `BITVAVO_API_SECRET` in the environment for a key that can view the balance and cannot withdraw or trade. Put `OKX_API_KEY`, `OKX_API_SECRET` and `OKX_API_PASSPHRASE` in the environment for a key that can read the account and cannot withdraw or trade. The dashboard totals those accounts with Kraken in EUR and USDC. A missing key leaves that exchange out of the total and leaves the rest of the desk usable.

TradingView alerts go to n8n, not to this app. The Flows page shows the webhook URL. Put `TRADINGVIEW_WEBHOOK_TOKEN` in the environment and the same value in the alert message. The desk creates the TradingView workflow and can store its id; `TRADINGVIEW_WORKFLOW_ID` is optional if you want to pin one. Turn that flow on, and link it to the exchange that should receive the order. Settings holds the open percent of total wealth and the close percent of the coin, per exchange. A sell in the message can set `closePct` to override that close for one alert. Shorts stay on Orbit.

The order keys stay in n8n data tables, one row each, with trade permission and no withdraw. `orbit_kraken` already has `krakenApiKey` and `krakenApiSecret`. Add `orbit_bitvavo` with `bitvavoApiKey` and `bitvavoApiSecret`, and `orbit_okx` with `okxApiKey`, `okxApiSecret` and `okxApiPassphrase`. Those tables are not the read-only keys above.

Without the keys Orbit only reads the public prices and writes wait. No order goes out.

## Trading 212 (optional, read-only)

In the Trading 212 Invest or Stocks & Shares ISA account, open **Menu → Settings → API (Beta) → Generate API key**. Accept the warning and enable only **Account data** (balances) and **Portfolio**. Keep the key and the one-time API secret. See the [API key guide](https://helpcentre.trading212.com/hc/en-us/articles/14584770928157-Trading-212-API-key).

Add the server-side secret `TRADING212_CREDENTIALS` in **Vercel → Project → Settings → Environment Variables** for the intended environment. Its format is `key:secret`; an API key alone is not enough. Live is the default. For a practice account, use its own key pair and set `TRADING212_ENV` to `demo`. Alternatively, leave `TRADING212_CREDENTIALS` unset and supply both `TRADING212_API_KEY` and `TRADING212_API_SECRET`. An invalid combined value never uses the fallback. Vercel applies variables to new deployments. For local use, add the same settings to `.env.local`.

Trading 212's IP allowlist is optional. If you enable it, use the [static outbound IPs of your Vercel project](https://vercel.com/docs/networking/static-ips), not your home IP; Vercel's default egress IPs can change.

Orbit reads the total account value, available cash and open positions. Trading 212 reports wallet values in the account currency, while per-share prices use the instrument currency. Orbit uses ECB reference FX for foreign fiat and Kraken or Bitvavo's USDC/EUR market for USDC equivalents. Missing rates leave converted amounts blank; unavailable amounts and demo accounts are excluded from consolidated totals. No n8n setup, OAuth, or order permissions are needed.

## The rules

BTC, ETH, SOL, XRP, ADA, DOGE, LINK, AVAX, DOT and LTC, all against USDC. All numbers below live on the Desk Config node.

There is no daily limit on profit or loss. Every round has two phases.

**The book.** Each open position gets a review card: result in percent and in R (one R is the distance from entry to the first stop), best and worst so far, hours open, trend score at entry and now, the model's own thesis and invalidation, and a desk reading (healthy, weakening, broken). The model holds, tightens the stop, moves the target, or closes. The desk also acts by rule, even when the model is offline:

- Price touched the target: close.
- Best result reached +1R: the stop moves to the entry.
- Best result reached +1.5R: the stop trails two 4h ATRs behind the best price. Stops only ever tighten.
- 72 hours open and still under +0.5R: close.
- A stop order that is gone gets placed again.

**The hunt.** Only when a slot is free.

- At most three positions on the Orbit flow, resting orders included. The number is set per flow in the app, from 1 to 5. That same number is written into the n8n dossier the model reads, and the risk gate refuses a new trade past it. Each position is at most 45% of desk equity. A stop may cost at most 2% of desk equity, fees included, so a wide stop means a smaller position. Desk equity is free USDC plus Orbit's own positions, not the rest of the Kraken account.
- A long is a spot buy. A short is a margin sell at 2x leverage. AVAX/USDC has no margin on Kraken, so AVAX is long only.
- Entries are post-only limit orders at the model's entry price, valid for 55 minutes. That pays Kraken's maker fee instead of the taker fee. If the price does not come to the order, there is no trade.
- Every entry carries a real stop-loss order on Kraken, between 1.2 and 3.5 times the 4h ATR from the entry and never more than 6%.
- The target must pay: target distance minus fees is at least 1.3 times stop distance plus fees. Fees are read from the account's own recent trades.
- Conviction below 0.62 opens nothing.
- After a losing exit, the same side on the same coin is closed for six hours.

The dossier gives the model, per coin: a trend score across daily, 4h and 1h, EMAs, ATR, RSI on three timeframes, ADX, Bollinger position and squeeze, ranges, VWAP, volume against its average, swing highs and lows, strength against BTC, and its own last ten trades with the result after fees.

## Changing the workflow

`n8n/orbit.js` is the source of the workflow code. `node n8n/sync.mjs` writes the code, the prompt and Desk Config into the live workflow without touching the model choice or the publish switch. `--dry` only checks that everything parses.
