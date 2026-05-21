"""
seed.py — Datos semilla para TimeBlock
Ejecutar: python seed.py
"""
from datetime import datetime, timedelta
from database import create_tables, SessionLocal, Project, Task, Subtask, TimeBlock

def seed():
    create_tables()
    db = SessionLocal()

    # Limpiar datos existentes
    db.query(TimeBlock).delete()
    db.query(Subtask).delete()
    db.query(Task).delete()
    db.query(Project).delete()
    db.commit()

    # ─── PROYECTOS ────────────────────────────────────────────────────────────
    p1 = Project(
        title="Plataforma SaaS",
        color="#3B82F6",
        status="en_progreso",
        description="Desarrollo del sistema de productividad. Sprint 4 activo.\nhttps://github.com/user/timeblock"
    )
    p2 = Project(
        title="Diseño de Marca",
        color="#F59E0B",
        status="en_progreso",
        description="Identidad visual corporativa. Entrega en 2 semanas."
    )
    p3 = Project(
        title="API Integrations",
        color="#10B981",
        status="pausado",
        description="Conectores con servicios externos. En pausa por sprint 4."
    )
    p4 = Project(
        title="Infraestructura Cloud",
        color="#EF4444",
        status="en_progreso",
        description="Migración a AWS ECS + RDS. Urgente."
    )

    db.add_all([p1, p2, p3, p4])
    db.flush()

    # ─── TAREAS ──────────────────────────────────────────────────────────────
    tasks_data = [
        # SaaS
        Task(title="Diseñar esquema de base de datos", priority="alta", status="completada", project_id=p1.id),
        Task(title="Implementar API REST con FastAPI", priority="alta", status="completada", project_id=p1.id),
        Task(title="Módulo de autenticación JWT", priority="alta", status="pendiente", project_id=p1.id),
        Task(title="Dashboard frontend con calendario", priority="media", status="pendiente", project_id=p1.id),
        Task(title="Sistema de alertas APScheduler", priority="media", status="completada", project_id=p1.id),
        Task(title="Tests unitarios cobertura 80%", priority="baja", status="pendiente", project_id=p1.id),

        # Marca
        Task(title="Moodboard y referencias visuales", priority="alta", status="completada", project_id=p2.id),
        Task(title="Diseño logotipo primario", priority="alta", status="completada", project_id=p2.id),
        Task(title="Sistema tipográfico", priority="media", status="pendiente", project_id=p2.id),
        Task(title="Guía de color corporativa", priority="media", status="pendiente", project_id=p2.id),

        # API
        Task(title="Conector Stripe Payments", priority="alta", status="pendiente", project_id=p3.id),
        Task(title="Webhook Slack notifications", priority="baja", status="pendiente", project_id=p3.id),

        # Cloud
        Task(title="Dockerizar aplicación FastAPI", priority="alta", status="completada", project_id=p4.id),
        Task(title="Configurar ECS Task Definitions", priority="alta", status="pendiente", project_id=p4.id),
        Task(title="CI/CD Pipeline GitHub Actions", priority="alta", status="pendiente", project_id=p4.id),
        Task(title="Migrar SQLite a RDS PostgreSQL", priority="media", status="pendiente", project_id=p4.id),
    ]

    db.add_all(tasks_data)
    db.flush()

    # Subtareas para tareas de SaaS
    subtasks = [
        Subtask(title="Definir entidades principales", completed=True, task_id=tasks_data[0].id),
        Subtask(title="Crear relaciones y constraints", completed=True, task_id=tasks_data[0].id),
        Subtask(title="Endpoints CRUD proyectos", completed=True, task_id=tasks_data[1].id),
        Subtask(title="Endpoints CRUD tareas", completed=True, task_id=tasks_data[1].id),
        Subtask(title="Endpoints bloques horario", completed=True, task_id=tasks_data[1].id),
        Subtask(title="Modelo Usuario SQLAlchemy", completed=False, task_id=tasks_data[2].id),
        Subtask(title="Endpoint /auth/login", completed=False, task_id=tasks_data[2].id),
        Subtask(title="Middleware de protección de rutas", completed=False, task_id=tasks_data[2].id),
    ]
    db.add_all(subtasks)

    # ─── BLOQUES DE TIEMPO (semana actual) ────────────────────────────────────
    now = datetime.now()
    monday = now - timedelta(days=now.weekday())

    def day(offset, h, m=0):
        d = monday + timedelta(days=offset)
        return d.replace(hour=h, minute=m, second=0, microsecond=0)

    blocks = [
        # Lunes
        TimeBlock(title="Deep Work: Backend API", start_time=day(0,9), end_time=day(0,12), project_id=p1.id),
        TimeBlock(title="Review Moodboard", start_time=day(0,14), end_time=day(0,15,30), project_id=p2.id),
        TimeBlock(title="Dockerización", start_time=day(0,16), end_time=day(0,18), project_id=p4.id),

        # Martes
        TimeBlock(title="Sprint Planning SaaS", start_time=day(1,9), end_time=day(1,10), project_id=p1.id),
        TimeBlock(title="Sistema tipográfico", start_time=day(1,10,30), end_time=day(1,13), project_id=p2.id),
        TimeBlock(title="ECS Task Definitions", start_time=day(1,14), end_time=day(1,17), project_id=p4.id),

        # Miércoles
        TimeBlock(title="Auth Module JWT", start_time=day(2,8), end_time=day(2,11), project_id=p1.id),
        TimeBlock(title="Guía de Color", start_time=day(2,11,30), end_time=day(2,13), project_id=p2.id),
        TimeBlock(title="CI/CD Pipeline Setup", start_time=day(2,14,30), end_time=day(2,17,30), project_id=p4.id),

        # Jueves
        TimeBlock(title="Dashboard Frontend", start_time=day(3,9), end_time=day(3,12), project_id=p1.id),
        TimeBlock(title="Conector Stripe", start_time=day(3,13), end_time=day(3,15), project_id=p3.id),
        TimeBlock(title="Migración RDS", start_time=day(3,15,30), end_time=day(3,18), project_id=p4.id),

        # Viernes
        TimeBlock(title="Tests & QA SaaS", start_time=day(4,9), end_time=day(4,11), project_id=p1.id),
        TimeBlock(title="Webhook Slack", start_time=day(4,11,30), end_time=day(4,13), project_id=p3.id),
        TimeBlock(title="Revisión Sprint", start_time=day(4,14), end_time=day(4,16), project_id=p1.id),

        # Fines de semana
        TimeBlock(title="Revisión de marca", start_time=day(5,10), end_time=day(5,12), project_id=p2.id),
        TimeBlock(title="Deploy staging", start_time=day(6,11), end_time=day(6,13), project_id=p4.id),
    ]
    db.add_all(blocks)
    db.commit()

    print("✅ Seed completado:")
    print(f"   • {len([p1,p2,p3,p4])} proyectos")
    print(f"   • {len(tasks_data)} tareas")
    print(f"   • {len(subtasks)} subtareas")
    print(f"   • {len(blocks)} bloques de tiempo (semana {monday.strftime('%d/%m/%Y')})")
    db.close()


if __name__ == "__main__":
    seed()
