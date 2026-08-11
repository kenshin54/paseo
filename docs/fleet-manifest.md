# Managed web fleet manifest

This fork can run one web UI that persistently registers several ordinary
Paseo daemons. Set this environment variable only on the shared web server:

```bash
PASEO_WEB_UI_FLEET_MANIFEST_PATH=/home/ubuntu/.paseo/fleet-manifest.json
```

The server publishes the file at `/.well-known/paseo-fleet.json` and injects
that URL into `index.html`. When the variable is absent, Paseo keeps its normal
single-daemon bootstrap behavior unchanged.

Manifest version 1:

```json
{
  "version": 1,
  "generation": 3,
  "generatedAt": "2026-08-02T05:00:00Z",
  "hosts": [
    {
      "serverId": "srv_example",
      "label": "alice",
      "endpoint": "alice.example.com:443",
      "useTls": true
    }
  ]
}
```

Passwords must not appear in the manifest. The browser reconciles managed
entries into its normal persisted host registry, preserves a password already
entered for a matching endpoint, absorbs manually added duplicates, retains
unrelated personal hosts, and removes only entries previously marked as fleet
managed. A manifest fetch failure leaves the last known registry intact.

Every remote daemon must allow the shared web origin in its CORS configuration.
The daemon itself does not require this fork; only the shared web server does.
