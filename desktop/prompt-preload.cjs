const { ipcRenderer } = require("electron");

window.addEventListener("DOMContentLoaded", async () => {
  const options = await ipcRenderer.invoke("studiocad:prompt-options");
  if (!options) return;
  const field = document.querySelector("#value");
  document.querySelector("#question").textContent = options.message;
  field.value = options.initialValue;
  field.focus();
  field.select();
  document.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    ipcRenderer.send("studiocad:prompt-result", field.value);
  });
  document.querySelector("#cancel").addEventListener("click", () => {
    ipcRenderer.send("studiocad:prompt-result", null);
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") ipcRenderer.send("studiocad:prompt-result", null);
  });
});
