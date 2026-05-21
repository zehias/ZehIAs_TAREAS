from pydantic import BaseModel
from datetime import datetime
from typing import Optional, List


# ─── Subtask ────────────────────────────────────────────────────────────────
class SubtaskCreate(BaseModel):
    title: str
    completed: bool = False


class SubtaskOut(BaseModel):
    id: int
    title: str
    completed: bool
    task_id: int

    model_config = {"from_attributes": True}


class SubtaskUpdate(BaseModel):
    title: Optional[str] = None
    completed: Optional[bool] = None


# ─── Task ────────────────────────────────────────────────────────────────────
class TaskCreate(BaseModel):
    title: str
    priority: str = "media"
    project_id: int
    subtasks: List[SubtaskCreate] = []


class TaskOut(BaseModel):
    id: int
    title: str
    priority: str
    status: str
    project_id: int
    created_at: datetime
    subtasks: List[SubtaskOut] = []

    model_config = {"from_attributes": True}


class TaskUpdate(BaseModel):
    title: Optional[str] = None
    priority: Optional[str] = None
    status: Optional[str] = None


# ─── Project ─────────────────────────────────────────────────────────────────
class ProjectCreate(BaseModel):
    title: str
    color: str = "#3B82F6"
    status: str = "en_progreso"
    description: str = ""


class ProjectOut(BaseModel):
    id: int
    title: str
    color: str
    status: str
    description: str
    created_at: datetime
    progress: float = 0.0
    tasks: List[TaskOut] = []

    model_config = {"from_attributes": True}


class ProjectUpdate(BaseModel):
    title: Optional[str] = None
    color: Optional[str] = None
    status: Optional[str] = None
    description: Optional[str] = None


# ─── TimeBlock ────────────────────────────────────────────────────────────────
class TimeBlockCreate(BaseModel):
    title: str
    start_time: datetime
    end_time: datetime
    project_id: int
    notes: str = ""


class TimeBlockOut(BaseModel):
    id: int
    title: str
    start_time: datetime
    end_time: datetime
    project_id: int
    alert_sent: bool
    notes: str
    project_color: Optional[str] = None
    project_title: Optional[str] = None

    model_config = {"from_attributes": True}


class TimeBlockUpdate(BaseModel):
    title: Optional[str] = None
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    project_id: Optional[int] = None
    notes: Optional[str] = None
