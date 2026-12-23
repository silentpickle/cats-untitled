import { element } from "./dom";

const FAILED = "The house didn't load. Check your connection and reload the page.";

function menu(): HTMLElement {
  return element("select", HTMLElement);
}

/** The menu shows as "getting ready" straight from index.html; this opens it for picking a cat. */
export function menuReady(): void {
  menu().classList.remove("loading");
  element("select-status", HTMLElement).textContent = "";
  for (const button of menu().querySelectorAll("button")) {
    button.disabled = false;
  }
}

/** Something the house needs could not be loaded, so stop saying it is on its way. */
export function menuFailed(): void {
  menu().classList.remove("loading");
  element("select-status", HTMLElement).textContent = FAILED;
}
