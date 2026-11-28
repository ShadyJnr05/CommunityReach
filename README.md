# CommunityReach

A public website and staff dashboard for a small community organization. Visitors can find support, view programs and events, read updates, and send help requests, volunteer applications and contact messages. Staff manage content and submissions through the dashboard.

## Run on Windows

Install Python 3.11 or later and a Node.js version supported by the bundled Vite project. From the project folder:

```powershell
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
cd backend
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
..\venv\Scripts\python.exe -m alembic upgrade head
..\venv\Scripts\python.exe -m app.create_staff admin
..\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1
```

Open [the public site](http://127.0.0.1:8000/) or [staff sign-in](http://127.0.0.1:8000/admin). Leave the server terminal open. For future starts, run only the last Uvicorn command from the backend folder. Run the staff account command again to reset a password, or use a different username to add an account. A password reset signs that user out everywhere.

### Daily staff tasks

- Use **Organization profile** to enter the real organization name, mission, audience and contact details.
- Use **Services**, **Events**, **News**, **Volunteer opportunities** and **FAQ** to add or edit pages. Services and news support image uploads or existing image URLs. A news entry becomes public on its publish date.
- Set an event to **Cancelled** to keep it visible with its cancellation clearly marked. Use **Delete** to remove an item from the public site.
- Use **Inbox** to read help requests, volunteer applications and contact messages. Change their status as you follow up. Staff follow up by the visitor’s preferred contact method. The app stores submissions in the inbox and does not send automatic emails or WhatsApp messages.

### Development and hosting

For frontend development, start the backend from its folder, then run `npm.cmd --prefix frontend run dev` from the project root. Vite proxies API requests to port 8000.

For hosting, use the built frontend and FastAPI together on one origin. Put the app behind an HTTPS reverse proxy and run the migrations before starting the server. Keep the SQLite database and upload directory on persistent private storage with backups. To use PostgreSQL, set `DATABASE_URL` to an existing database with valid credentials and apply the same migrations. Keep local staff credentials, database files and uploaded files out of source control. Only give staff sign-in access to people authorized to handle submissions.
