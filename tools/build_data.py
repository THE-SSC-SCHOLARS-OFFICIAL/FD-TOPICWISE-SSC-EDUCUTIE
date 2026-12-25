#!/usr/bin/env python3
"""
SSC Chapterwise PYQ HUB - data builder
  python tools/build_data.py source/2025.json source/2026.json
Writes data/index.js, data/chap/<code>.js and tools/codes.json (APPEND-ONLY: saved questions use these codes).
Pass ALL the JSON files every time, then bump dataVersion in assets/config.js.
"""
import argparse, datetime, html, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MONTHS = {m: i + 1 for i, m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split())}
SUBJ = {"Math": ("MATH", "Maths"), "Reasoning": ("REASONING", "Reasoning"),
        "English": ("ENGLISH", "English"), "General Awareness": ("GK", "General Awareness")}
SUBJ_ORDER = ["MATH", "REASONING", "ENGLISH", "GK"]
KEEP = ("quid", "topic", "question", "options", "answer", "solution", "images")

def codes_load():
    p = os.path.join(ROOT, "tools", "codes.json")
    return p, (json.load(open(p, encoding="utf-8")) if os.path.exists(p) else {})

def code_for(codes, sid, prefix, width):
    if sid not in codes:
        n = 1 + max([int(v[1:]) for v in codes.values() if v.startswith(prefix)] or [0])
        codes[sid] = prefix + str(n).zfill(width)
    return codes[sid]

def slim_q(q, mk):
    o = {k: q[k] for k in KEEP if k in q and q[k] not in (None, "", {}, [])}
    m = q.get("marks") or {}
    if m and (m.get("correct") != mk.get("correct") or m.get("negative") != mk.get("negative")):
        o["marks"] = m
    return o

def dump_js(path, var, key, body):
    js = "window.%s=window.%s||{};window.%s[%s]=%s;" % (var, var, var, json.dumps(key),
         json.dumps(body, ensure_ascii=False, separators=(",", ":")))
    open(path, "w", encoding="utf-8").write(js)

def check(tid, key, qs, problems):
    for q in qs:
        if str(q.get("answer")) not in (q.get("options") or {}) and not (q.get("images") or {}).get("options"):
            problems.append("%s %s Q%s: answer %r not in options" % (tid, key, q.get("no"), q.get("answer")))
        if not (q.get("question") or {}).get("en"):
            problems.append("%s %s Q%s: empty question" % (tid, key, q.get("no")))

def part_no(t):
    m = re.search(r"(\d+)", (t.get("part") or {}).get("section") or t["id"][-3:])
    return int(m.group(1)) if m else 0

EXAMS = ["SSC CGL", "SSC CHSL", "SSC CPO", "SSC MTS", "SSC GD", "SSC PHASE", "SSC STENO"]

def clean(x):
    return " ".join(html.unescape(x).split())

def main():
    if len(sys.argv) < 2: sys.exit(__doc__)
    tests = []
    for src in sys.argv[1:]:
        with open(src, encoding="utf-8-sig") as f: tests += json.load(f)["tests"]
    # 2025 writes "Algebra", 2026 writes "ALGEBRA": keep one spelling (prefer the mixed-case one)
    names = {}
    for t in tests:
        for x in map(clean, t["catalog"]["path"][3:]):
            k = x.lower()
            if k not in names or names[k].isupper(): names[k] = x
    cp, codes = codes_load()
    out = os.path.join(ROOT, "data", "chap"); os.makedirs(out, exist_ok=True)
    for f in os.listdir(out):
        if f.endswith(".js"): os.remove(os.path.join(out, f))
    tree, problems, total = {}, [], 0
    for t in sorted(tests, key=lambda t: t["id"]):
        p = [clean(x) for x in t["catalog"]["path"]]
        year, exam = p[0], p[1]
        sk, sname = SUBJ.get(p[2], ("HINDI", "Hindi") if p[2] == "Hindi" else (p[2].upper(), p[2]))
        chapter = names[p[3].lower()]; sub = names[p[4].lower()] if len(p) > 4 else ""
        mk = t["marking"]; tid = t["id"]; pn = part_no(t)
        secs = list(t["sections"].keys())
        if len(secs) != 1: sys.exit("expected one section: " + tid)
        skey = secs[0]; s = t["sections"][skey]
        check(tid, skey, s["questions"], problems)
        c = code_for(codes, tid, "c", 4); total += len(s["questions"])
        dump_js(os.path.join(out, c + ".js"), "HUB_DATA", c, {
            "id": tid, "code": c, "kind": "chap", "title": clean(t["title"]), "subject": sk, "subjectName": sname,
            "chapter": chapter, "sub": sub, "part": pn, "order": [skey], "marking": mk,
            "qualifying": t.get("qualifying_sections", []),
            "sections": {skey: {"seconds": s.get("time_seconds") or 900, "questions": [slim_q(q, mk) for q in s["questions"]]}}})
        node = tree.setdefault(sk, {"key": sk, "name": sname, "chapters": {}})
        ch = node["chapters"].setdefault(chapter, {"name": chapter, "subs": {}})
        sb = ch["subs"].setdefault(sub, {"name": sub, "parts": []})
        sb["parts"].append({"c": c, "n": len(s["questions"]), "sec": s.get("time_seconds") or 900, "p": pn,
                            "y": year, "e": exam, "m": len(s["questions"]) * mk.get("correct", 2)})
    order = lambda x: (x["y"], EXAMS.index(x["e"]) if x["e"] in EXAMS else 99, x["p"], x["c"])
    res = []
    for sk in SUBJ_ORDER + [k for k in tree if k not in SUBJ_ORDER]:
        if sk not in tree: continue
        n = tree[sk]; chs = []
        for cname in sorted(n["chapters"], key=str.lower):
            subs = []
            for nm in sorted(n["chapters"][cname]["subs"], key=lambda x: (x.lower() != "all mixed", x.lower())):
                sb = n["chapters"][cname]["subs"][nm]; sb["parts"].sort(key=order); subs.append(sb)
            chs.append({"name": cname, "subs": subs})
        res.append({"key": sk, "name": n["name"], "chapters": chs})
    json.dump(codes, open(cp, "w", encoding="utf-8"), indent=0, sort_keys=True)
    idx = {"exam": "SSC Chapterwise PYQ", "built": datetime.datetime.now().isoformat(timespec="seconds"), "mocks": [], "chap": res}
    with open(os.path.join(ROOT, "data", "index.js"), "w", encoding="utf-8") as f:
        f.write("window.HUB_INDEX=" + json.dumps(idx, ensure_ascii=False, separators=(",", ":")) + ";")
    print("sets: %d | questions: %d | data problems: %d" % (len(tests), total, len(problems)))
    for x in problems[:25]: print("  -", x)

if __name__ == "__main__":
    main()
