# Azure deployment and operations

Verified 29 November 2026. Application: https://fip-club-events-273223008.austriaeast.cloudapp.azure.com

## Actual runtime

- Azure for Students; Austria East; Ubuntu 24.04 x64; Standard_B2ats_v2 (2 vCPU / 1 GiB RAM); 64 GiB Premium_LRS managed OS disk.
- Source checkout: `/home/azureuser/fip-club-events-source`, detached at `615956891bdce80e02310be0bc309c32153ca962`. Image: `fip-club-events:6159568`.
- Private runtime directory: `/home/azureuser/fip-club-events-runtime`, mode 700, outside Git and the Docker build context.
- `data/database.sqlite` binds to app `/data/database.sqlite`. Credentials are in private `runtime.env` (600), passed with Compose `env_file` **format: raw** to preserve literal `$`, quotes and `#`. Compose >=2.30 is required; installed Compose was 2.40.3.
- Application runs as the operator's numeric UID/GID with `NODE_ENV=production`, `PORT=3000`, `DB_PATH=/data/database.sqlite`. It has a healthcheck and no published host port.
- `caddy:2-alpine` publishes TCP 80/443, proxies to `app:3000`, obtains/renews HTTPS automatically, and persists certificate state in `caddy_data` / `caddy_config` volumes.
- Both services use `restart: unless-stopped`; logs rotate at 10 MiB, three files. No load balancer, external database or network-share SQLite is used.

The pinned application image is the release tested above; a documentation-only commit does not change that running image. Exact configuration is in the VM's private `compose.json`; do not print expanded Compose configuration because it includes runtime secrets. Use `config --quiet` to validate.

## OAuth and runtime settings

`PUBLIC_BASE_URL=https://fip-club-events-273223008.austriaeast.cloudapp.azure.com`

Authorized Google redirect URI: `https://fip-club-events-273223008.austriaeast.cloudapp.azure.com/auth/google/callback`. Existing development redirects were retained. SESSION_SECRET, Google client credentials, SMTP sender/app password and optional Gemini key were transferred privately; none are in this repository/document. Keep runtime settings out of shell command arguments, screenshots and source control. Do not put private archives or SSH keys into the Docker build directory.

## Import and evidence

A read-only consistent SQLite backup and selected runtime settings were exported within the user's Codespace, downloaded privately to the Mac and copied by SSH to the VM. The VM importer accepted exactly three regular archive members, bounded sizes, checked file hashes, SQLite integrity/foreign keys, six expected migrations and every row digest/count in all 11 expected tables. It refused to overwrite an existing runtime. Existing accounts/IDs/proof/registrations/clubs/announcements were copied, not recreated or merged.

Initial import counts: 5 users / 4 events / 2 registrations / 1 university proof / 1 club / 1 membership / 1 announcement / 0 check-ins. These are preserved test/demo records, not usage statistics. Token/challenge rows retain their original expiry; copying them does not issue new credentials.

The user verified HTTPS health, real sign-in/retained proof and desktop Safari event/club/announcement/recommendation screens. A read-only pre-reboot snapshot recorded count/SHA-256 for all 11 tables. After `sudo reboot`, a separate command compared every table to that snapshot, required both services to be already running, and checked HTTPS health. All passed. The checker did **not** start services, so this specifically supports automatic startup. Session loss is expected because the app uses MemoryStore.

## Routine operation (on the Azure VM)

```bash
cd ~/fip-club-events-runtime
sudo docker compose -f compose.json ps
curl -fsS https://fip-club-events-273223008.austriaeast.cloudapp.azure.com/health
```

For an intentional service restart:

```bash
cd ~/fip-club-events-runtime
sudo docker compose -f compose.json restart
```

The production SQLite file and Caddy volumes must be retained during maintenance. A persistent mount protects against container replacement; it is not an off-VM backup or protection against deleting the VM/disk. Before future code/schema changes, take a consistent private SQLite backup outside Git and review compatibility. Do not run destructive volume/disk cleanup as routine maintenance.

## Costs and remaining checks

The chosen credit subscription is Azure for Students. Qualifying monthly VM/disk allowances and public-IP charges must be confirmed in the subscription's actual usage meters. Credit use and a budget alert are different from an automatic stop policy. No PAYG upgrade, precise total, zero-cost guarantee or paid external service is claimed.

Fresh SMTP inbox delivery and an actual MCP client call have not been retested from Azure. The stdio MCP server is not exposed as a public HTTP service; it must use the same private runtime environment/database when run on the VM. Full host package/security-update status and broad browser/accessibility QA remain separate checks. See READINESS.md.

References: [Compose raw env_file](https://docs.docker.com/reference/compose-file/services/#format), [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https), [Caddy official container](https://hub.docker.com/_/caddy).
