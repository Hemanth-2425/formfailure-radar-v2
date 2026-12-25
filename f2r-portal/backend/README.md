# F2R Team Portal API

Node.js API for tester reports, developer updates, task tracking and attachments.

- GET /api/health
- GET /api/items
- POST /api/items (tester-report, developer-update, task)
- PATCH /api/items/:id (status and note)
- POST /api/uploads (raw file body; x-file-name header; 5 MB max)
- GET /uploads/:filename

Storage currently uses local JSON/files. On ephemeral hosting, data can be lost on restart/redeploy. Configure a persistent disk or managed database/object storage before relying on this for important project records. Public link access is intentionally frictionless for this MVP; do not upload secrets or personal data. Add invite-token/authentication and abuse protection before broader sharing.