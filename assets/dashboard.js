/* Dashboard: reads attempts stored in this browser and joins them with data/index.js */
(function () {
  var H = window.HubCommon, C = window.HUB_CONFIG, YEAR = C.year, MIN_Q = 10;
  var PRE = H.PREFIX + "hub_", ATT = PRE + "attempts_" + YEAR + "_CH_", CUR = PRE + YEAR + "_CH_";
  var SETS = {}, IDX;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var EXAM = function (e) { return e === "SSC PHASE" ? "SSC Selection Post" : e === "SSC STENO" ? "SSC Steno" : e; };
  var pct = function (a, b) { return b ? Math.max(0, Math.round(a / b * 100)) : 0; };
  var tone = function (p) { return p >= 80 ? "good" : p >= 60 ? "mid" : "low"; };
  var dur = function (s) { s = Math.round(s); var h = Math.floor(s / 3600), m = Math.round(s % 3600 / 60); return h ? h + "h " + m + "m" : s < 60 ? s + "s" : m + "m"; };
  var day = function (ms) { var d = new Date(ms); return d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate(); };

  function collect() {
    var codes = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k.indexOf(ATT) === 0) codes[k.slice(ATT.length)] = 1;
      else if (k.indexOf(CUR) === 0) codes[k.slice(CUR.length)] = 1;
    }
    var out = [];
    Object.keys(codes).forEach(function (c) {
      if (!SETS[c]) return;
      H.getAttempts(YEAR, "CH", c).forEach(function (a, n) {
        var r = a.s && a.s.result; if (r) out.push({ set: SETS[c], id: a.id, at: a.at, n: n + 1, r: r });
      });
    });
    return out.sort(function (a, b) { return a.at - b.at; });
  }

  function group(list, keyFn) {
    var m = {};
    list.forEach(function (a) {
      var k = keyFn(a.set), g = m[k] || (m[k] = { key: k, set: a.set, tests: 0, c: 0, w: 0, u: 0, score: 0, max: 0, time: 0, neg: 0, total: 0 });
      g.tests++; g.c += a.r.correct; g.w += a.r.wrong; g.u += a.r.unattempt; g.score += a.r.score; g.max += a.r.maxMarks;
      g.time += a.r.timeTaken || 0; g.neg += a.r.negMarksTotal || 0; g.total += a.r.total;
    });
    return Object.keys(m).map(function (k) { var g = m[k]; g.att = g.c + g.w; g.acc = pct(g.c, g.att); return g; });
  }
  function barLine(name, sub, p, right) {
    return '<div class="line"><div><div>' + esc(name) + '</div><div class="muted">' + esc(sub) + '</div><div class="bar"><i class="' + tone(p) + '" style="width:' + p + '%"></i></div></div><b class="' + tone(p) + '">' + p + "%</b>" + (right || "") + "</div>";
  }
  var card = function (inner) { return '<div class="card">' + inner + "</div>"; };
  var none = function (t) { return '<div class="muted">' + t + "</div>"; };

  function topicList(rows, empty) {
    return card(rows.length ? rows.map(function (g) {
      var s = g.set;
      return barLine((s.sub ? s.chapter + " \u203A " + s.sub : s.chapter), s.subjectName + " \u2022 " + g.c + "/" + g.att + " correct \u2022 " + Math.round(g.time / Math.max(1, g.total)) + "s per Q", g.acc,
        '<button class="btn practise" data-s="' + esc(s.subject) + '" data-c="' + esc(s.chapter) + '" data-b="' + esc(s.sub) + '">Practise</button>');
    }).join("") : none(empty));
  }

  function trend(list) {
    var last = list.slice(-30), W = 600, Ht = 200, L = 34, R = 10, T = 10, B = 22;
    var x = function (i) { return last.length === 1 ? (W + L) / 2 : L + i * (W - L - R) / (last.length - 1); };
    var y = function (v) { return T + (100 - v) * (Ht - T - B) / 100; };
    var grid = [0, 25, 50, 75, 100].map(function (v) { return '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#222"/><text x="0" y="' + (y(v) + 4) + '">' + v + "%</text>"; }).join("");
    var pts = last.map(function (a, i) { return x(i) + "," + y(pct(a.r.score, a.r.maxMarks)); });
    var dots = last.map(function (a, i) { return '<circle cx="' + x(i) + '" cy="' + y(pct(a.r.score, a.r.maxMarks)) + '" r="4" fill="#6ea8ff"><title>' + esc(a.set.title) + ": " + a.r.score + "/" + a.r.maxMarks + "</title></circle>"; }).join("");
    return card('<svg viewBox="0 0 ' + W + " " + Ht + '" role="img" aria-label="Score percentage of recent tests">' + grid + '<polyline fill="none" stroke="#6ea8ff" stroke-width="2" points="' + pts.join(" ") + '"/>' + dots + '<text x="' + L + '" y="' + (Ht - 4) + '">older</text><text x="' + (W - R) + '" y="' + (Ht - 4) + '" text-anchor="end">latest</text></svg>');
  }

  function activity(list) {
    var per = {}; list.forEach(function (a) { per[day(a.at)] = (per[day(a.at)] || 0) + a.r.attempted; });
    var days = [], d = new Date(); d.setHours(12, 0, 0, 0);
    for (var i = 13; i >= 0; i--) { var t = new Date(d); t.setDate(d.getDate() - i); days.push({ t: t, n: per[day(t)] || 0 }); }
    var max = Math.max.apply(null, days.map(function (x) { return x.n; }).concat(1));
    var bars = days.map(function (x, i) { var h = x.n / max * 90; return '<rect x="' + (i * 43 + 6) + '" y="' + (110 - h) + '" width="30" height="' + h + '" rx="3" fill="#7fe0ae"/><text x="' + (i * 43 + 21) + '" y="128" text-anchor="middle">' + x.t.getDate() + "</text>" + (x.n ? '<text x="' + (i * 43 + 21) + '" y="' + (105 - h) + '" text-anchor="middle">' + x.n + "</text>" : ""); }).join("");
    return card('<svg viewBox="0 0 608 134" role="img" aria-label="Questions attempted in the last 14 days">' + bars + "</svg>");
  }
  function streak(all) {
    var have = {}; all.forEach(function (a) { have[day(a.at)] = 1; });
    var d = new Date(); d.setHours(12, 0, 0, 0); if (!have[day(d)]) d.setDate(d.getDate() - 1);
    var n = 0; while (have[day(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  var LIMIT = 25;
  function render() {
    var f = { s: $("fSubj").value, e: $("fExam").value, y: $("fYear").value, m: $("fMode").value };
    var match = function (s) { return (!f.s || s.subject === f.s) && (!f.e || s.exam === f.e) && (!f.y || s.year === f.y); };
    var every = collect(), list = every.filter(function (a) { return match(a.set); });
    if (f.m !== "all") {
      var pick = {}; list.forEach(function (a) { if (f.m === "last" || !pick[a.set.code]) pick[a.set.code] = a; });
      list = Object.keys(pick).map(function (k) { return pick[k]; }).sort(function (a, b) { return a.at - b.at; });
    }
    if (!list.length) { $("out").innerHTML = '<div class="empty"><b>Abhi koi submitted test nahi hai</b><p class="muted">Ek test submit karo, data yahan dikhega.</p><p style="margin-top:14px"><a class="btn solid" href="index.html">Test start karo</a></p></div>'; return; }

    var T = group(list, function () { return "all"; })[0];
    var kp = [[list.length, "Tests submitted"], [T.att, "Questions attempted"], [T.acc + "%", "Accuracy"], [pct(T.score, T.max) + "%", "Average score"],
      [dur(T.time), "Time spent"], [Math.round(T.neg * 100) / 100, "Negative marks lost"], [T.u, "Questions skipped"], [streak(every), "Day streak"]];
    var topics = group(list, function (s) { return s.subject + "|" + s.chapter + "|" + s.sub; });
    var rated = topics.filter(function (g) { return g.att >= MIN_Q; });
    var by = function (lo, hi) { return rated.filter(function (g) { return g.acc >= lo && g.acc < hi; }); };
    var weak = by(0, 60).sort(function (a, b) { return a.acc - b.acc; }), mid = by(60, 80).sort(function (a, b) { return a.acc - b.acc; }), strong = by(80, 101).sort(function (a, b) { return b.acc - a.acc; });
    var few = topics.length - rated.length;

    var done = {}; every.forEach(function (a) { done[a.set.code] = 1; });
    var cover = {};
    Object.keys(SETS).forEach(function (c) { var s = SETS[c]; if (!match(s)) return; var g = cover[s.subjectName] || (cover[s.subjectName] = [0, 0]); g[1]++; if (done[c]) g[0]++; });

    var table = function (rows, label, name) {
      return card('<div class="scroll"><table><thead><tr><th>' + label + "</th><th>Tests</th><th>Correct</th><th>Wrong</th><th>Accuracy</th><th>Score</th></tr></thead><tbody>" + rows.map(function (g) {
        return "<tr><td>" + esc(name(g)) + "</td><td>" + g.tests + "</td><td>" + g.c + "</td><td>" + g.w + '</td><td class="' + tone(g.acc) + '">' + g.acc + "%</td><td>" + pct(g.score, g.max) + "%</td></tr>";
      }).join("") + "</tbody></table></div>");
    };
    var history = list.slice().reverse();
    $("out").innerHTML =
      '<div class="kpis">' + kp.map(function (k) { return '<div class="card kpi"><b>' + k[0] + "</b><span>" + k[1] + "</span></div>"; }).join("") + "</div>" +
      "<h2>Weak topics<small>accuracy 60% se kam</small></h2>" + topicList(weak, "Koi weak topic nahi.") +
      "<h2>Average topics<small>60 to 79%</small></h2>" + topicList(mid, "Is range mein koi topic nahi.") +
      "<h2>Strong topics<small>80% ya zyada</small></h2>" + topicList(strong, "Abhi koi strong topic nahi.") +
      (few ? '<p class="muted" style="margin-top:8px">' + few + " topic(s) mein " + MIN_Q + " se kam questions attempt hue hain, isliye unko rate nahi kiya.</p>" : "") +
      "<h2>Score trend<small>last 30 tests</small></h2>" + trend(list) +
      "<h2>Daily practice<small>questions attempted, last 14 days</small></h2>" + activity(list) +
      '<div class="two"><div><h2>Subject accuracy</h2>' + card(group(list, function (s) { return s.subject; }).map(function (g) { return barLine(g.set.subjectName, g.tests + " tests \u2022 " + g.c + "/" + g.att + " correct", g.acc); }).join("")) +
      "</div><div><h2>Sets covered</h2>" + card(Object.keys(cover).map(function (k) { var v = cover[k]; return '<div class="line"><div>' + esc(k) + '<div class="bar"><i class="good" style="width:' + (v[0] / v[1] * 100) + '%"></i></div></div><b>' + v[0] + " / " + v[1] + "</b></div>"; }).join("")) + "</div></div>" +
      "<h2>Exam-wise</h2>" + table(group(list, function (s) { return s.exam + " " + s.year; }), "Exam", function (g) { return EXAM(g.set.exam) + " " + g.set.year; }) +
      "<h2>Attempted tests<small>" + history.length + " total</small></h2>" +
      card('<div class="scroll"><table><thead><tr><th>Date</th><th>Set</th><th>Score</th><th>Correct</th><th>Wrong</th><th>Skipped</th><th>Accuracy</th><th>Time</th><th></th></tr></thead><tbody>' + history.slice(0, LIMIT).map(function (a) {
        var s = a.set, r = a.r;
        return "<tr><td>" + esc(H.fmtAttemptDate(a.at)) + "</td><td>" + esc(EXAM(s.exam) + " " + s.year + " \u2022 " + (s.sub || s.chapter) + " \u2022 Part " + s.p) + " <span class=\"muted\">#" + a.n + "</span></td><td><b>" + r.score + "</b> / " + r.maxMarks + "</td><td>" + r.correct + "</td><td>" + r.wrong + "</td><td>" + r.unattempt + '</td><td class="' + tone(r.accuracy) + '">' + r.accuracy + "%</td><td>" + dur(r.timeTaken) + '</td><td><a class="btn" target="_blank" rel="noopener" href="test.html?m=chap&id=' + s.code + "&attempt=" + encodeURIComponent(a.id) + '">Review</a></td></tr>';
      }).join("") + "</tbody></table></div>" + (history.length > LIMIT ? '<button class="btn" id="more" style="margin-top:10px">Show more</button>' : ""));
    if ($("more")) $("more").onclick = function () { LIMIT += 50; render(); };
    [].forEach.call(document.querySelectorAll(".practise"), function (b) {
      b.onclick = function () {
        try { localStorage.setItem(H.PREFIX + "hub_selection", JSON.stringify({ subject: b.dataset.s, chapter: b.dataset.c, sub: b.dataset.b, filter: "new" })); } catch (e) {}
        location.href = "index.html";
      };
    });
  }

  function fill(id, label, pairs) { $(id).innerHTML = '<option value="">' + label + "</option>" + pairs.map(function (p) { return '<option value="' + esc(p[0]) + '">' + esc(p[1]) + "</option>"; }).join(""); $(id).onchange = render; }
  H.loadIndex().then(function (idx) {
    IDX = idx; var exams = {};
    IDX.chap.forEach(function (s) { s.chapters.forEach(function (ch) { ch.subs.forEach(function (sb) { sb.parts.forEach(function (p) {
      exams[p.e] = 1;
      SETS[p.c] = { code: p.c, subject: s.key, subjectName: s.name, chapter: ch.name, sub: sb.name, exam: p.e, year: p.y, p: p.p, title: EXAM(p.e) + " " + p.y + " " + (sb.name || ch.name) + " Part " + p.p };
    }); }); }); });
    fill("fSubj", "All subjects", IDX.chap.map(function (s) { return [s.key, s.name]; }));
    fill("fExam", "All exams", Object.keys(exams).sort().map(function (e) { return [e, EXAM(e)]; }));
    fill("fYear", "All years", C.years.map(function (y) { return [y, y]; }));
    $("fMode").onchange = render;
    render();
    window.addEventListener("focus", render);
    window.addEventListener("storage", render);
  }).catch(function (e) { var d = H.describeError(e); $("out").innerHTML = '<div class="empty"><b>' + esc(d.msg) + "</b></div>"; });
})();
