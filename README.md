# Simple Kanban (FastAPI + SQLite + React CDN)

A tiny Kanban app with:
- Columns (create / order index)
- Cards with title, content, label, created/updated timestamps
- Default column auto-assignment ("Backlog")
- Move cards across columns and reorder within a column
- Audit log tracking creates/updates/moves/reorders/deletes
- Minimal React UI served by FastAPI

## Run locally

```bash
# in a fresh venv (recommended)
pip install fastapi "uvicorn[standard]" sqlalchemy pydantic aiofiles

# start the API + static UI
python -m backend.app
# or
uvicorn backend.app:app --reload
```

Once running, open: http://127.0.0.1:8000/app/
The API base is the same origin (e.g., http://127.0.0.1:8000).

## Useful endpoints

- `GET /columns` – list columns with cards (ordered)
- `POST /columns` – create `{ "name": "In Progress" }`
- `PATCH /columns/{id}` – rename or set `position`
- `DELETE /columns/{id}`

- `POST /cards` – create `{ "title": "Do X", "content":"...", "label":"bug", "column_id": 2 (optional) }`
- `PATCH /cards/{id}` – update any subset of fields; can also move between columns via `column_id`
- `POST /cards/{id}/move?to_column_id=2&position=0` – move & optionally place at position
- `POST /cards/reorder?column_id=2` with body `{ "ordered_card_ids": [4,1,3] }`
- `DELETE /cards/{id}`

- `GET /audit?limit=50` – recent activity

## Notes

- DB is `kanban.db` in the working directory.
- A default "Backlog" column is created automatically on first run.
- Static UI is under `/app` path.