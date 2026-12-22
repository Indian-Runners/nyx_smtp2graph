import os
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

# Load the .env next to this script (without overriding variables already set)
_env_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
if os.path.exists(_env_file):
    with open(_env_file, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                os.environ.setdefault(key.strip(), value.strip())

SMTP_HOST = os.environ.get("SMTP_HOST", "localhost")
SMTP_PORT = int(os.environ.get("SMTP_PORT", "587"))
SMTP_USER = os.environ["SMTP2GRAPH_SMTP_USER"]
SMTP_PASS = os.environ["SMTP2GRAPH_SMTP_PASSWORD"]

FROM = os.environ.get("TEST_FROM", "noreply@example.com")
TO   = os.environ.get("TEST_TO", "recipient@example.com")

msg = MIMEMultipart()
msg["From"] = FROM
msg["To"] = TO
msg["Subject"] = "Test SMTP2Graph"
msg.attach(MIMEText("This is a test mail sent through SMTP2Graph.", "plain"))

with smtplib.SMTP(SMTP_HOST, SMTP_PORT) as smtp:
    smtp.ehlo()
    smtp.starttls()
    smtp.login(SMTP_USER, SMTP_PASS)
    smtp.sendmail(FROM, TO, msg.as_string())
    print("Mail sent successfully.")
