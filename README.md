# claude-gif

Type `/gif kylo ren more` in a Claude chat, pick from a grid of GIPHY results, and Claude replies to your choice.

## How it works

1. The `gif` skill calls the `pick_gif` tool.
2. The picker opens in the conversation and searches GIPHY from your browser.
3. The `pick_gif` call stays open until you pick, then returns the title, description, search words and link.

Claude reads that text and doesn't see the image.

If Claude doesn't show the picker within 10 seconds, or you take longer than about 3 minutes, the call ends without a choice. Your pick then goes to Claude as a message, which you may need to approve.

## Deploy

**You need:** a GIPHY API key (API type) from [developers.giphy.com](https://developers.giphy.com/), and a public HTTPS address for the server. Claude connects from Anthropic's servers, so a private address won't work.

The image is `ghcr.io/dben/claude-gif:latest`, built from `main`. It listens on port 3000 and is set up through [environment variables](#settings).

**Docker**

```sh
docker run -p 3000:3000 \
  -e GIPHY_API_KEY=YOUR_KEY \
  -e ALLOWED_HOSTS=gif.example.com \
  ghcr.io/dben/claude-gif:latest
```

**Kubernetes**

```sh
kubectl create configmap gif-picker --from-literal=ALLOWED_HOSTS=gif.example.com
kubectl create secret generic gif-picker --from-literal=GIPHY_API_KEY=YOUR_KEY
kubectl apply -f deploy/kubernetes.yaml
```

Then route your hostname to the `gif-picker` service on port 80 with your own ingress or tunnel. It must pass the original `Host` header.

**Check it:** `curl https://gif.example.com/healthz` prints `ok`.

## Install

In Claude on the web or desktop:

1. **Skill:** Plugins › Add › Add marketplace, enter `dben/claude-gif`, then install **GIF picker**.
2. **Server:** Plugins › Add › Add custom connector, then enter `https://gif.example.com/mcp`.

The plugin holds only the skill, so each person connects their own server. The picker doesn't render in Claude Code.

## Settings

| Variable | Default | Purpose |
| :- | :- | :- |
| `GIPHY_API_KEY` | Required | GIPHY key |
| `ALLOWED_HOSTS` | `localhost,127.0.0.1` | Accepted hostnames, comma-separated |
| `GIPHY_RATING` | `pg-13` | `g`, `pg`, `pg-13` or `r` |
| `WAIT_FOR_PICK` | `true` | `false` always sends the pick as a message |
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
- **One replica:** open picks are held in memory. With more replicas, some picks go to Claude as messages.
- **Other devices:** a pick sent as a message is remembered per browser. Elsewhere, the picker shows the grid again.
- **Attribution:** the picker shows "Powered By GIPHY" as text. GIPHY may require its official logo before it approves a production key.
