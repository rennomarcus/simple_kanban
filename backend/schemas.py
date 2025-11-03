from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel

# ----- Card -----
class CardBase(BaseModel):
    title: str
    content: str = ""
    label: str = ""

class CardCreate(CardBase):
    column_id: Optional[int] = None  # optional; default column used if not provided

class CardUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    label: Optional[str] = None
    column_id: Optional[int] = None
    position: Optional[int] = None

class CardOut(CardBase):
    id: int
    column_id: int
    position: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

# ----- Column -----
class ColumnBase(BaseModel):
    name: str

class ColumnCreate(ColumnBase):
    position: Optional[int] = None

class ColumnUpdate(BaseModel):
    name: Optional[str] = None
    position: Optional[int] = None

class ColumnOut(ColumnBase):
    id: int
    position: int
    created_at: datetime
    updated_at: datetime
    cards: List[CardOut] = []

    class Config:
        from_attributes = True

# ----- Reorder -----
class ReorderPayload(BaseModel):
    ordered_card_ids: list[int]

# ----- Audit -----
class AuditOut(BaseModel):
    id: int
    entity_type: str
    entity_id: int
    action: str
    details: str
    created_at: datetime

    class Config:
        from_attributes = True