import logging
from contextlib import asynccontextmanager
from datetime import datetime
from typing import List

from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from sqlalchemy.orm import Session
from apscheduler.schedulers.background import BackgroundScheduler

from database import (
    create_tables, get_db,
    Project, Task, Subtask, TimeBlock
)
from schemas import (
    ProjectCreate, ProjectOut, ProjectUpdate,
    TaskCreate, TaskOut, TaskUpdate,
    SubtaskCreate, SubtaskOut, SubtaskUpdate,
    TimeBlockCreate, TimeBlockOut, TimeBlockUpdate,
)
from alerts import check_and_send_alerts

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

scheduler = BackgroundScheduler()


@asynccontextmanager
async def lifespan(app: FastAPI):
    create_tables()
    scheduler.add_job(check_and_send_alerts, "interval", seconds=60, id="alert_checker")
    scheduler.start()
    logger.info("APScheduler started — checking alerts every 60s")
    yield
    scheduler.shutdown()
    logger.info("APScheduler stopped")


app = FastAPI(title="TimeBlock", lifespan=lifespan)
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")


# ─── HELPERS ─────────────────────────────────────────────────────────────────
def calc_progress(project: Project) -> float:
    tasks = project.tasks
    if not tasks:
        return 0.0
    done = sum(1 for t in tasks if t.status == "completada")
    return round((done / len(tasks)) * 100, 1)


def project_to_out(p: Project) -> ProjectOut:
    data = ProjectOut.model_validate(p)
    data.progress = calc_progress(p)
    return data


def block_to_out(b: TimeBlock) -> TimeBlockOut:
    data = TimeBlockOut.model_validate(b)
    if b.project:
        data.project_color = b.project.color
        data.project_title = b.project.title
    return data


# ─── FRONTEND ────────────────────────────────────────────────────────────────
@app.get("/", response_class=HTMLResponse)
async def root(request: Request):
    return templates.TemplateResponse("index.html", {"request": request})


# ─── PROJECTS ────────────────────────────────────────────────────────────────
@app.get("/api/projects", response_model=List[ProjectOut])
def list_projects(db: Session = Depends(get_db)):
    projects = db.query(Project).order_by(Project.created_at.desc()).all()
    return [project_to_out(p) for p in projects]


@app.post("/api/projects", response_model=ProjectOut, status_code=201)
def create_project(data: ProjectCreate, db: Session = Depends(get_db)):
    p = Project(**data.model_dump())
    db.add(p)
    db.commit()
    db.refresh(p)
    return project_to_out(p)


@app.get("/api/projects/{pid}", response_model=ProjectOut)
def get_project(pid: int, db: Session = Depends(get_db)):
    p = db.query(Project).filter(Project.id == pid).first()
    if not p:
        raise HTTPException(404, "Project not found")
    return project_to_out(p)


@app.put("/api/projects/{pid}", response_model=ProjectOut)
def update_project(pid: int, data: ProjectUpdate, db: Session = Depends(get_db)):
    p = db.query(Project).filter(Project.id == pid).first()
    if not p:
        raise HTTPException(404, "Project not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(p, k, v)
    db.commit()
    db.refresh(p)
    return project_to_out(p)


@app.delete("/api/projects/{pid}", status_code=204)
def delete_project(pid: int, db: Session = Depends(get_db)):
    p = db.query(Project).filter(Project.id == pid).first()
    if not p:
        raise HTTPException(404, "Project not found")
    db.delete(p)
    db.commit()


# ─── TASKS ───────────────────────────────────────────────────────────────────
@app.get("/api/tasks", response_model=List[TaskOut])
def list_tasks(project_id: int = None, db: Session = Depends(get_db)):
    q = db.query(Task)
    if project_id:
        q = q.filter(Task.project_id == project_id)
    return q.order_by(Task.created_at.desc()).all()


@app.post("/api/tasks", response_model=TaskOut, status_code=201)
def create_task(data: TaskCreate, db: Session = Depends(get_db)):
    subtasks_data = data.subtasks
    task_data = data.model_dump(exclude={"subtasks"})
    t = Task(**task_data)
    db.add(t)
    db.flush()
    for st in subtasks_data:
        db.add(Subtask(title=st.title, completed=st.completed, task_id=t.id))
    db.commit()
    db.refresh(t)
    return t


@app.put("/api/tasks/{tid}", response_model=TaskOut)
def update_task(tid: int, data: TaskUpdate, db: Session = Depends(get_db)):
    t = db.query(Task).filter(Task.id == tid).first()
    if not t:
        raise HTTPException(404, "Task not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(t, k, v)
    db.commit()
    db.refresh(t)
    return t


@app.delete("/api/tasks/{tid}", status_code=204)
def delete_task(tid: int, db: Session = Depends(get_db)):
    t = db.query(Task).filter(Task.id == tid).first()
    if not t:
        raise HTTPException(404, "Task not found")
    db.delete(t)
    db.commit()


@app.put("/api/tasks/{tid}/toggle", response_model=TaskOut)
def toggle_task(tid: int, db: Session = Depends(get_db)):
    t = db.query(Task).filter(Task.id == tid).first()
    if not t:
        raise HTTPException(404, "Task not found")
    t.status = "completada" if t.status == "pendiente" else "pendiente"
    db.commit()
    db.refresh(t)
    return t


# ─── SUBTASKS ────────────────────────────────────────────────────────────────
@app.put("/api/subtasks/{sid}/toggle", response_model=SubtaskOut)
def toggle_subtask(sid: int, db: Session = Depends(get_db)):
    s = db.query(Subtask).filter(Subtask.id == sid).first()
    if not s:
        raise HTTPException(404, "Subtask not found")
    s.completed = not s.completed
    db.commit()
    db.refresh(s)
    return s


@app.post("/api/tasks/{tid}/subtasks", response_model=SubtaskOut, status_code=201)
def add_subtask(tid: int, data: SubtaskCreate, db: Session = Depends(get_db)):
    t = db.query(Task).filter(Task.id == tid).first()
    if not t:
        raise HTTPException(404, "Task not found")
    s = Subtask(title=data.title, task_id=tid)
    db.add(s)
    db.commit()
    db.refresh(s)
    return s


# ─── TIME BLOCKS ─────────────────────────────────────────────────────────────
@app.get("/api/blocks", response_model=List[TimeBlockOut])
def list_blocks(
    start: datetime = None,
    end: datetime = None,
    db: Session = Depends(get_db)
):
    q = db.query(TimeBlock)
    if start:
        q = q.filter(TimeBlock.start_time >= start)
    if end:
        q = q.filter(TimeBlock.end_time <= end)
    blocks = q.order_by(TimeBlock.start_time).all()
    return [block_to_out(b) for b in blocks]


@app.post("/api/blocks", response_model=TimeBlockOut, status_code=201)
def create_block(data: TimeBlockCreate, db: Session = Depends(get_db)):
    b = TimeBlock(**data.model_dump())
    db.add(b)
    db.commit()
    db.refresh(b)
    return block_to_out(b)


@app.put("/api/blocks/{bid}", response_model=TimeBlockOut)
def update_block(bid: int, data: TimeBlockUpdate, db: Session = Depends(get_db)):
    b = db.query(TimeBlock).filter(TimeBlock.id == bid).first()
    if not b:
        raise HTTPException(404, "Block not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(b, k, v)
    db.commit()
    db.refresh(b)
    return block_to_out(b)


@app.delete("/api/blocks/{bid}", status_code=204)
def delete_block(bid: int, db: Session = Depends(get_db)):
    b = db.query(TimeBlock).filter(TimeBlock.id == bid).first()
    if not b:
        raise HTTPException(404, "Block not found")
    db.delete(b)
    db.commit()
