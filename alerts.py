import smtplib
import logging
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from database import SessionLocal, TimeBlock, Project, Task

logger = logging.getLogger(__name__)

# ─── SMTP CONFIG ─────────────────────────────────────────────────────────────
# Configure these with your real credentials
SMTP_HOST = "smtp.gmail.com"
SMTP_PORT = 587
SMTP_USER = "tu_correo@gmail.com"
SMTP_PASSWORD = "tu_app_password"
ALERT_RECIPIENT = "tu_correo@gmail.com"
ALERTS_ENABLED = False  # Set True and configure credentials to enable


def build_alert_email(block: TimeBlock, pending_tasks: list) -> str:
    project = block.project
    tasks_html = ""
    for task in pending_tasks:
        priority_colors = {"alta": "#EF4444", "media": "#F59E0B", "baja": "#10B981"}
        color = priority_colors.get(task.priority, "#6B7280")
        tasks_html += f"""
        <tr>
          <td style="padding:8px 12px; border-bottom:1px solid #1f2937; color:#e5e7eb; font-size:13px;">
            {task.title}
          </td>
          <td style="padding:8px 12px; border-bottom:1px solid #1f2937;">
            <span style="color:{color}; font-size:11px; font-weight:600; text-transform:uppercase;">
              {task.priority}
            </span>
          </td>
        </tr>"""

    return f"""
<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body style="margin:0; padding:0; background:#000000; font-family:'SF Pro Display', -apple-system, sans-serif;">
  <div style="max-width:560px; margin:40px auto; background:#0a0a0a; border:1px solid #1f2937; border-radius:12px; overflow:hidden;">

    <div style="background:linear-gradient(135deg, {project.color}22, #0a0a0a); padding:28px 32px; border-bottom:1px solid #1f2937;">
      <div style="display:flex; align-items:center; gap:12px; margin-bottom:6px;">
        <div style="width:10px; height:10px; border-radius:50%; background:{project.color};"></div>
        <span style="color:{project.color}; font-size:11px; font-weight:600; text-transform:uppercase; letter-spacing:0.1em;">
          ALERTA DE BLOQUE
        </span>
      </div>
      <h1 style="margin:0; color:#f9fafb; font-size:22px; font-weight:700;">{block.title}</h1>
      <p style="margin:8px 0 0; color:#6b7280; font-size:13px;">Inicia en menos de 15 minutos</p>
    </div>

    <div style="padding:24px 32px; border-bottom:1px solid #1f2937;">
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">
        <div style="background:#111827; border-radius:8px; padding:14px;">
          <div style="color:#6b7280; font-size:10px; text-transform:uppercase; letter-spacing:0.1em; margin-bottom:4px;">PROYECTO</div>
          <div style="color:#f9fafb; font-size:14px; font-weight:600;">{project.title}</div>
        </div>
        <div style="background:#111827; border-radius:8px; padding:14px;">
          <div style="color:#6b7280; font-size:10px; text-transform:uppercase; letter-spacing:0.1em; margin-bottom:4px;">HORARIO</div>
          <div style="color:#f9fafb; font-size:14px; font-weight:600;">
            {block.start_time.strftime('%H:%M')} – {block.end_time.strftime('%H:%M')}
          </div>
        </div>
      </div>
    </div>

    {'<div style="padding:24px 32px;"><div style="color:#6b7280; font-size:10px; text-transform:uppercase; letter-spacing:0.1em; margin-bottom:12px;">TAREAS PENDIENTES</div><table width="100%" cellpadding="0" cellspacing="0" style="background:#111827; border-radius:8px; overflow:hidden;">' + tasks_html + '</table></div>' if tasks_html else ''}

    <div style="padding:20px 32px; background:#050505; border-top:1px solid #1f2937;">
      <p style="margin:0; color:#374151; font-size:11px; text-align:center;">
        TimeBlock · Sistema de Productividad Personal
      </p>
    </div>
  </div>
</body>
</html>"""


def send_alert(block: TimeBlock, pending_tasks: list):
    if not ALERTS_ENABLED:
        logger.info(f"[ALERT SKIPPED] Block '{block.title}' starts soon (SMTP not configured)")
        return
    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = f"⏰ Próximo bloque: {block.title} ({block.start_time.strftime('%H:%M')})"
        msg["From"] = SMTP_USER
        msg["To"] = ALERT_RECIPIENT
        html_body = build_alert_email(block, pending_tasks)
        msg.attach(MIMEText(html_body, "html"))
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT) as server:
            server.starttls()
            server.login(SMTP_USER, SMTP_PASSWORD)
            server.sendmail(SMTP_USER, ALERT_RECIPIENT, msg.as_string())
        logger.info(f"[ALERT SENT] '{block.title}' @ {block.start_time}")
    except Exception as e:
        logger.error(f"[ALERT ERROR] {e}")


def check_and_send_alerts():
    db: Session = SessionLocal()
    try:
        now = datetime.utcnow()
        window_end = now + timedelta(minutes=15)
        upcoming = (
            db.query(TimeBlock)
            .filter(
                TimeBlock.start_time >= now,
                TimeBlock.start_time <= window_end,
                TimeBlock.alert_sent == False,
            )
            .all()
        )
        for block in upcoming:
            pending_tasks = (
                db.query(Task)
                .filter(Task.project_id == block.project_id, Task.status == "pendiente")
                .all()
            )
            send_alert(block, pending_tasks)
            block.alert_sent = True
            db.commit()
    except Exception as e:
        logger.error(f"[SCHEDULER ERROR] {e}")
        db.rollback()
    finally:
        db.close()
