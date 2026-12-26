// Francilessing Corp — JS mínimo (sin librerías externas).
// 1) menú mobile   2) año del footer   3) revelados con IntersectionObserver
// 4) botones "Copiar" del apply-kit. Nada de listeners de scroll.
(function () {
  "use strict";
  var root = document.documentElement;
  root.classList.add("js");

  // --- Menú mobile: solo oculta si hay JS. Sin JS el nav queda visible.
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("site-nav");
  if (toggle && nav) {
    nav.setAttribute("data-open", "false");
    toggle.setAttribute("aria-expanded", "false");
    toggle.addEventListener("click", function () {
      var open = nav.getAttribute("data-open") === "true";
      nav.setAttribute("data-open", open ? "false" : "true");
      toggle.setAttribute("aria-expanded", open ? "false" : "true");
    });
    nav.addEventListener("click", function (e) {
      if (e.target.tagName === "A") {
        nav.setAttribute("data-open", "false");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  // --- Año del footer
  var year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  // --- Revelados: el estado oculto solo se activa con JS + IntersectionObserver.
  //     Sin JS (o sin soporte) el contenido está visible por defecto.
  var revealEls = document.querySelectorAll("[data-reveal]");
  if (revealEls.length && "IntersectionObserver" in window) {
    root.classList.add("reveals");
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    revealEls.forEach(function (el) { io.observe(el); });
    // Failsafe: en pestañas ocultas (precarga, segundo plano) el navegador no
    // entrega IntersectionObserver; si sigue oculta, mostramos todo sin animar.
    window.setTimeout(function () {
      if (document.visibilityState === "hidden") {
        revealEls.forEach(function (el) { el.classList.add("is-in"); });
      }
    }, 1200);
  }

  // --- Botones "Copiar" (apply-kit)
  var copyButtons = document.querySelectorAll(".copy-btn[data-copy]");
  copyButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var block = btn.closest(".kit-block");
      var pre = block ? block.querySelector("pre") : null;
      if (!pre) return;
      var text = pre.textContent;
      var done = function () {
        var prev = btn.textContent;
        btn.textContent = "Copiado ✓";
        window.setTimeout(function () { btn.textContent = prev; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () {
          fallbackCopy(pre, done);
        });
      } else {
        fallbackCopy(pre, done);
      }
    });
  });

  function fallbackCopy(pre, done) {
    var range = document.createRange();
    range.selectNodeContents(pre);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    try {
      if (document.execCommand("copy")) done();
    } catch (err) {
      /* sin clipboard: el texto queda seleccionado para copiar a mano */
    }
  }
})();
