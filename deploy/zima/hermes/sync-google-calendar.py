#!/usr/bin/env python3
"""Publish the primary Google calendar to the wall dashboard."""
from datetime import date, datetime, time, timedelta, timezone
import os
from pathlib import Path
from zoneinfo import ZoneInfo

import requests
from google.auth.transport.requests import AuthorizedSession
from google.oauth2.credentials import Credentials

OSLO = ZoneInfo("Europe/Oslo")
DAY = timedelta(days=1)
BASE = os.environ["FRAME_DASHBOARD_URL"].rstrip("/")
STATE = Path("/opt/data")
SOURCE = "Hermes Google Calendar"


def midnight(day):
    return datetime.combine(day, time.min, OSLO)


def iso(dt):
    return dt.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def google_events(first, stop):
    creds = Credentials.from_authorized_user_file(str(STATE / "google_token.json"))
    query = dict(timeMin=midnight(first).isoformat(), timeMax=midnight(stop).isoformat(),
                 singleEvents="true", orderBy="startTime", timeZone=OSLO.key,
                 maxResults=2500, fields="nextPageToken,items(status,summary,start,end,attendees(self,responseStatus))")
    url = "https://www.googleapis.com/calendar/v3/calendars/primary/events"
    with AuthorizedSession(creds) as session:
        while True:
            result = session.get(url, params=query, timeout=30)
            if not result.ok:
                raise RuntimeError(f"Google calendar returned HTTP {result.status_code}")
            page = result.json()
            for event in page.get("items", []):
                declined = any(a.get("self") and a.get("responseStatus") == "declined"
                               for a in event.get("attendees", []))
                if event.get("status") != "cancelled" and not declined:
                    yield event
            if not page.get("nextPageToken"):
                break
            query["pageToken"] = page["nextPageToken"]


def days_for(event, first, stop):
    start, end = event["start"], event["end"]
    title = (event.get("summary") or "Busy").strip()[:200] or "Busy"
    all_day = "date" in start
    if all_day:
        day = max(first, date.fromisoformat(start["date"]))
        until = min(stop, date.fromisoformat(end["date"]))
    else:
        begins = datetime.fromisoformat(start["dateTime"]).astimezone(OSLO)
        ends = datetime.fromisoformat(end["dateTime"]).astimezone(OSLO)
        day = max(first, begins.date())
        last = (ends - timedelta(microseconds=1)).date() if ends > begins else begins.date()
        until = min(stop, last + DAY)
    while day < until:
        item = dict(title=title, location=None, date=day.isoformat(), allDay=all_day)
        if not all_day:
            item.update(start=iso(max(begins, midnight(day))), end=iso(min(ends, midnight(day + DAY))))
        yield day, item
        day += DAY


def main():
    today = datetime.now(OSLO).date()
    first = today - DAY * today.weekday()
    stop = first + DAY * 14
    weeks = {first: [], first + DAY * 7: []}
    for event in google_events(first, stop):
        for day, item in days_for(event, first, stop):
            weeks[day - DAY * day.weekday()].append(item)

    with requests.Session() as dashboard:
        key = (STATE / "frame-dashboard/write-key").read_text().strip()
        dashboard.headers["Authorization"] = "Bearer " + key
        for monday, events in weeks.items():
            week = monday.isoformat()
            previous = dashboard.get(BASE + "/api/events", params={"week": week}, timeout=15)
            previous.raise_for_status()
            doc = previous.json()
            if doc.get("events") and doc.get("source") != SOURCE:
                raise RuntimeError("Week already contains events from another publisher")
            if doc.get("source") != SOURCE or doc["events"] != events:
                saved = dashboard.put(BASE + "/api/events", timeout=15,
                                      json={"weekOf": week, "source": SOURCE, "events": events})
                saved.raise_for_status()
            print(f"{week}: {len(events)} calendar entries")


if __name__ == "__main__":
    main()
