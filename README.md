# Backrooms – online multiplayer

Files: `index.html` (the game), `server.js` (the multiplayer server, no dependencies), `package.json`.

## Play on your own computer / same Wi-Fi
1. Install Node.js (version 16 or newer) from nodejs.org.
2. In this folder run:  `node server.js`
3. Open `http://localhost:3000` (you), or `http://YOUR-PC-IP:3000` (friends on your Wi-Fi).
4. One player presses Host and shares the 4-digit code. Others press Join and type it. The host presses Start.

## Play over the internet
Put this folder on any host that runs Node, for example Render, Railway or Fly.io:
- Start command: `node server.js` (the host sets PORT for you).
- Share the https link it gives you. Players just open it, no server address needed.

Or keep it on your PC and expose it with a tunnel, such as `cloudflared tunnel --url http://localhost:3000`, then share that link.

## Notes
- The game page hides the "server address" box when it is opened from this server. If you open `index.html` as a file instead, type the server address (for example `localhost:3000`) in that box.
- Up to 10 players per room. The room closes when the host leaves.
- Optional admin tools: set the `ADMIN_PASSWORD` environment variable before starting.
- Includes the new IK3A showroom redesign.
