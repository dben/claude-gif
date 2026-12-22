# claude-gif

Type `/gif kylo ren more` in a Claude chat, pick from a grid of GIPHY results, and Claude replies to your choice.

## How it works

1. The `gif` skill calls the `pick_gif` tool.
2. The picker opens in the conversation and searches GIPHY from your browser.
3. Your pick is sent to Claude as text: title, description, search words and link.

Claude reads that text and doesn't see the image. Until you allow the picker's messages, Claude asks you to approve each one or places it in your message box.

## Deploy

**You need:** a GIPHY API key (API type) from [developers.giphy.com](https://developers.giphy.com/), and a public HTTPS address for the server.

1. If you don't use `gif.dben.co`, change it in `.mcp.json` and `deploy/gif-picker.yaml`.
2. Set your ClusterTunnel name in `deploy/gif-picker.yaml`.
3. Merge to `main` to publish `ghcr.io/dben/claude-gif:main`.
4. Make the package public in its GitHub settings, or add a pull secret.
5. Create the namespace and key, then apply:

   ```sh
   kubectl create namespace gif-picker
   kubectl -n gif-picker create secret generic giphy --from-literal=api-key=YOUR_KEY
   kubectl apply -f deploy/gif-picker.yaml
   ```

6. Check the address: `curl https://gif.dben.co/healthz` prints `ok`.

## Install

**Claude web or desktop:** Plugins › Add › Add marketplace, then enter `dben/claude-gif`. Install **GIF picker** and connect its connector.

**Claude Code:** the picker doesn't render there.

## Settings

| Variable | Default | Purpose |
| :- | :- | :- |
| `GIPHY_API_KEY` | Required | GIPHY key |
| `ALLOWED_HOSTS` | `localhost,127.0.0.1` | Accepted hostnames, comma-separated |
| `GIPHY_RATING` | `pg-13` | `g`, `pg`, `pg-13` or `r` |
| `PORT` | `3000` | Listening port |

## Develop

```sh
cd server
npm install
cp .env.example .env   # add your key
npm run dev
npm test               # needs Google Chrome
```

## Limits

- **Key visibility:** GIPHY wants searches to come from the client, so the key is in the picker's page. The server has no sign-in, so anyone who finds it can read the key. Use a key made only for this project.
- **Rate:** a GIPHY beta key allows 100 calls an hour.
- **Other devices:** your choice is remembered per browser. Elsewhere, the picker shows the grid again.
- **Attribution:** the picker shows "Powered By GIPHY" as text. GIPHY may require its official logo before it approves a production key.
