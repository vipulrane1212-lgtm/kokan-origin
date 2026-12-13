const one = (s, root = document) => root.querySelector(s);
const all = (s, root = document) => [...root.querySelectorAll(s)];
const csrf = one("#csrf input").value;
const bag = one("#bag"),
  body = one("#bag-content");
const eventLog = (kind, item = "") => {
  if (!kind || navigator.doNotTrack === "1" || navigator.globalPrivacyControl)
    return;
  navigator.sendBeacon?.(
    "/events/",
    new URLSearchParams({ csrfmiddlewaretoken: csrf, kind, item }),
  );
};
all("[data-view]").forEach((el) => eventLog(el.dataset.view));
let timer;
function toast(text) {
  const el = one("#toast");
  el.textContent = text;
  el.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (el.hidden = true), 4300);
}
if (one(".notices")) setTimeout(() => one(".notices")?.remove(), 6500);
function openDialog(id) {
  const d = document.getElementById(id);
  if (id === "filters") d.append(one(".filters"));
  if (id === "zoom") {
    one("#zoom img").src = one("#main-photo").src;
    one("#zoom img").classList.remove("large");
  }
  d.showModal();
}
all("dialog").forEach((d) => {
  d.addEventListener("click", (e) => {
    if (e.target !== d) return;
    const b = d.getBoundingClientRect();
    if (
      e.clientX < b.left ||
      e.clientX > b.right ||
      e.clientY < b.top ||
      e.clientY > b.bottom
    )
      d.close();
  });
  d.addEventListener("close", () => {
    if (d.id === "filters") one("#filter-slot").append(one(".filters"));
  });
});
let busy = false;
async function drawer(form, submitter) {
  if (busy) return;
  busy = true;
  const payload = form && new FormData(form, submitter);
  if (submitter) submitter.disabled = true;
  try {
    const res = await fetch("/cart/", {
      method: form ? "POST" : "GET",
      headers: { "X-Drawer": "1" },
      body: payload,
    });
    const data = await res.json();
    if (!res.ok) throw Error(data.error || "Check your bag again.");
    const focus = submitter?.ariaLabel;
    body.innerHTML = data.html;
    all("[data-count]").forEach((el) => {
      el.textContent = data.count;
      el.parentElement.ariaLabel = "Shopping bag, " + data.count + " items";
    });
    if (!bag.open) bag.showModal();
    else
      (
        all("button", bag).find((el) => el.ariaLabel === focus) ||
        one("[data-close]", bag)
      ).focus({ preventScroll: true });
    if (form)
      eventLog(
        form.classList.contains("add")
          ? "add_to_cart"
          : payload.get("quantity") === "0"
            ? "remove_from_cart"
            : "",
      );
  } catch (ex) {
    const msg =
      ex.message?.length < 130
        ? ex.message
        : "Please reload your bag and try again.";
    if (bag.open) {
      const p = document.createElement("p");
      p.className = "error";
      p.role = "alert";
      p.textContent = msg;
      body.prepend(p);
    } else toast(msg);
  } finally {
    if (submitter) submitter.disabled = false;
    busy = false;
  }
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("button,a");
  if (!el) return;
  const d = el.dataset;
  if (d.event) eventLog(d.event);
  if (d.open) openDialog(d.open);
  if (d.close !== undefined) el.closest("dialog").close();
  if (d.cart !== undefined && location.pathname != "/cart/") {
    e.preventDefault();
    drawer();
  }
  if (d.step) {
    const input = one("input", el.parentElement);
    input.value = Math.max(
      1,
      Math.min(50, Number(input.value) + Number(d.step)),
    );
  }
  if (d.thumb !== undefined) one("#main-photo").src = one("img", el).src;
});
all("[data-picker]").forEach((el) =>
  el.addEventListener("change", () => {
    const root = el.closest("[data-product]"),
      v = el.selectedOptions?.[0] || el;
    const { stock, price, dispatch, sku, img, mrp } = v.dataset;
    const available = Number(stock) > 0;
    all("[data-price-text]", root).forEach((n) => (n.textContent = price));
    one("[data-unavailable]", root).hidden = available;
    eventLog("variant", sku);
    if (root.classList.contains("card")) {
      one("[value=add]", root).hidden = !available;
      all("a", root).forEach((a) => (a.search = "?pack=" + sku));
      const tag = one(".tag", root);
      if (tag) tag.hidden = !available;
    } else {
      one(".purchase", root).hidden = !available;
      one("[data-stock-text]", root).textContent = available
        ? (one("#purchase").dataset.preorder ? "Pre-order" : "In stock") +
          (dispatch ? " · " + dispatch : "")
        : "Unavailable";
      one("[data-mrp]", root).textContent = mrp ? "MRP " + mrp : "";
      one("#main-photo").src = img;
      one(".pin-result").textContent = "";
      history.replaceState(null, "", "?pack=" + sku);
    }
  }),
);
document.addEventListener("submit", async (e) => {
  const f = e.target;
  if (f.dataset.event) eventLog(f.dataset.event);
  if (
    (f.matches(".add") && e.submitter?.value !== "buy") ||
    f.matches("#bag .edit-bag")
  ) {
    e.preventDefault();
    drawer(f, e.submitter);
  }
  if (f.matches(".pin")) {
    e.preventDefault();
    const out = one(".pin-result"),
      id = one("[name=variant]:checked").value;
    out.textContent = "Checking…";
    try {
      const resp = await fetch(
        "/pin/?" + new URLSearchParams({ id, pin: f.elements.pin.value }),
      );
      const data = await resp.json();
      if (id === one("[name=variant]:checked").value)
        out.textContent = data.message;
      eventLog("pin_check", data.ok ? "yes" : "no");
    } catch {
      out.textContent = "Delivery check failed. Please retry.";
    }
  }
});
one("#saved")?.addEventListener("change", (e) => {
  for (const [name, value] of Object.entries(
    e.target.selectedOptions[0].dataset,
  ))
    one("#checkout").elements[name].value = value;
});
one("#checkout")?.addEventListener("input", (e) => {
  if (one("#quote") && !["method", "save"].includes(e.target.name)) {
    one("#quote").hidden = true;
    one("[value=quote]").classList.remove("outline");
  }
});
if (one("#quote") && matchMedia("(max-width:700px)").matches)
  one("#quote").scrollIntoView();
one("#zoom img")?.addEventListener("click", (e) =>
  e.target.classList.toggle("large"),
);
let touch;
one(".zoom")?.addEventListener(
  "touchstart",
  (e) => (touch = e.touches[0].clientX),
  { passive: true },
);
one(".zoom")?.addEventListener(
  "touchend",
  (e) => {
    if (Math.abs(touch - e.changedTouches[0].clientX) > 45)
      all("[data-thumb]")
        .find((b) => one("img", b).src !== one("#main-photo").src)
        ?.click();
  },
  { passive: true },
);
one("#razor")?.addEventListener("click", (e) => {
  if (!window.Razorpay)
    return toast("Payment service unavailable. Please return to your order.");
  new Razorpay({
    key: e.target.dataset.key,
    order_id: e.target.dataset.id,
    handler: (data) => {
      const form = one("#payment");
      for (const name of ["razorpay_payment_id", "razorpay_signature"]) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = data[name];
        form.append(input);
      }
      form.submit();
    },
  }).open();
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
const harvest = one("[data-harvest]");
if (harvest) {
  const controls = one(".harvest-switch", harvest);
  const switches = all("[data-collection-switch]", controls);
  const slides = all("[data-collection]", harvest);
  controls.hidden = false;
  controls.addEventListener("click", (e) => {
    const selected = e.target.closest("[data-collection-switch]");
    if (!selected || selected.ariaPressed === "true") return;
    const kind = selected.dataset.collectionSwitch;
    const next = slides.find((slide) => slide.dataset.collection === kind);
    const photo = one("img", next);
    if (photo.dataset.srcset) {
      const source = one("source[data-srcset]", next);
      if (source) {
        source.srcset = source.dataset.srcset;
        delete source.dataset.srcset;
      }
      photo.srcset = photo.dataset.srcset;
      photo.src = photo.dataset.src;
      delete photo.dataset.srcset;
      delete photo.dataset.src;
    }
    for (const slide of slides) {
      slide.hidden = slide !== next;
      slide.toggleAttribute("data-enter", slide === next);
    }
    for (const button of switches) {
      button.ariaPressed = String(button === selected);
    }
    harvest.dataset.active = kind;
    eventLog("campaign", kind);
  });
}
(() => {
  const footer = one("footer[data-footer]");
  if (!footer) return;
  const accs = all("[data-footer-acc]", footer);
  const mq = matchMedia("(max-width: 767px)");
  const syncAcc = (mobile) => {
    accs.forEach((d) => {
      d.open = !mobile;
    });
  };
  syncAcc(mq.matches);
  mq.addEventListener("change", (e) => syncAcc(e.matches));

  const toggle = one("[data-motion-toggle]", footer);
  const constrained =
    (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) ||
    navigator.connection?.saveData;
  const setPaused = (paused) => {
    footer.dataset.paused = paused ? "true" : "false";
    if (toggle) {
      toggle.setAttribute("aria-pressed", String(paused));
      toggle.textContent = paused ? "Resume motion" : "Pause motion";
    }
  };
  if (constrained) setPaused(true);
  toggle?.addEventListener("click", () =>
    setPaused(footer.dataset.paused !== "true"),
  );
  document.addEventListener("visibilitychange", () => {
    footer.dataset.offscreen = document.hidden ? "true" : "false";
  });
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) footer.dataset.visible = "true";
          footer.dataset.offscreen =
            entry.isIntersecting && !document.hidden ? "false" : "true";
        }
      },
      { rootMargin: "140px 0px" },
    );
    io.observe(footer);
  } else {
    footer.dataset.visible = "true";
  }
})();
(() => {
  const pageRoot = one(".story-page, .wholesale-page");
  if (!pageRoot) return;
  const reveals = all("[data-reveal]", pageRoot);
  if (
    "IntersectionObserver" in window &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    const vh = window.innerHeight || 900;
    reveals.forEach((el) => {
      if (el.getBoundingClientRect().top < vh * 0.92) {
        el.dataset.revealed = "true";
      }
    });
    document.documentElement.classList.add("js-story");
    const ro = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.dataset.revealed = "true";
            ro.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -30px 0px" },
    );
    reveals.forEach((el) => {
      if (el.dataset.revealed !== "true") ro.observe(el);
    });
  } else {
    reveals.forEach((el) => (el.dataset.revealed = "true"));
  }

  const tabs = all("[data-story-step]", pageRoot);
  const panels = all("[data-story-panel]", pageRoot);
  const activate = (idx) => {
    const target = tabs[idx];
    if (!target) return;
    const step = target.dataset.storyStep;
    tabs.forEach((t, i) => {
      const active = i === idx;
      t.classList.toggle("is-active", active);
      t.setAttribute("aria-selected", String(active));
      t.tabIndex = active ? 0 : -1;
    });
    panels.forEach((p) => {
      p.hidden = p.dataset.storyPanel !== step;
    });
  };
  tabs.forEach((tab, idx) => {
    tab.addEventListener("click", () => activate(idx));
    tab.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        const next = (idx + 1) % tabs.length;
        activate(next);
        tabs[next].focus();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        const prev = (idx - 1 + tabs.length) % tabs.length;
        activate(prev);
        tabs[prev].focus();
      }
    });
  });
})();
(() => {
  const ws = one("[data-wholesale]");
  if (!ws) return;
  const stage = one(".wholesale-visual-stage", ws);
  const tipOut = one("[data-preset-tip-out]", ws);
  const presets = all("[data-wholesale-preset]", ws);
  const productsInput = one("#id_products", ws);
  const form = one(".wholesale-form", ws);
  const formBox = one("[data-form-box]", ws);
  const progressBar = one("[data-progress-bar]", ws);
  const progressLabel = one("[data-progress-label]", ws);
  let lastPresetValue = "";

  const updateProgress = () => {
    if (!form || !progressBar || !progressLabel) return;
    const req = all("input[required], select[required], textarea[required]", form);
    const done = req.filter((el) => el.value.trim().length > 0).length;
    const pct = req.length ? Math.round((done / req.length) * 100) : 0;
    progressBar.style.setProperty("--progress", String(pct / 100));
    progressLabel.textContent = pct + "% complete";
  };

  presets.forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.wholesalePreset;
      presets.forEach((p) => {
        const active = p === btn;
        p.classList.toggle("is-active", active);
        p.setAttribute("aria-pressed", String(active));
      });
      if (stage) stage.dataset.activePreset = key;
      if (tipOut && btn.dataset.presetTip) tipOut.textContent = btn.dataset.presetTip;
      if (
        productsInput &&
        btn.dataset.presetText &&
        (!productsInput.value.trim() || productsInput.value === lastPresetValue)
      ) {
        productsInput.value = btn.dataset.presetText;
        lastPresetValue = btn.dataset.presetText;
        updateProgress();
      }
    });
  });

  all("[data-product-chip]", ws).forEach((chip) => {
    chip.addEventListener("click", () => {
      if (!productsInput) return;
      const item = chip.dataset.productChip;
      const parts = productsInput.value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (!parts.includes(item)) parts.push(item);
      productsInput.value = parts.join(", ");
      lastPresetValue = "";
      updateProgress();
      productsInput.focus();
    });
  });

  form?.addEventListener("input", updateProgress);
  form?.addEventListener("change", updateProgress);
  updateProgress();

  if (formBox && "IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          formBox.dataset.offscreen =
            entry.isIntersecting && !document.hidden ? "false" : "true";
        }
      },
      { rootMargin: "100px 0px" },
    );
    io.observe(formBox);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) formBox.dataset.offscreen = "true";
    });
  }
})();
(() => {
  const jPage = one("[data-journal-page]");
  if (jPage) {
    const btns = all("[data-journal-filter]", jPage);
    const cards = all("[data-journal-card]", jPage);
    const empty = one("[data-journal-empty]", jPage);
    const sentinel = one("[data-journal-sentinel]", jPage);
    const batchSize = 3;
    let activeCat =
      btns.find((b) => b.classList.contains("is-active"))?.dataset.journalFilter ||
      "all";
    let revealedCount = batchSize;

    const renderCards = () => {
      const matching = cards.filter(
        (c) => activeCat === "all" || c.dataset.category === activeCat,
      );
      cards.forEach((c) => (c.hidden = true));
      matching.slice(0, revealedCount).forEach((c) => (c.hidden = false));
      if (empty) empty.hidden = matching.length > 0;
      if (sentinel) sentinel.hidden = revealedCount >= matching.length;
    };

    const applyFilter = (cat, updateUrl) => {
      activeCat = cat;
      revealedCount = batchSize;
      btns.forEach((b) => {
        const active = b.dataset.journalFilter === cat;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-pressed", String(active));
      });
      renderCards();
      if (updateUrl) {
        const url = new URL(location.href);
        if (cat === "all") url.searchParams.delete("category");
        else url.searchParams.set("category", cat);
        history.replaceState(null, "", url);
      }
    };

    btns.forEach((btn) =>
      btn.addEventListener("click", () =>
        applyFilter(btn.dataset.journalFilter, true),
      ),
    );

    if (sentinel && "IntersectionObserver" in window) {
      renderCards();
      const io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              revealedCount += batchSize;
              renderCards();
            }
          }
        },
        { rootMargin: "160px 0px" },
      );
      io.observe(sentinel);
    }
  }

  const jArt = one("[data-journal-article]");
  if (jArt) {
    const bar = one("[data-reading-bar]");
    if (bar && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      let ticking = false;
      const updateReading = () => {
        ticking = false;
        const max = Math.max(
          1,
          document.documentElement.scrollHeight - window.innerHeight,
        );
        const ratio = Math.max(0, Math.min(1, window.scrollY / max));
        bar.style.setProperty("--reading", ratio.toFixed(4));
      };
      window.addEventListener(
        "scroll",
        () => {
          if (!ticking) {
            ticking = true;
            requestAnimationFrame(updateReading);
          }
        },
        { passive: true },
      );
      updateReading();
    }
    const shareBtn = one("[data-share-article]", jArt);
    shareBtn?.addEventListener("click", async () => {
      const title = shareBtn.dataset.title || document.title;
      const url = location.href;
      if (navigator.share) {
        try {
          await navigator.share({ title, url });
          return;
        } catch {
          // Fallback to clipboard
        }
      }
      try {
        await navigator.clipboard.writeText(url);
        toast("Story link copied to clipboard.");
      } catch {
        toast("Copy the page URL from your browser address bar.");
      }
    });
  }
})();
(() => {
  const tracks = [
    ...all(".t-marquee .t-track").map((el) => ({
      wrap: el.parentElement,
      el,
      dir: -1,
      speed: el.classList.contains("is-ltr") ? 24 : 32,
      pos: 0,
      half: 0,
      paused: false,
      inView: true,
    })),
    ...all(".journal-marquee .journal-marquee-track").map((el) => ({
      wrap: el.parentElement,
      el,
      dir: -1,
      speed: 28,
      pos: 0,
      half: 0,
      paused: false,
      inView: true,
    })),
  ];
  if (!tracks.length) return;

  const measure = () => {
    tracks.forEach((t) => {
      t.half = t.el.scrollWidth / 2;
    });
  };
  measure();
  window.addEventListener("resize", measure, { passive: true });

  tracks.forEach((t) => {
    t.wrap.addEventListener("pointerenter", () => (t.paused = true));
    t.wrap.addEventListener("pointerleave", () => (t.paused = false));
    t.wrap.addEventListener("focusin", () => (t.paused = true));
    t.wrap.addEventListener("focusout", () => (t.paused = false));
  });

  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const item = tracks.find((t) => t.wrap === e.target);
          if (item) item.inView = e.isIntersecting;
        }
      },
      { rootMargin: "120px 0px" },
    );
    tracks.forEach((t) => io.observe(t.wrap));
  }

  let last = performance.now();
  const step = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!document.hidden) {
      for (const t of tracks) {
        if (!t.inView || t.paused || !t.half) continue;
        t.pos += t.dir * t.speed * dt;
        if (t.dir < 0 && t.pos <= -t.half) t.pos += t.half;
        if (t.dir > 0 && t.pos >= 0) t.pos -= t.half;
        t.el.style.transform = `translate3d(${t.pos.toFixed(2)}px, 0, 0)`;
      }
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
})();


(() => {
  if (!location.hostname.endsWith("github.io")) return;
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cart]");
    if (btn) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (typeof toast === "function")
        toast("Static UI preview — bag & checkout require the Django server.");
    }
  }, true);
  document.addEventListener("submit", (e) => {
    const f = e.target;
    if (f.matches(".add, .pin, .join, .wholesale-form, form[method='post']")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (typeof toast === "function")
        toast("Static UI preview — form submission requires the Django server.");
    }
  }, true);
})();
