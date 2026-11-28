import { messageFromFields } from "./clerk.js";
import { mountDesk } from "./desk.js";

(function () {
  var header = document.querySelector(".site-header");
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.querySelector("#site-nav");
  var year = document.querySelector("#year");
  var form = document.querySelector("#order-form");
  var status = document.querySelector("#form-status");
  var interest = document.querySelector("#interest");
  var whatsappNumber = "923283229321";

  if (year) year.textContent = String(new Date().getFullYear());

  function onScroll() {
    if (!header) return;
    header.classList.toggle("is-stuck", window.scrollY > 8);
  }

  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  function closeMenu() {
    if (!nav || !toggle) return;
    nav.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
  }

  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });

    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", closeMenu);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeMenu();
    });
  }

  var weight = document.getElementById("weight");
  var weightAmount = document.getElementById("weight-amount");
  var weightLabel = document.getElementById("weight-label");
  var weightNote = document.getElementById("weight-note");
  var buyer = document.getElementById("buyer");
  var onSale = {
    "Desi dry fruits gur": true,
    "Plain gur": true,
    "Shakkar": true,
    "A mix of the gur range": true
  };

  function syncWeight() {
    if (!weight || !weightAmount || !buyer || !interest) return;
    var home = buyer.value === "A home";
    var business = buyer.value === "A business";
    var sale = !!onSale[interest.value];
    var over = home && sale && weight.value === "over";
    weight.hidden = !(home && sale);
    weight.required = home && sale;
    weightAmount.hidden = !((business && sale) || over);
    weightAmount.required = (business && sale) || over;
    weightAmount.min = over ? "11" : "1";
    if (weightLabel) weightLabel.htmlFor = weight.hidden ? "weight-amount" : "weight";
    if (weightNote) {
      weightNote.textContent = business && sale
        ? "Write the kilograms. Delivery is free on an order over 10 kg."
        : "Home delivery is 1 kg, 2 kg, or 3 kg. Choose Over 10 kg for a larger order. Delivery is free over 10 kg.";
    }
  }

  document.querySelectorAll("[data-interest]").forEach(function (link) {
    link.addEventListener("click", function () {
      if (!interest) return;
      interest.value = link.getAttribute("data-interest") || "";
      if (buyer && !buyer.value) buyer.value = "A home";
      syncWeight();
    });
  });

  if (buyer) buyer.addEventListener("change", syncWeight);
  if (interest) interest.addEventListener("change", syncWeight);
  if (weight) weight.addEventListener("change", syncWeight);
  syncWeight();

  function field(id) {
    var el = document.getElementById(id);
    return el ? el.value.trim() : "";
  }

  function chosenWeight() {
    if (weight && !weight.hidden && weight.value && weight.value !== "over") return weight.value;
    var amount = weightAmount ? weightAmount.value.trim() : "";
    if (!amount) return "";
    return amount + " kg";
  }

  if (form) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      var text = messageFromFields({
        name: field("name"),
        phone: field("phone"),
        buyer: field("buyer"),
        product: field("interest"),
        weight: chosenWeight(),
        address: field("note")
      });
      var url = "https://wa.me/" + whatsappNumber + "?text=" + encodeURIComponent(text);
      window.open(url, "_blank", "noopener,noreferrer");

      if (status) {
        status.textContent = "";
        status.append(document.createTextNode("Your message is ready. "));
        var anchor = document.createElement("a");
        anchor.href = url;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.textContent = "Open it in WhatsApp";
        status.append(anchor, document.createTextNode(" if a new tab did not open, then press send."));
      }
    });
  }

  mountDesk();
})();
