// The index's filters. Within a filter, any checked value matches; an entry
// shows when it matches every filter that has one. The choice is kept in the
// address (?type=game&platform=ios,web), so it can be shared and the browser's
// back button returns to it from an entry.
(() => {
  const form = document.querySelector(".index-filters");
  const cards = [...document.querySelectorAll(".entry-card")];
  const groups = [...document.querySelectorAll(".entry-group")];
  const toggle = form.querySelector(".index-filters__toggle");
  const shownCount = form.querySelector(".index-filters__shown");
  const clear = form.querySelector(".index-filters__clear");
  const empty = document.querySelector(".index-empty");
  const inputs = [...form.querySelectorAll("input")];
  const names = [...new Set(inputs.map((input) => input.name))];
  const values = new Map(cards.map((card) => [card, Object.fromEntries(names.map((name) => [name, card.dataset[name].split(" ")]))]));

  const chosen = () =>
    Object.fromEntries(names.map((name) => [name, inputs.filter((i) => i.name === name && i.checked).map((i) => i.value)]));
  const matches = (card, choice, except) =>
    names.every((name) => name === except || !choice[name].length || choice[name].some((v) => values.get(card)[name].includes(v)));

  function apply() {
    const choice = chosen();
    let shown = 0;
    for (const card of cards) {
      card.hidden = !matches(card, choice);
      if (!card.hidden) shown += 1;
    }
    for (const group of groups) {
      const count = group.querySelectorAll(".entry-card:not([hidden])").length;
      const label = group.querySelector(".entry-group__count");
      group.hidden = !count;
      if (label) label.textContent = count;
    }
    // Each count is what the value would show given the other filters.
    for (const input of inputs) {
      const count = cards.filter((card) => matches(card, choice, input.name) && values.get(card)[input.name].includes(input.value)).length;
      const label = input.closest("label").querySelector(".index-filter__count");
      label.textContent = count;
      label.classList.toggle("index-filter__count--none", !count);
      input.disabled = !count && !input.checked;
    }
    const active = inputs.filter((input) => input.checked).length;
    shownCount.textContent = shown;
    toggle.textContent = active ? `Filters (${active})` : "Filters";
    clear.disabled = !active;
    empty.hidden = shown > 0;
  }

  function read() {
    const params = new URLSearchParams(location.search);
    for (const input of inputs) input.checked = (params.get(input.name) || "").split(",").includes(input.value);
    apply();
  }

  function write() {
    const params = new URLSearchParams(location.search);
    for (const [name, list] of Object.entries(chosen())) {
      if (list.length) params.set(name, list.join(","));
      else params.delete(name);
    }
    const query = params.toString().replace(/%2C/g, ",");
    history.replaceState(history.state, "", location.pathname + (query ? `?${query}` : "") + location.hash);
  }

  form.addEventListener("change", () => { apply(); write(); });
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("reset", (event) => {
    event.preventDefault();
    for (const input of inputs) input.checked = false;
    apply();
    write();
  });
  toggle.addEventListener("click", () => {
    toggle.setAttribute("aria-expanded", String(toggle.getAttribute("aria-expanded") !== "true"));
  });
  addEventListener("popstate", read);
  read();
})();
