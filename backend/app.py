from typing import List, Optional
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pathlib import Path

from sqlalchemy import func, asc
from sqlalchemy.orm import joinedload

from .db import Base, engine, session_scope
from .models import ColumnModel, Card, AuditLog
from . import schemas

# Initialize DB
Base.metadata.create_all(bind=engine)

app = FastAPI(title="Simple Kanban (FastAPI + SQLite)")

# CORS for local dev (adjust as you wish)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve frontend (static) from ../frontend
FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"
app.mount(
        "/app", 
        StaticFiles(directory=str(FRONTEND_DIR), html=True), 
        name="app"
)

DEFAULT_COLUMN_NAME = "Backlog"

def ensure_default_column():
    with session_scope() as db:
        col = db.query(ColumnModel).filter(ColumnModel.name == DEFAULT_COLUMN_NAME).first()
        if not col:
            max_pos = db.query(func.max(ColumnModel.position)).scalar() or 0
            col = ColumnModel(name=DEFAULT_COLUMN_NAME, position=max_pos)
            db.add(col)
            db.flush()
            audit = AuditLog(entity_type="column", entity_id=col.id, action="create", details=f'{{"name": "{DEFAULT_COLUMN_NAME}"}}')
            db.add(audit)

ensure_default_column()

# -------- Columns --------
@app.get("/columns", response_model=List[schemas.ColumnOut])
def list_columns():
    with session_scope() as db:
        cols = db.query(ColumnModel).options(joinedload(ColumnModel.cards)).order_by(asc(ColumnModel.position)).all()
        return cols

@app.post("/columns", response_model=schemas.ColumnOut)
def create_column(payload: schemas.ColumnCreate):
    with session_scope() as db:
        max_pos = db.query(func.max(ColumnModel.position)).scalar() or 0
        position = payload.position if payload.position is not None else (max_pos + 1)
        col = ColumnModel(name=payload.name, position=position)
        db.add(col)
        db.flush()
        db.add(AuditLog(entity_type="column", entity_id=col.id, action="create", details=f'{{"name":"{payload.name}"}}'))
        db.commit()  # commit so it’s persisted

        # Re-fetch eagerly with cards to avoid DetachedInstanceError
        col = (
            db.query(ColumnModel)
              .options(joinedload(ColumnModel.cards))
              .filter(ColumnModel.id == col.id)
              .first()
        )
        return col

@app.patch("/columns/{column_id}", response_model=schemas.ColumnOut)
def update_column(column_id: int, payload: schemas.ColumnUpdate):
    with session_scope() as db:
        col = db.query(ColumnModel).filter(ColumnModel.id == column_id).first()
        if not col:
            raise HTTPException(status_code=404, detail="Column not found")
        changed = {}
        if payload.name is not None and payload.name != col.name:
            changed["name"] = {"old": col.name, "new": payload.name}
            col.name = payload.name
        if payload.position is not None and payload.position != col.position:
            changed["position"] = {"old": col.position, "new": payload.position}
            col.position = payload.position
        if changed:
            db.add(AuditLog(entity_type="column", entity_id=col.id, action="update", details=str(changed)))
        db.flush()
        db.refresh(col)
        return col

@app.delete("/columns/{column_id}")
def delete_column(column_id: int):
    with session_scope() as db:
        col = db.query(ColumnModel).filter(ColumnModel.id == column_id).first()
        if not col:
            raise HTTPException(status_code=404, detail="Column not found")
        db.delete(col)
        db.add(AuditLog(entity_type="column", entity_id=column_id, action="delete", details="{}"))
        return {"ok": True}

# -------- Cards --------
@app.post("/cards", response_model=schemas.CardOut)
def create_card(payload: schemas.CardCreate):
    with session_scope() as db:
        column_id = payload.column_id
        if column_id is None:
            # default column
            default_col = db.query(ColumnModel).filter(ColumnModel.name == DEFAULT_COLUMN_NAME).first()
            column_id = default_col.id

        col = db.query(ColumnModel).filter(ColumnModel.id == column_id).first()
        if not col:
            raise HTTPException(status_code=404, detail="Column not found")

        max_pos = db.query(func.max(Card.position)).filter(Card.column_id == column_id).scalar()
        position = (max_pos + 1) if max_pos is not None else 0

        card = Card(
            title=payload.title,
            content=payload.content or "",
            label=payload.label or "",
            column_id=column_id,
            position=position,
        )
        db.add(card)
        db.flush()
        db.add(AuditLog(entity_type="card", entity_id=card.id, action="create", details=f'{{"column_id":{column_id}}}'))
        db.refresh(card)
        return card

@app.patch("/cards/{card_id}", response_model=schemas.CardOut)
def update_card(card_id: int, payload: schemas.CardUpdate):
    with session_scope() as db:
        card = db.query(Card).filter(Card.id == card_id).first()
        if not card:
            raise HTTPException(status_code=404, detail="Card not found")

        changed = {}

        # move columns
        if payload.column_id is not None and payload.column_id != card.column_id:
            # assign new position at bottom of new column (unless position provided)
            max_pos = db.query(func.max(Card.position)).filter(Card.column_id == payload.column_id).scalar()
            new_pos = (max_pos + 1) if max_pos is not None else 0
            changed["move"] = {"from": card.column_id, "to": payload.column_id, "from_position": card.position, "to_position": new_pos}
            card.column_id = payload.column_id
            card.position = new_pos

        # change position within same column
        if payload.position is not None and payload.position != card.position and (payload.column_id is None or payload.column_id == card.column_id):
            changed["reposition"] = {"from": card.position, "to": payload.position}
            card.position = payload.position

        if payload.title is not None:
            changed["title"] = {"old": card.title, "new": payload.title}
            card.title = payload.title
        if payload.content is not None:
            changed["content"] = True
            card.content = payload.content
        if payload.label is not None:
            changed["label"] = {"old": card.label, "new": payload.label}
            card.label = payload.label

        if changed:
            db.add(AuditLog(entity_type="card", entity_id=card.id, action="update", details=str(changed)))

        db.flush()
        db.refresh(card)
        return card

@app.post("/cards/{card_id}/move", response_model=schemas.CardOut)
def move_card(card_id: int, to_column_id: int, position: Optional[int] = None):
    with session_scope() as db:
        card = db.query(Card).filter(Card.id == card_id).first()
        if not card:
            raise HTTPException(status_code=404, detail="Card not found")
        if not db.query(ColumnModel).filter(ColumnModel.id == to_column_id).first():
            raise HTTPException(status_code=404, detail="Target column not found")

        if position is None:
            max_pos = db.query(func.max(Card.position)).filter(Card.column_id == to_column_id).scalar()
            position = (max_pos + 1) if max_pos is not None else 0

        details = {"from_column": card.column_id, "to_column": to_column_id, "from_position": card.position, "to_position": position}
        card.column_id = to_column_id
        card.position = position

        db.add(AuditLog(entity_type="card", entity_id=card.id, action="move", details=str(details)))
        db.flush()
        db.refresh(card)
        return card

@app.post("/cards/reorder")
def reorder_cards(payload: schemas.ReorderPayload, column_id: int):
    # payload.ordered_card_ids is the new order top->bottom in the given column
    with session_scope() as db:
        cards = db.query(Card).filter(Card.column_id == column_id, Card.id.in_(payload.ordered_card_ids)).all()
        id_to_card = {c.id: c for c in cards}
        for pos, cid in enumerate(payload.ordered_card_ids):
            c = id_to_card.get(cid)
            if c:
                c.position = pos
        db.add(AuditLog(entity_type="card", entity_id=0, action="reorder", details=str({"column_id": column_id, "order": payload.ordered_card_ids})))
        return {"ok": True}

@app.delete("/cards/{card_id}")
def delete_card(card_id: int):
    with session_scope() as db:
        card = db.query(Card).filter(Card.id == card_id).first()
        if not card:
            raise HTTPException(status_code=404, detail="Card not found")
        db.delete(card)
        db.add(AuditLog(entity_type="card", entity_id=card_id, action="delete", details="{}"))
        return {"ok": True}

# -------- Audit --------
@app.get("/audit", response_model=list[schemas.AuditOut])
def list_audit(limit: int = 100):
    with session_scope() as db:
        q = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit).all()
        return q

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.app:app", host="127.0.0.1", port=8000, reload=True)
