# F2R Developer–Tester Communication Portal

Structure1 deployment layout: separate frontend static site and backend API services, connected through HTTP API. They currently live in separate directories in the existing F2R repository to avoid creating a second repository without a repo-creation action. They can be split into independent repositories later.

## Deploy on Render
1. Deploy backend as a Node web service from this repo, branch `feature/f2r-team-portal`, root directory `f2r-portal/backend`, build command `npm install`, start command `npm start`, health path `/api/health`.
2. Deploy frontend as a static site from the same repo and branch, root directory `f2r-portal/frontend`, build command empty / no build, publish path `.`.
3. Set frontend `API` constant in `app.js` to the deployed backend URL (or append `?api=https://YOUR-BACKEND.onrender.com` to the portal URL).
4. Share the static-site URL with testers and developers.

## MVP scope
Tester reports, developer updates, task entries, file attachments up to 5 MB, shared activity board, status changes, and a copy-to-clipboard JSON bundle for ChatGPT analysis.

## Limitations before wider use
Public link access means anyone with the URL can read and submit. No authentication or role enforcement yet. API stores JSON and attachments on local disk; free hosting may use ephemeral storage. Add persistent storage, invite tokens/auth, stronger rate limits, attachment scanning and retention controls before using for confidential or critical project data. The portal does not directly transmit submissions into ChatGPT; a user copies the generated bundle into the conversation.