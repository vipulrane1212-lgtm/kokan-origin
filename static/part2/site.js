import {
  key,
  lookup,
  money,
  normalize,
  quote,
  serviceability,
} from "./cart-model.js";

const node = (selector, root = document) => root.querySelector(selector);
const nodes = (selector, root = document) =>
  Array.from(root.querySelectorAll(selector));
const data = JSON.parse(node("#storefront-data").textContent);
const root = new URL(node(".wordmark").href).pathname;
const url = (path) => root + path.replace(/^\//, "");
const photo = (name, size = 480) =>
  new URL("./images/" + name + "-" + size + ".webp", import.meta.url).href;
const CART = "kokan-part2-cart";
const COUPON = "kokan-part2-coupon";
const ORDER = "kokan-part2-order";
const DEMO_EMAIL = "demo@example.test";
const STATES = [
  "Order received",
  "Processing",
  "Packed",
  "Shipped",
  "Delivered",
];
function read(storageKey, fallback) {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) ?? fallback;
  } catch {
    return fallback;
  }
}
function save(storageKey, value) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    /* Storage can be disabled. */
  }
}
const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );
const stored = read(CART, []);
let cart = normalize(data, Array.isArray(stored) ? stored : []);
let coupon = read(COUPON, "");
let toastTimer;

function toast(message) {
  const target = node(".toast");
  target.hidden = false;
  target.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    target.hidden = true;
  }, 3500);
}
function feedback(form, message, error = false) {
  const target = node("[data-feedback]", form);
  target.textContent = message;
  target.toggleAttribute("data-error", error);
}
function openDialog(id) {
  const dialog = document.getElementById(id);
  if (dialog && !dialog.open) {
    dialog.showModal();
    if (id === "search") node("input", dialog).focus();
  }
}
document.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-dialog]");
  if (trigger && document.getElementById(trigger.dataset.dialog)?.showModal) {
    event.preventDefault();
    openDialog(trigger.dataset.dialog);
  }
  const close = event.target.closest("[data-close]");
  if (close) close.closest("dialog").close();
  if (event.target.matches("[data-whatsapp]"))
    toast("WhatsApp preview. No external chat was opened.");
  const shop = node(".shop-nav");
  if (shop?.open && !shop.contains(event.target)) shop.open = false;
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  const shop = node(".shop-nav[open]");
  if (shop) {
    shop.open = false;
    node("summary", shop).focus();
  }
});

function summary() {
  return quote(data, cart, coupon);
}
function renderCart() {
  const amount = summary();
  const count = cart.reduce((sum, row) => sum + row.quantity, 0);
  nodes("[data-cart-count]").forEach((el) => {
    el.textContent = count;
  });
  node(".cart-trigger").ariaLabel = "Shopping bag, " + count + " items";
  for (const field of ["subtotal", "discount", "shipping", "total"]) {
    nodes("[data-" + field + "]").forEach((el) => {
      el.textContent = money(amount[field]);
    });
  }
  const lines = cart
    .map((row, index) => {
      const { product, variant } = lookup(data, row);
      return (
        '<article class="cart-line"><img src="' +
        photo(product.images[0]) +
        '" alt="" width="72" height="72">' +
        '<div><a href="' +
        url("products/" + product.id + "/") +
        '"><strong>' +
        esc(product.name) +
        "</strong></a><p>" +
        esc(variant.label) +
        " · " +
        money(variant.price) +
        " each</p><p>" +
        (row.window ? "Pre-book · " + esc(row.window) : "In stock") +
        '</p><div class="quantity"><button type="button" data-line="' +
        index +
        '" data-delta="-1" aria-label="Decrease ' +
        esc(product.name) +
        '">−</button><span>' +
        row.quantity +
        '</span><button type="button" data-line="' +
        index +
        '" data-delta="1" aria-label="Increase ' +
        esc(product.name) +
        '">+</button></div><button type="button" class="text-link" data-line="' +
        index +
        '" data-delta="remove">Remove</button></div><strong>' +
        money(variant.price * row.quantity) +
        "</strong></article>"
      );
    })
    .join("");
  nodes("[data-cart-lines]").forEach((el) => {
    el.innerHTML =
      lines ||
      '<div class="empty"><p>Your bag is empty.</p><a class="text-link" href="' +
        url("shop/") +
        '">Browse the shop</a></div>';
  });
  const checkoutItems = node("[data-checkout-items]");
  if (checkoutItems) {
    checkoutItems.innerHTML =
      cart
        .map((row) => {
          const { product, variant } = lookup(data, row);
          return (
            '<div class="summary-line"><span>' +
            esc(product.name) +
            " · " +
            esc(variant.label) +
            " × " +
            row.quantity +
            (row.window ? "<br><small>" + esc(row.window) + "</small>" : "") +
            "</span><strong>" +
            money(variant.price * row.quantity) +
            "</strong></div>"
          );
        })
        .join("") ||
      '<p>Your bag is empty. <a href="' +
        url("shop/") +
        '">Browse the shop</a>.</p>';
  }
  const checkout = node("[data-checkout]");
  if (checkout) checkout.hidden = !cart.length;
  const placeOrder = node("[data-place-order]");
  if (placeOrder) placeOrder.disabled = !cart.length;
}
function persist() {
  save(CART, cart);
  save(COUPON, coupon);
  renderCart();
}
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-line]");
  if (!button) return;
  const index = Number(button.dataset.line);
  const delta = button.dataset.delta;
  const row = cart[index];
  if (!row) return;
  if (delta === "remove" || (row.quantity === 1 && delta === "-1")) {
    cart.splice(index, 1);
  } else if (delta === "1") {
    const variant = lookup(data, row).variant;
    const total = cart
      .filter((item) => item.id === row.id && item.variant === row.variant)
      .reduce((sum, item) => sum + item.quantity, 0);
    if (total >= variant.stock) {
      toast("You have reached the sample stock limit.");
      return;
    }
    row.quantity += 1;
  } else row.quantity -= 1;
  const container = button.closest("[data-cart-lines]");
  persist();
  const dialog = container.closest("dialog");
  const nextFocus =
    node(
      '[data-line="' + index + '"][data-delta="' + delta + '"]',
      container,
    ) || (dialog ? node("[data-close]", dialog) : node("[data-checkout]"));
  nextFocus?.focus();
});
nodes("[data-coupon]").forEach((form) => {
  form.elements.coupon.value = coupon;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const code = form.elements.coupon.value.trim().toUpperCase();
    if (code && !data.coupons.some((offer) => offer.code === code)) {
      feedback(form, "That sample code is unavailable. Try KONKAN10.", true);
      return;
    }
    coupon = code;
    persist();
    feedback(form, code ? "Coupon applied." : "Coupon removed.");
  });
});
renderCart();

const grid = node("[data-product-grid]");
if (grid) {
  const filterForm = node("#filter-form");
  const queryForm = node("#catalog-search");
  const queryField = queryForm.elements.q;
  const params = new URLSearchParams(location.search);
  queryField.value = params.get("q") || "";
  if (data.slug) {
    filterForm.elements.category.value = data.slug;
    filterForm.elements.category.disabled = true;
  }
  const sheet = document.getElementById("filters");
  const cards = nodes("[data-product-card]", grid).map((el) => ({
    el,
    product: data.products.find(({ id }) => id === el.dataset.id),
  }));
  for (const [field, values] of [
    [
      "weight",
      cards.flatMap(({ product }) =>
        product.variants.map(({ weight }) => weight),
      ),
    ],
    ["grade", cards.map(({ product }) => product.grade)],
  ]) {
    for (const label of new Set(values))
      if (label) filterForm.elements[field].add(new Option(label, label));
  }
  function applyFilters() {
    const search = queryField.value.trim().toLowerCase();
    const { category, weight, grade, state, sort } = filterForm.elements;
    const filtered = cards.filter(({ product }) => {
      const haystack = [
        product.name,
        product.description,
        product.grade,
        product.category,
        product.variants.map((v) => v.label).join(" "),
      ]
        .join(" ")
        .toLowerCase();
      return (
        (!search || haystack.includes(search)) &&
        (!category.value || product.category === category.value) &&
        (!weight.value ||
          product.variants.some((v) => v.weight === weight.value)) &&
        (!grade.value || product.grade === grade.value) &&
        (!state.value || product.state === state.value)
      );
    });
    if (sort.value === "name")
      filtered.sort((a, b) => a.product.name.localeCompare(b.product.name));
    if (sort.value === "low" || sort.value === "high") {
      filtered.sort(
        (a, b) =>
          (a.product.variants[0].price - b.product.variants[0].price) *
          (sort.value === "low" ? 1 : -1),
      );
    }
    cards.forEach(({ el }) => {
      el.hidden = true;
    });
    filtered.forEach(({ el }) => {
      el.hidden = false;
      grid.append(el);
    });
    node("[data-results]").textContent = filtered.length;
    node("[data-no-products]").hidden = filtered.length > 0;
  }
  filterForm.addEventListener("submit", (event) => {
    event.preventDefault();
    applyFilters();
    sheet.close();
  });
  queryForm.addEventListener("submit", (event) => {
    event.preventDefault();
    applyFilters();
  });
  nodes("[data-reset]").forEach((button) =>
    button.addEventListener("click", () => {
      filterForm.reset();
      if (data.slug) filterForm.elements.category.value = data.slug;
      queryField.value = "";
      applyFilters();
      if (sheet.open) sheet.close();
    }),
  );
  applyFilters();
}

document.addEventListener("change", (event) => {
  const select = event.target.closest("[data-card-variant]");
  if (!select) return;
  const card = select.closest("[data-product-card]");
  const opt = select.selectedOptions[0];
  if (!card || !opt) return;
  const priceEl = node("[data-card-price]", card);
  if (priceEl) priceEl.textContent = money(Number(opt.dataset.price));
});

document.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-card-add]");
  if (!btn || btn.disabled) return;
  const card = btn.closest("[data-product-card]");
  const product = data.products.find(({ id }) => id === btn.dataset.productId);
  if (!product || !card) return;
  const select = node("[data-card-variant]", card);
  const variantId = select ? select.value : product.variants[0].id;
  const variant = product.variants.find(({ id }) => id === variantId);
  if (!variant || variant.stock === 0 || product.state === "sold-out") {
    toast("This item is currently sold out.");
    return;
  }
  const existing = cart
    .filter((row) => row.id === product.id && row.variant === variant.id)
    .reduce((sum, row) => sum + row.quantity, 0);
  if (existing + 1 > variant.stock) {
    toast("You have reached the sample stock limit.");
    return;
  }
  cart = normalize(data, [
    ...cart,
    {
      id: product.id,
      variant: variant.id,
      window: product.windows?.[0] || "",
      quantity: 1,
    },
  ]);
  persist();
  openDialog("cart-drawer");
});

nodes("[data-quick-buybox]").forEach((box) => {
  const productId = box.dataset.quickBuybox;
  const product = data.products.find(({ id }) => id === productId);
  if (!product) return;

  const mainImg = node("[data-bb-main]", box);
  const thumbs = nodes("[data-bb-thumb]", box);
  thumbs.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!mainImg) return;
      mainImg.src = btn.dataset.src;
      mainImg.alt = btn.dataset.alt || product.name;
      mainImg.style.objectPosition = btn.dataset.pos || "center";
      thumbs.forEach((t) => {
        t.ariaPressed = String(t === btn);
      });
    });
  });

  const form = node("[data-bb-form]", box);
  const priceEl = node("[data-bb-price]", box);
  const unitEl = node("[data-bb-unit]", box);
  const stockEl = node("[data-bb-stock]", box);
  const feedbackEl = node("[data-bb-feedback]", box);
  const radios = nodes('input[name="variant"]', form);
  const wishBtn = node("[data-bb-wish]", box);
  const WISH_KEY = "kokan-part2-wishlist";

  function syncWish() {
    if (!wishBtn) return;
    const saved = read(WISH_KEY, []);
    const active = Array.isArray(saved) && saved.includes(product.id);
    wishBtn.ariaPressed = String(active);
    wishBtn.classList.toggle("is-saved", active);
  }
  syncWish();
  wishBtn?.addEventListener("click", () => {
    const saved = read(WISH_KEY, []);
    const list = Array.isArray(saved) ? [...saved] : [];
    const idx = list.indexOf(product.id);
    if (idx >= 0) {
      list.splice(idx, 1);
      toast("Removed from wishlist.");
    } else {
      list.push(product.id);
      toast("Saved to wishlist.");
    }
    save(WISH_KEY, list);
    syncWish();
  });

  function syncVariant() {
    const checked = radios.find((r) => r.checked) || radios[0];
    if (!checked) return;
    radios.forEach((r) => {
      r.closest(".ko-bb-size")?.classList.toggle("is-active", r === checked);
    });
    const variant = product.variants.find(({ id }) => id === checked.value);
    if (!variant) return;
    if (priceEl) priceEl.textContent = money(variant.price);
    if (unitEl) unitEl.textContent = "/ " + variant.label;
    const sold = variant.stock === 0 || product.state === "sold-out";
    if (stockEl) {
      const dot = node(".ko-bb-dot", stockEl);
      if (dot) dot.dataset.state = sold ? "sold-out" : product.state;
      const textNode = stockEl.lastChild;
      const label = sold
        ? "Out of Stock"
        : product.state === "prebook"
          ? "In Stock · Pre-book open"
          : "In Stock";
      if (textNode) textNode.textContent = " " + label;
    }
  }
  radios.forEach((r) => r.addEventListener("change", syncVariant));
  syncVariant();

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const checked = radios.find((r) => r.checked);
    const variant = checked && product.variants.find(({ id }) => id === checked.value);
    if (!variant || variant.stock === 0 || product.state === "sold-out") {
      if (feedbackEl) feedbackEl.textContent = "This pack is currently sold out.";
      return;
    }
    const windowSelect = form.elements.window;
    const chosenWindow = windowSelect ? windowSelect.value : "";
    if (windowSelect && !chosenWindow) {
      if (feedbackEl) feedbackEl.textContent = "Please choose a delivery window first.";
      windowSelect.focus();
      return;
    }
    if (feedbackEl) feedbackEl.textContent = "";
    const existing = cart
      .filter((row) => row.id === product.id && row.variant === variant.id)
      .reduce((sum, row) => sum + row.quantity, 0);
    if (existing + 1 > variant.stock) {
      toast("You have reached the sample stock limit.");
      return;
    }
    cart = normalize(data, [
      ...cart,
      { id: product.id, variant: variant.id, window: chosenWindow, quantity: 1 },
    ]);
    persist();
    openDialog("cart-drawer");
  });
});

const productArea = node("[data-product]");
if (productArea) {
  const product = data.products.find(
    ({ id }) => id === productArea.dataset.product,
  );
  const form = node("#purchase");
  const { variant: selection, quantity } = form.elements;
  const selected = () =>
    product.variants.find(({ id }) => id === selection.value);
  const unavailable = () =>
    selected().stock === 0 || product.state === "sold-out";
  function showVariant() {
    const variant = selected();
    const sold = unavailable();
    quantity.max = variant.stock;
    quantity.value = String(
      Math.max(1, Math.min(Number(quantity.value), variant.stock)),
    );
    quantity.disabled = sold;
    node("[data-product-quantity]").hidden = sold;
    const window = node("[data-window]");
    if (window) {
      window.hidden = sold;
      form.elements.window.disabled = sold;
    }
    nodes("[data-variant-price]").forEach((el) => {
      el.textContent = money(variant.price);
    });
    nodes("[data-variant-label]").forEach((el) => {
      el.textContent = variant.label;
    });
    nodes("[data-purchase]").forEach((el) => {
      el.hidden = sold;
    });
    nodes("[data-notify]").forEach((el) => {
      el.hidden = !sold;
    });
    const status = node("[data-product-status]");
    status.dataset.state = sold ? "sold-out" : product.state;
    status.textContent = sold
      ? "Sold out"
      : product.state === "prebook"
        ? "Open for pre-booking"
        : "In stock";
  }
  selection.addEventListener("change", showVariant);
  nodes("[data-step]").forEach((button) =>
    button.addEventListener("click", () => {
      quantity.value = String(
        Math.max(
          1,
          Math.min(
            selected().stock,
            Number(quantity.value) + Number(button.dataset.step),
          ),
        ),
      );
    }),
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (unavailable()) return;
    const item = {
      id: product.id,
      variant: selection.value,
      window: form.elements.window?.value || "",
      quantity: Number(quantity.value),
    };
    const existing = cart
      .filter(
        (current) => current.id === item.id && current.variant === item.variant,
      )
      .reduce((sum, row) => sum + row.quantity, 0);
    if (existing + item.quantity > selected().stock) {
      toast("You have reached the sample stock limit.");
      return;
    }
    cart = normalize(data, [...cart, item]);
    persist();
    openDialog("cart-drawer");
  });
  let index = 0;
  const gallery = node(".gallery-main");
  const thumbnails = nodes("[data-gallery]");
  function showPhoto(next) {
    index = (next + product.images.length) % product.images.length;
    for (const img of [node("img", gallery), node("#gallery-zoom img")]) {
      img.src = photo(product.images[index], 800);
      img.srcset = [480, 800, 1200]
        .map((width) => photo(product.images[index], width) + " " + width + "w")
        .join(", ");
      img.alt = product.name + " · photograph " + (index + 1);
    }
    thumbnails.forEach((button, n) => {
      button.ariaPressed = String(n === index);
    });
  }
  thumbnails.forEach((button, n) =>
    button.addEventListener("click", () => showPhoto(n)),
  );
  let touchStart = 0;
  gallery.addEventListener(
    "touchstart",
    (event) => {
      touchStart = event.touches[0].clientX;
    },
    { passive: true },
  );
  gallery.addEventListener(
    "touchend",
    (event) => {
      const delta = event.changedTouches[0].clientX - touchStart;
      if (Math.abs(delta) > 34) showPhoto(index + (delta < 0 ? 1 : -1));
    },
    { passive: true },
  );
  for (const container of [node(".product-gallery"), node("#gallery-zoom")]) {
    container.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      showPhoto(index + (event.key === "ArrowRight" ? 1 : -1));
    });
  }
  showVariant();
}
nodes("[data-pin-form]").forEach((form) =>
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const error = serviceability(data, form.elements.pin.value);
    feedback(
      form,
      error || "Sample delivery is available for this PIN.",
      Boolean(error),
    );
  }),
);

nodes("[data-mock]").forEach((form) =>
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const status = ["subscribe", "notify"].includes(form.dataset.mock)
      ? "Demo signup complete. No email was sent."
      : "Demo enquiry recorded for this preview. Your details were not sent.";
    form.reset();
    feedback(form, status);
  }),
);

const checkout = node("#checkout-form");
if (checkout) {
  node("[data-fill]").addEventListener("click", () => {
    const values = {
      name: "Preview Customer",
      email: DEMO_EMAIL,
      phone: "9000000000",
      pin: "400001",
      address: "42 Example Lane",
      city: "Mumbai",
      region: "Maharashtra",
    };
    for (const [field, value] of Object.entries(values))
      checkout.elements[field].value = value;
  });
  checkout.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!cart.length) {
      feedback(checkout, "Add an item before continuing.", true);
      return;
    }
    const error = serviceability(data, checkout.elements.pin.value);
    if (error) {
      feedback(checkout, error, true);
      checkout.elements.pin.focus();
      return;
    }
    const order = {
      id: "KO-LOCAL-" + Date.now().toString(36).toUpperCase(),
      count: cart.reduce((sum, row) => sum + row.quantity, 0),
      total: summary().total,
      status: STATES[0],
    };
    save(ORDER, order);
    cart = [];
    coupon = "";
    persist();
    location.assign(url("order-confirmation/"));
  });
}
function storedOrder() {
  const order = read(ORDER, null);
  return order &&
    /^KO-LOCAL-[A-Z0-9]+$/.test(order.id) &&
    Number.isFinite(order.total) &&
    Number.isInteger(order.count)
    ? order
    : null;
}
const confirmation = node("[data-confirmation]");
if (confirmation) {
  const order = storedOrder();
  confirmation.innerHTML = order
    ? '<p class="preview-note">Demo order <strong>' +
      esc(order.id) +
      '</strong>. No payment or shipment was created.</p><dl class="totals"><div><dt>Items</dt><dd>' +
      order.count +
      "</dd></div><div><dt>Sample total</dt><dd>" +
      money(order.total) +
      "</dd></div></dl><p>Use <strong>" +
      DEMO_EMAIL +
      "</strong> with this ID to try tracking.</p>"
    : "<p>No simulated order is saved in this browser.</p>";
}

const tracking = node("#tracking-form");
if (tracking) {
  tracking.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = tracking.elements.order.value.trim().toUpperCase();
    const email = tracking.elements.email.value.trim().toLowerCase();
    const demoIndex = /^KO-DEMO-00[1-5]$/.test(input)
      ? Number(input.at(-1)) - 1
      : -1;
    const local = storedOrder();
    const stage = local?.id === input ? 0 : demoIndex;
    const output = node("[data-tracking-result]");
    if (email !== DEMO_EMAIL || stage < 0) {
      output.replaceChildren();
      feedback(
        tracking,
        "No matching demo order. Check the ID and use demo@example.test.",
        true,
      );
      return;
    }
    feedback(tracking, "");
    output.innerHTML =
      "<h2>" +
      esc(input) +
      "</h2><p><strong>" +
      STATES[stage] +
      '</strong> · Sample order</p><p>Estimated delivery · To be confirmed</p><ol class="timeline">' +
      STATES.map(
        (state, i) =>
          "<li" +
          (i === stage ? ' aria-current="step"' : "") +
          ">" +
          state +
          "</li>",
      ).join("") +
      '</ol><a class="text-link" href="' +
      url("contact/") +
      '">Get support</a>';
  });
}
