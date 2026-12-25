# Private viewer sharing

The published viewer runs behind Tailscale Serve, not Vite. It is a sample review tool, not an engineering approval system. There is no shared procedure repository or hosted authoring in this release.

## Access

Grant network access to the Methorium node only, using Tailscale's device sharing or the appropriate tailnet policy. Do not grant access to unrelated nodes. Use a personal, untagged client with a Tailscale sign-in email. As owner, open **People & Access**, enter that exact email, choose Engineer or Reviewer and select Add. Copy the app link separately. Adding a member does not send an invitation or change the network policy. Remove revokes subsequent requests; it cannot erase content already loaded. Also withdraw the Tailscale share when offboarding.

Engineers see their own notes. Reviewers and the owner can see the latest 100 team notes and resolve or reopen them. Feedback records the step, time and style at dialog opening. No drawings or screenshots are uploaded. Keep confidential material out of notes. Only the owner manages roles. There is one workspace, not per-project permissions.

## Operations

Use Node 24+ with node:sqlite. Run `npm test`, `npm run build`, and `node --test sharing/server.test.mjs` from the repository root. Publish only a clean verified production `dist/` and `sharing/{server.mjs,team.js}` into the private working directory `~/.local/share/methorium` (0700). Never overwrite `team.sqlite` or commit it. Preserve a consistent SQLite backup before upgrades. The app serves only the packaged viewer, not the source checkout or source maps.

The user LaunchAgents `com.yravg.tsnode.methorium` and `com.yravg.methorium.web` run the separate userspace node and Node service after login. Web environment: `OWNER` is the verified owner email, `SITE` the exact MagicDNS hostname without scheme. Restart after updating via `launchctl kickstart -k gui/$(id -u)/com.yravg.methorium.web`. No automatic pull from Git. Verify `/api/me`, `/api/people`, viewer playback and both dialogs through HTTPS.

Security boundary: **trusted single-user host**. Tailscale Serve strips incoming identity headers and sets Tailscale-User-Login. Local processes can supply these headers directly. Keep port 33136 bound only to 127.0.0.1; do not expose via LAN, another proxy, or Funnel. Check `tailscale --socket="$HOME/.local/share/ts-nodes/methorium/ts.sock" serve status` for the private route to `http://127.0.0.1:33136`. Keep the Mac awake, logged in and connected, and renew device authentication before expiry.
