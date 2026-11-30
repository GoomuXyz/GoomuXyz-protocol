/* Motion: damped spring reveals, parallax, gradient mesh, spotlight, scroll progress, count-up. */
(function () {
  "use strict";
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) document.documentElement.classList.add("static");
  var FX = { reduce: reduce };
  var lerp = function (a, b, k) { return a + (b - a) * k; };
  var cssVar = function (n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); };

  /* --- damped spring solver: x'' = -k(x-1) - c x', semi-implicit Euler at fixed 1/240 s substeps --- */
  function spring(el, delay) {
    var K = 170, C = 20, x = 0, v = 0, last = 0, started = false;
    var t0 = performance.now() + delay;
    function frame(now) {
      if (now < t0) { requestAnimationFrame(frame); return; }
      if (!started) { started = true; last = now; }
      var dt = Math.min(.05, (now - last) / 1000); last = now;
      for (var acc = 0; acc < dt; acc += 1 / 240) { v += (-K * (x - 1) - C * v) / 240; x += v / 240; }
      el.style.opacity = Math.min(1, Math.max(0, x * 1.25));
      el.style.transform = "translate3d(0," + ((1 - x) * 28).toFixed(2) + "px,0)";
      if (isH2) el.style.clipPath = "inset(0 0 " + (100 - Math.min(1, Math.max(0, x)) * 110).toFixed(1) + "% 0)";
      if (Math.abs(x - 1) < .001 && Math.abs(v) < .01) { el.style.opacity = 1; el.style.transform = "none"; if (isH2) el.style.clipPath = "none"; el.classList.add("sprung"); return; }
      requestAnimationFrame(frame);
    }
    var isH2 = el.tagName === "H2";
    el.style.transform = "translate3d(0,28px,0)";
    if (isH2) el.style.clipPath = "inset(0 0 100% 0)";
    requestAnimationFrame(frame);
  }
  FX.spring = spring;

  FX.reveal = function (root) {
    var els = [].slice.call((root || document).querySelectorAll(".r:not([data-seen])"));
    if (reduce) { els.forEach(function (e) { e.setAttribute("data-seen", "1"); }); return; }
    var io = new IntersectionObserver(function (entries) {
      var n = 0;
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        spring(e.target, n++ * 80);
      });
    }, { threshold: .12, rootMargin: "0px 0px -6% 0px" });
    els.forEach(function (e) { e.setAttribute("data-seen", "1"); io.observe(e); });
  };

  /* --- section in-view (numeral reveal), hero line reveal, rail highlight --- */
  var secs = [].slice.call(document.querySelectorAll("main section[id]"));
  var rail = [].slice.call(document.querySelectorAll(".rail a"));
  var h1 = document.querySelector("h1");
  if (h1) requestAnimationFrame(function () { requestAnimationFrame(function () { h1.classList.add("lines-in"); }); });
  var sio = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (e.isIntersecting) e.target.classList.add("in");
    });
    var cur = null;
    secs.forEach(function (s) { var b = s.getBoundingClientRect(); if (b.top < innerHeight * .5 && b.bottom > innerHeight * .3) cur = s.id; });
    rail.forEach(function (a) { a.classList.toggle("on", a.dataset.s === cur); });
  }, { threshold: [0, .2, .5] });
  secs.forEach(function (s) { sio.observe(s); });
  addEventListener("scroll", function () {
    var cur = null;
    secs.forEach(function (s) { var b = s.getBoundingClientRect(); if (b.top < innerHeight * .5 && b.bottom > innerHeight * .3) cur = s.id; });
    rail.forEach(function (a) { a.classList.toggle("on", a.dataset.s === cur); });
  }, { passive: true });

  /* --- scroll progress --- */
  var prog = document.getElementById("prog");
  function onScroll() { var h = document.documentElement.scrollHeight - innerHeight; if (prog) prog.style.width = (h > 0 ? scrollY / h * 100 : 0) + "%"; }
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  /* --- parallax: pointer + scroll, eased --- */
  var layers = [].slice.call(document.querySelectorAll(".layer[data-depth]"));
  var tx = 0, ty = 0, cx = 0, cy = 0;
  addEventListener("pointermove", function (e) { tx = e.clientX / innerWidth - .5; ty = e.clientY / innerHeight - .5; }, { passive: true });
  function par() {
    cx = lerp(cx, tx, .08); cy = lerp(cy, ty, .08);
    var s = scrollY;
    layers.forEach(function (l) {
      var d = +l.dataset.depth;
      l.style.transform = "translate3d(" + (-cx * 36 * d).toFixed(2) + "px," + (-cy * 24 * d - s * .12 * d).toFixed(2) + "px,0)";
    });
    requestAnimationFrame(par);
  }
  if (!reduce && layers.length) requestAnimationFrame(par);

  /* --- gradient mesh: drifting radial blobs on a low-res canvas, colours read from tokens --- */
  var cv = document.getElementById("mesh");
  if (cv) {
    var g = cv.getContext("2d");
    var W = 0, H = 0, S = .25;
    var size = function () { W = cv.width = Math.max(2, innerWidth * S | 0); H = cv.height = Math.max(2, innerHeight * S | 0); };
    size(); addEventListener("resize", size);
    var cols = null;
    var blobs = [[.2, .3, .55, .13, .17, 0, "glow"], [.78, .25, .5, .1, .21, 2, "abyss"], [.55, .85, .6, .17, .11, 4, "tide"], [.85, .7, .42, .14, .19, 1, "accent"]];
    var draw = function (t) {
      if (!cols) cols = { ink: cssVar("--color-ink"), glow: cssVar("--color-glow"), abyss: cssVar("--color-abyss"), tide: cssVar("--color-tide"), accent: cssVar("--color-accent") };
      g.globalCompositeOperation = "source-over"; g.fillStyle = cols.ink; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = "lighter";
      blobs.forEach(function (b) {
        var x = (b[0] + Math.sin(t * b[3] + b[5]) * .12) * W, y = (b[1] + Math.cos(t * b[4] + b[5]) * .1) * H, r = b[2] * Math.max(W, H);
        var gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, cols[b[6]]); gr.addColorStop(1, "transparent");
        g.globalAlpha = b[6] === "accent" ? .22 : .5; g.fillStyle = gr; g.fillRect(0, 0, W, H);
      });
      g.globalAlpha = 1;
    };
    if (reduce) draw(0);
    else { var loop = function (now) { draw(now / 1000); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  }

  /* --- spotlight --- */
  document.addEventListener("pointermove", function (e) {
    var el = e.target.closest && e.target.closest(".spot");
    if (!el) return;
    var r = el.getBoundingClientRect();
    el.style.setProperty("--mx", (e.clientX - r.left) + "px"); el.style.setProperty("--my", (e.clientY - r.top) + "px");
  }, { passive: true });

  /* --- count-up with flash on change --- */
  FX.tween = function (el, from, to, fmt, ms) {
    el.__tw = (el.__tw || 0) + 1; var id = el.__tw;
    if (reduce || from == null || isNaN(from)) { el.textContent = fmt(to); return; }
    var t0 = performance.now(); ms = ms || 700;
    (function step(now) {
      if (el.__tw !== id) return;
      var k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(step); else el.textContent = fmt(to);
    })(t0);
  };
  FX.flash = function (el, up) {
    if (reduce) return;
    el.classList.remove("flash-up", "flash-dn"); void el.offsetWidth; el.classList.add(up ? "flash-up" : "flash-dn");
  };

  window.FX = FX;
})();
