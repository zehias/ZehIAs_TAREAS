from sqlalchemy import (
    Column, Integer, String, Text, Boolean, DateTime, ForeignKey, Float, create_engine
)
from sqlalchemy.orm import DeclarativeBase, relationship, sessionmaker
from datetime import datetime

DATABASE_URL = "sqlite:///./timeblock.db"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


class Project(Base):
    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    color = Column(String(7), default="#3B82F6")
    status = Column(String(20), default="en_progreso")  # en_progreso, pausado, completado
    description = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)

    tasks = relationship("Task", back_populates="project", cascade="all, delete-orphan")
    blocks = relationship("TimeBlock", back_populates="project", cascade="all, delete-orphan")


class Task(Base):
    __tablename__ = "tasks"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(300), nullable=False)
    priority = Column(String(10), default="media")  # alta, media, baja
    status = Column(String(20), default="pendiente")  # pendiente, completada
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    project = relationship("Project", back_populates="tasks")
    subtasks = relationship("Subtask", back_populates="task", cascade="all, delete-orphan")


class Subtask(Base):
    __tablename__ = "subtasks"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(300), nullable=False)
    completed = Column(Boolean, default=False)
    task_id = Column(Integer, ForeignKey("tasks.id"), nullable=False)

    task = relationship("Task", back_populates="subtasks")


class TimeBlock(Base):
    __tablename__ = "time_blocks"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    start_time = Column(DateTime, nullable=False)
    end_time = Column(DateTime, nullable=False)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=False)
    alert_sent = Column(Boolean, default=False)
    notes = Column(Text, default="")

    project = relationship("Project", back_populates="blocks")


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_tables():
    Base.metadata.create_all(bind=engine)
