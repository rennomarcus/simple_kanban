import json
from datetime import datetime
from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, Text
from sqlalchemy.orm import relationship
from .db import Base

def now():
    return datetime.utcnow()

class ColumnModel(Base):
    __tablename__ = "columns"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    position = Column(Integer, nullable=False, default=0)  # ordering among columns
    created_at = Column(DateTime, default=now, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)

    cards = relationship("Card", back_populates="column", cascade="all, delete-orphan", order_by="Card.position")

class Card(Base):
    __tablename__ = "cards"
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    content = Column(Text, default="", nullable=False)
    label = Column(String(50), default="", nullable=False)
    position = Column(Integer, nullable=False, default=0)  # ordering within a column
    column_id = Column(Integer, ForeignKey("columns.id", ondelete="CASCADE"), nullable=False)
    created_at = Column(DateTime, default=now, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)

    column = relationship("ColumnModel", back_populates="cards")

class AuditLog(Base):
    __tablename__ = "audit_log"
    id = Column(Integer, primary_key=True, index=True)
    entity_type = Column(String(20), nullable=False)   # e.g., 'card', 'column'
    entity_id = Column(Integer, nullable=False)
    action = Column(String(50), nullable=False)        # e.g., 'create','update','move','reorder','delete'
    details = Column(Text, default="", nullable=False) # JSON string for arbitrary structured data
    created_at = Column(DateTime, default=now, nullable=False)

    def set_details(self, obj):
        try:
            self.details = json.dumps(obj)
        except Exception:
            self.details = str(obj)