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
  label.hidden = false;
  display(panels[0].id);
  fromLink();
  select.addEventListener("change", () => {
    display(select.value);
    history.replaceState(null, "", "#" + select.value);
  });
  window.addEventListener("hashchange", fromLink);
})();
