// Francilessing Corp — JS mínimo: menú mobile + año del footer.
(function () {
  "use strict";
  document.documentElement.classList.add("js");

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

  var year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  // Cockpit GTD (en /panel/app/) pide el enlace mágico de Supabase con
  // redirectTo = window.location.origin, asi que Supabase devuelve los tokens a
  // la raiz del sitio. Si la URL trae un access_token en el hash, reenviar al
  // panel para que el SPA los consuma (mismo origen, misma sesion).
  if (location.hash && /(?:^#|&)access_token=/.test(location.hash)) {
    location.replace("/panel/app/" + location.hash);
  }
})();