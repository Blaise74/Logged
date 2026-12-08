#!/usr/bin/env python3
"""Convert a Diving Log / Dive Log (Sven Knoch) SQLite backup (.sql) to Subsurface XML (.ssrf),
which Logged's importer already reads.

Usage: python3 -I scripts/divinglog-to-subsurface.py "Blaise Backup.sql" out.ssrf
"""
import re
import sqlite3
import sys
from xml.sax.saxutils import quoteattr, escape


def dms(v):
    """25°40'36.85"S -> -25.676903; plain decimals pass through."""
    if not v:
        return None
    v = v.strip()
    try:
        return float(v)
    except ValueError:
        pass
    m = re.match(r"(\d+)°\s*(\d+)'\s*([\d.]+)\"?\s*([NSEW])", v)
    if not m:
        return None
    d = int(m[1]) + int(m[2]) / 60 + float(m[3]) / 3600
    return -d if m[4] in "SW" else d


def chunks(s, n):
    s = s or ""
    return [s[i:i + n] for i in range(0, len(s) - n + 1, n)]


def mmss(sec):
    return f"{sec // 60}:{sec % 60:02d} min"


def num(v):
    return v is not None and v != "" and float(v) > 0


def main(src, dst):
    db = sqlite3.connect(f"file:{src}?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    places = {r["ID"]: r for r in db.execute("select * from Place")}
    trips = {r["ID"]: r["TripName"] for r in db.execute("select ID, TripName from Trip")}
    types = {str(r["ID"]): r["Typename"].strip() for r in db.execute("select ID, Typename from Divetype")}
    dives = db.execute("select * from Logbook order by Divedate, Entrytime").fetchall()

    out = ['<divelog program="logged-import" version="3">', "<divesites>"]
    for pid, p in places.items():
        lat, lon = dms(p["Lat"]), dms(p["Lon"])
        gps = f" gps='{lat:.6f} {lon:.6f}'" if lat is not None and lon is not None else ""
        out.append(f"<site uuid='{pid:08x}' name={quoteattr((p['Place'] or '').strip())}{gps}/>")
    out += ["</divesites>", "<dives>"]

    with_profile = 0
    for d in dives:
        attrs = {
            "number": d["Number"],
            "date": d["Divedate"],
            "time": (d["Entrytime"] or "00:00") + ":00",
            "duration": mmss(round((d["Divetime"] or 0) * 60)),
        }
        if d["PlaceID"] in places:
            attrs["divesiteid"] = f"{d['PlaceID']:08x}"
        if d["Rating"]:
            attrs["rating"] = d["Rating"]
        kinds = [types[k.strip()] for k in (d["Divetype"] or "").split(",") if k.strip() in types]
        tags = [t for t in [trips.get(d["TripID"]), d["Country"], *kinds] if t]
        if tags:
            attrs["tags"] = ", ".join(t.strip() for t in tags)
        out.append("<dive " + " ".join(f"{k}={quoteattr(str(v))}" for k, v in attrs.items()) + ">")

        if d["Buddy"]:
            out.append(f"<buddy>{escape(d['Buddy'])}</buddy>")
        notes = [d["Comments"] or ""]
        extra = [f"{label}: {d[col]}" for label, col in
                 [("Place", "City"), ("Boat", "Boat"), ("Divemaster", "Divemaster"), ("Suit", "Divesuit")]
                 if d[col] and not re.fullmatch(r"[-\d.\s,]+", str(d[col]))]
        if num(d["Weight"]):
            extra.append(f"Weight: {d['Weight']:g} kg")
        if extra:
            notes.append("\n".join(extra))
        note = "\n\n".join(n.strip() for n in notes if n.strip())
        if note:
            out.append(f"<notes>{escape(note)}</notes>")

        cyl = {}
        if num(d["Tanksize"]):
            cyl["size"] = f"{d['Tanksize']:g} l"
        if num(d["PresS"]):
            cyl["start"] = f"{d['PresS']:.1f} bar"
        if num(d["PresE"]):
            cyl["end"] = f"{d['PresE']:.1f} bar"
        if num(d["O2"]):
            cyl["o2"] = f"{d['O2']:g}%"
        if num(d["He"]):
            cyl["he"] = f"{d['He']:g}%"
        if cyl:
            out.append("<cylinder " + " ".join(f"{k}='{v}'" for k, v in cyl.items()) + "/>")

        dc = [f"<divecomputer model={quoteattr(d['Computer'] or 'Diving Log')}>"]
        depth = f"<depth max='{d['Depth'] or 0:.2f} m'"
        if num(d["DepthAvg"]):
            depth += f" mean='{d['DepthAvg']:.2f} m'"
        dc.append(depth + "/>")
        if num(d["Watertemp"]):
            dc.append(f"<temperature water='{d['Watertemp']:.1f} C'/>")

        step = d["ProfileInt"] or 0
        depths = chunks(d["Profile"], 12)
        extras = chunks(d["Profile2"], 11)
        if step > 0 and len(depths) > 1:
            with_profile += 1
            for i, rec in enumerate(depths):
                s = f"<sample time='{mmss(i * step)}' depth='{int(rec[0:5]) / 100:.2f} m'"
                if i < len(extras):
                    x = extras[i]
                    temp, pres = int(x[0:3]) / 10, int(x[3:7]) / 10
                    if temp > 0:
                        s += f" temp='{temp:.1f} C'"
                    if pres > 0:
                        s += f" pressure='{pres:.1f} bar'"
                dc.append(s + "/>")
        dc.append("</divecomputer>")
        out += dc + ["</dive>"]

    out += ["</dives>", "</divelog>"]
    with open(dst, "w", encoding="utf-8") as f:
        f.write("\n".join(out) + "\n")
    print(f"{len(dives)} dives written, {with_profile} with a depth profile -> {dst}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
