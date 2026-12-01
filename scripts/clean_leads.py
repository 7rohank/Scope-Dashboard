"""Turn the raw Meta lead-form export (Sheet 2) into privacy-safe dashboard data.

Usage:
    python scripts/clean_leads.py <raw_sheet2.csv>

Export Sheet 2 of the Google Sheet as CSV (File > Download > CSV) and pass its
path. The raw export holds names and phone numbers: keep it out of this repo
(data/raw/ is git-ignored).

Writes:
    data/leads.csv  - one row per lead, no personal data
    data/leads.js   - the same rows as `window.LEADS = [...]` for the page

Names, phone numbers, Meta lead ids and free-text call remarks are dropped.
Each lead's latest remark is reduced to an outcome category instead.
"""
import csv
import json
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IST = timezone(timedelta(hours=5, minutes=30))

QUAL = {
    "be_/_btech_–_cs_/_it": "BE/BTech – CS/IT",
    "bca_/_mca_/_bsc_it": "BCA/MCA/BSc IT",
    "be_/_btech_–_other_branch": "BE/BTech – Other branch",
    "final-year_engineering_student": "Final-year engineering",
    "other_": "Other",
}
OFFLINE = {"yes": "Yes", "need_more_details": "Needs more details"}
PLATFORM = {"ig": "Instagram", "fb": "Facebook"}

NO_ANSWER = re.compile(r"cnr|not received|not receiving|not connected|out of service|not available|availableon", re.I)
DECLINED = re.compile(r"declin|decliend", re.I)
BUSY = re.compile(r"busy", re.I)
NOT_JOINED = re.compile(r"not joined", re.I)
NOT_INTERESTED = re.compile(r"not (so )?interested|rudely|got selected", re.I)
MEETING = re.compile(r"meeting|visit|schedul", re.I)
TEST = re.compile(r"test lead", re.I)


def city(raw: str) -> str:
    c = raw.strip()
    low = c.lower()
    if low.startswith("nashik") or low == "nasik":
        return "Nashik"
    if low in ("aurangabad", "chhatrapati sambhajinagar"):
        return "Chh. Sambhajinagar"
    if low in ("shindkheda", "sindkheda"):
        return "Shindkheda"
    if "haveri" in low:
        return "Haveri"
    return c.title() if c else "Unknown"


def outcome(remark: str) -> str:
    if not remark:
        return "Not called yet"
    if TEST.search(remark):
        return "Test lead"
    if NOT_INTERESTED.search(remark):
        return "Not interested"
    if NOT_JOINED.search(remark):
        return "Missed meeting"
    if DECLINED.search(remark):
        return "Call declined"
    if BUSY.search(remark):
        return "Line busy"
    if NO_ANSWER.search(remark):
        return "No answer"
    if MEETING.search(remark):
        return "Meeting / visit planned"
    return "Spoke to lead"


def is_conversation(remark: str) -> bool:
    return bool(remark) and outcome(remark) in ("Not interested", "Meeting / visit planned", "Spoke to lead")


def main(src: str) -> None:
    with open(src, newline="", encoding="utf-8") as f:
        reader = csv.reader(f)
        header = next(reader)
        rows = [dict(zip(header, r)) for r in reader]
        # the sheet has two columns both named "Call Remark 2": read remarks by position
        f.seek(0)
        raw = list(csv.reader(f))[1:]
    rem_idx = [i for i, h in enumerate(header) if h.startswith("Call Remark")]

    out = []
    for r, cells in zip(rows, raw):
        if not r.get("created_time"):
            continue
        remarks = [cells[i].strip() for i in rem_idx if i < len(cells) and cells[i].strip()]
        t = datetime.fromisoformat(r["created_time"]).astimezone(IST)
        sub = (r.get("Sub status") or "").strip().replace("Intrested", "Interested") or "Not updated"
        out.append({
            "date": t.strftime("%Y-%m-%d"),
            "time": t.strftime("%H:%M"),
            "hour": t.hour,
            "campaign": r["campaign_name"].strip(),
            "adset": r["adset_name"].strip(),
            "ad": re.sub(r"\s+", " ", r["ad_name"].strip()),
            "form": r["form_name"].strip(),
            "platform": PLATFORM.get(r["platform"], r["platform"]),
            "qualification": QUAL.get(r["what_is_your_educational_qualification?"], r["what_is_your_educational_qualification?"]),
            "offline": OFFLINE.get(r["can_you_attend_offline_training_in_nashik?"], r["can_you_attend_offline_training_in_nashik?"]),
            "city": city(r["city"]),
            "bde": (r.get("Handled by") or "").strip().title() or "Unassigned",
            "status": (r.get("Status") or "").strip() or "Not updated",
            "sub_status": sub,
            "calls": len(remarks),
            "reached": any(is_conversation(x) for x in remarks),
            "meeting": sub in ("Meeting Scheduled", "Meeting Done"),
            "meeting_done": sub == "Meeting Done",
            "last_outcome": outcome(remarks[-1] if remarks else ""),
        })

    out.sort(key=lambda x: (x["date"], x["time"]))
    for i, row in enumerate(out, 1):
        row["no"] = i

    (ROOT / "data").mkdir(exist_ok=True)
    cols = ["no"] + [k for k in out[0] if k != "no"]
    with open(ROOT / "data" / "leads.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        w.writerows(out)
    stamp = datetime.now(IST).strftime("%Y-%m-%d %H:%M IST")
    js = "// Generated by scripts/clean_leads.py - do not edit by hand\n"
    js += f"window.LEADS_UPDATED = {json.dumps(stamp)};\n"
    lines = ",\n  ".join(json.dumps({k: r[k] for k in cols}, ensure_ascii=False) for r in out)
    js += "window.LEADS = [\n  " + lines + "\n];\n"
    (ROOT / "data" / "leads.js").write_text(js, encoding="utf-8")
    print(f"{len(out)} leads written to data/leads.csv and data/leads.js")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
