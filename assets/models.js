// Keep all comparison panels readable without JavaScript.
(() => {
  const label = document.querySelector("#chooser");
  const select = label.querySelector("select");
  const panels = [...document.querySelectorAll("#studies .plot")];
  function display(id) {
    select.value = id;
    for (const panel of panels) panel.hidden = panel.id !== id;
  }
  function fromLink() {
    const target = panels.find(p => "#" + p.id === location.hash);
    if (target) {
      display(target.id);
      label.scrollIntoView();
    } else if (!location.hash) display(panels[0].id);
  }
  for(const button of document.querySelectorAll("[data-copy]")) {
    if (!navigator.clipboard?.writeText) continue;
    button.hidden=false;
    button.addEventListener("click",async () => {
      const status=button.parentElement.querySelector('[role="status"]');
      try {
        await navigator.clipboard.writeText(new URL("/models.html#"+button.dataset.copy,location.origin).href);
        status.textContent="Link copied";
      } catch {
        status.textContent="Use the chart link to copy its address.";
      }
    });
  }
  label.hidden = false;
  display(panels[0].id);
  fromLink();
  select.addEventListener("change", () => {
    display(select.value);
    history.replaceState(null, "", "#" + select.value);
  });
  window.addEventListener("hashchange", fromLink);
})();
