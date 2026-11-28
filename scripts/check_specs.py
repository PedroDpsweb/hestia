#!/usr/bin/env python3
# scripts/check_specs.py — header lint + relative-link check. Exits 1 on any error.
import datetime, re, sys
from pathlib import Path

STATUSES = {"requires author review", "active"}
DECISION_STATUS = re.compile(r"accepted|superseded by \d{4}")
HEADER = re.compile(r"^_(Date|Validated|Status): (.+?)_$", re.M)
LINK = re.compile(r"\[[^\]]*\]\(([^)\s]+)\)")
DAY = re.compile(r"\d{4}-\d{2}-\d{2}")
today = datetime.date.today().isoformat()
errors = []

for spec in Path(".").glob("**/specs/**/*.md"):
    if "node_modules" in spec.parts:
        continue
    text = spec.read_text(encoding="utf-8")
    header = dict(HEADER.findall("\n".join(text.splitlines()[:8])))
    status = header.get("Status", "")
    is_decision = "decisions" in spec.parts
    if "Date" not in header or not status:
        errors.append(f"{spec}: missing _Date or _Status")
    elif not (DECISION_STATUS.fullmatch(status) if is_decision else status in STATUSES):
        errors.append(f"{spec}: unknown status '{status}'")
    if not is_decision and (status == "active") != ("Validated" in header):
        errors.append(f"{spec}: _Validated must be present exactly on active files")
    for field in ("Date", "Validated"):
        value = header.get(field)
        if value and (not DAY.fullmatch(value) or value > today):
            errors.append(f"{spec}: bad _{field} '{value}'")
    prose = re.sub(r"```.*?```", "", text, flags=re.S)
    for target in LINK.findall(prose):
        path = target.split("#")[0]
        if path and not re.match(r"[a-z]+:", path) and not (spec.parent / path).exists():
            errors.append(f"{spec}: broken link '{target}'")

print("\n".join(errors))
sys.exit(1 if errors else 0)
