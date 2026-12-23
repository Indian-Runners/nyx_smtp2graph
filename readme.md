# nyx_smtp2graph

A [NYX](https://github.com/Indian-Runners/nyx) component that runs a local **SMTP server** and relays the mails it
receives to **Microsoft 365 / Exchange Online through the Microsoft Graph API**, with an Entra ID app registration
(OAuth).

Many devices (BMS, PLCs, alarm systems, recorders…) can only send mail to a plain SMTP server and cannot handle the
modern authentication Microsoft 365 requires. They keep their usual SMTP settings and point to this container; it
handles OAuth and sends through Graph.

It is a fork of [RoelVB/SMTP2Graph](https://github.com/RoelVB/SMTP2Graph) v1.1.5 (GPL-3.0), packaged as a Docker
container only.

## How it works

1. The SMTP server (`src/classes/SMTPServer.ts`) accepts connections, checks the IP whitelist, the SMTP user and
   the allowed sender/recipients, and writes each mail as an `.eml` file in `mailroot/queue`.
2. The queue (`src/classes/MailQueue.ts`) picks the files up and sends them through Graph (`src/classes/Mailer.ts`).
   Failed sends are retried (`send.retryLimit`, `send.retryInterval`), then moved to `mailroot/failed`.

Modes (`mode` in `config.yml`): `full` (receive and send), `receive` (queue only) and `send` (send the queue only).

## Configuration

`config.yml` (see [config.example.yml](config.example.yml), validated by [config.schema.json](config.schema.json))
is mounted in `/etc/opt/smtp2graph/`, together with the TLS key and certificate and, if used, the client certificate
key.

What this repository adds to v1.1.5: secrets from environment variables, the `proxy` URL, `allowedRcpt`, the
tenant given as a domain, `forcedSender` (former place of `send.forceMailbox`, still accepted), the cause of a failure
in the log line and a `SENT` line per mail.

Without `tlsKeyPath` and `tlsCertPath`, STARTTLS is not offered: a client that requires it cannot connect.

Secrets are better passed as environment variables; they override `config.yml`:

| Variable | Overrides |
|---|---|
| `SMTP2GRAPH_TENANT` | `send.appReg.tenant` |
| `SMTP2GRAPH_CLIENT_ID` | `send.appReg.id` |
| `SMTP2GRAPH_CLIENT_SECRET` | `send.appReg.secret` |
| `SMTP2GRAPH_CERT_THUMBPRINT` | `send.appReg.certificate.thumbprint` |
| `SMTP2GRAPH_SMTP_USER` / `SMTP2GRAPH_SMTP_PASSWORD` | password of that user in `receive.users` (added if missing) |
| `SMTP2GRAPH_LOGS_DIR` | log folder (default `logs`) |

### Entra ID app registration

The app registration needs the **`Mail.Send`** application permission on Microsoft Graph (admin consent), and
either a client secret or a certificate. Restricting it to the sending mailboxes with an Exchange application access
policy is recommended. The `From` address must be a real mailbox of the tenant, not a distribution list.

## Run

```shell
cp .env.example .env                                     # fill in the secrets
mkdir -p dist && cp config.example.yml dist/config.yml   # edit it, add the keys next to it
docker compose up --build -d
docker compose logs -f smtp2graph
python test_send.py                                      # sends a test mail to localhost:587
```

The queue (`mailroot`) and the logs are Docker volumes, so pending mails survive a restart.

## Build

No image is published from this repository. To get one, **fork it into your organization** and let the fork build
it into its own GitHub Container Registry:

1. Fork `Indian-Runners/nyx_smtp2graph` into your organization.
2. In the fork, enable GitHub Actions (forks have them disabled by default).
3. Push a commit to `main`/`master` whose message contains `smtp2graph:vX.Y.Z`, or run the workflow
   *Build and Push SMTP2Graph Multi-Platform Container* by hand with a version.

`.github/workflows/build-smtp2graph.yml` then pushes `ghcr.io/<your-org>/nyx_smtp2graph:vX.Y.Z` and `:latest`, for
`linux/amd64` and `linux/arm64`. No secret is needed: the workflow logs in with its own `GITHUB_TOKEN`. If the
package already exists in your organization (created by hand or by another repository), give the fork the **Write**
role in the package settings (*Manage Actions access*), or the push fails with `permission_denied`.

Tests of the SMTP server, without Microsoft: `npm ci && npm run build && npm run test:receive` (see
[test/readme.md](test/readme.md)).

Local build: `npm i && npm run build` (output in `dist/server.js`), or `docker build -t nyx_smtp2graph .`.

## License

GPL-3.0, like the original project. See [LICENSE](LICENSE).
