// Injected into the page the user is on, only when they press "Use this page" in the side panel,
// on a site they allowed (F45). It reads the page's address, title, visible text and visible form
// fields, and marks each field with a number. When the page is an application form, it fills the
// marked fields the app answered (F77): only empty ones, and it presses no button and sends
// nothing. The side panel gets what it returns.
//
// A classic script, not a module, because Chrome injects it that way: it puts its functions on
// globalThis.resumeManagerPage, in the extension's own isolated world. The decisions are pure
// functions over plain data, tested with Vitest; the code that touches the page stays thin.

(() => {
  /** The attribute holding each field's number. */
  const MARK = "data-resume-manager-field";
  /** Input types that are never described or filled: hidden traps, secrets, files and buttons. */
  const SKIPPED_TYPES = new Set(["hidden", "password", "file", "submit", "button", "reset", "image"]);
  const MAX_LABEL = 1000;

  /**
   * The page's text with its blank lines and trailing spaces tidied.
   * @param {string | null | undefined} text
   */
  function tidyText(text) {
    return (text ?? "")
      .replace(/\r\n?/g, "\n")
      .replace(/[ \t ]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  /**
   * The text to keep: the main area's when it has any, otherwise the whole page's (F45).
   * @param {string | null | undefined} main
   * @param {string | null | undefined} body
   */
  function pickText(main, body) {
    return tidyText(main) || tidyText(body);
  }

  /**
   * What kind of field an element is, or null when it is never described.
   * @param {{ tag: string, type?: string, role?: string | null, hasPopup?: string | null }} element
   * @returns {"text" | "textarea" | "select" | "radio" | "checkbox" | "custom-select" | null}
   */
  function fieldKind({ tag, type, role, hasPopup }) {
    const name = tag.toLowerCase();
    if (name === "select") return "select";
    // A list opened by a click is a custom drop-down, even when it is an input (F77 lists it).
    if (role === "combobox" || hasPopup === "listbox") return "custom-select";
    if (name === "textarea") return "textarea";
    if (name !== "input") return null;
    const kind = (type ?? "text").toLowerCase();
    if (SKIPPED_TYPES.has(kind)) return null;
    if (kind === "radio" || kind === "checkbox") return kind;
    return "text";
  }

  /**
   * The first label that says something, on one line.
   * @param {(string | null | undefined)[]} candidates
   */
  function firstLabel(candidates) {
    for (const candidate of candidates) {
      const text = (candidate ?? "").replace(/\s+/g, " ").trim();
      if (text) return text.slice(0, MAX_LABEL);
    }
    return "";
  }

  /**
   * Merges the radio buttons of one group into one field whose options are their labels, in the
   * page's order. Answers the fields and, for each raw field, the number of the field it became.
   * @param {Array<{ kind: string, group?: string, label: string, groupLabel?: string, required: boolean, filled: boolean, inputType?: string, help?: string, options?: string[] }>} raws
   */
  function groupRadios(raws) {
    /** @type {any[]} */
    const fields = [];
    /** @type {number[]} */
    const idOf = [];
    /** @type {Map<string, any>} */
    const groups = new Map();
    for (const raw of raws) {
      if (raw.kind === "radio" && raw.group) {
        const group = groups.get(raw.group);
        if (group) {
          group.options.push(raw.label);
          group.required ||= raw.required;
          group.filled ||= raw.filled;
          idOf.push(group.id);
          continue;
        }
        const field = { id: fields.length, kind: "radio", label: raw.groupLabel || raw.label, required: raw.required, options: [raw.label], filled: raw.filled };
        if (raw.help) field.help = raw.help;
        groups.set(raw.group, field);
        fields.push(field);
        idOf.push(field.id);
        continue;
      }
      const field = { id: fields.length, ...raw };
      delete field.group;
      delete field.groupLabel;
      fields.push(field);
      idOf.push(field.id);
    }
    return { fields, idOf };
  }

  /**
   * Where a choice is among a radio group's labels, whatever the case and spaces, or -1.
   * @param {string[]} labels
   * @param {string} value
   */
  function choiceIndex(labels, value) {
    const wanted = String(value).trim().toLowerCase();
    return labels.findIndex((label) => label.trim().toLowerCase() === wanted);
  }

  // ----- The page itself (not unit-tested; kept thin) -----

  /** @param {Element} element */
  function shows(element) {
    if (typeof element.checkVisibility === "function" && !element.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true })) return false;
    const box = element.getBoundingClientRect();
    if (box.width === 0 && box.height === 0) return false;
    // Placed far outside the page: a trap for robots, not a field for people.
    return box.right + window.scrollX > 0 && box.bottom + window.scrollY > 0;
  }

  /** @param {Element} element */
  function visible(element) {
    if (element.closest("[aria-hidden='true'], [inert]")) return false;
    if (shows(element)) return true;
    // A styled radio button or checkbox often hides its input and shows its label.
    const labels = "labels" in element && element.labels ? [...element.labels] : [];
    return labels.some(shows);
  }

  /** @param {string | null} ids */
  function textOfIds(ids) {
    return (ids ?? "")
      .split(/\s+/)
      .map((id) => (id ? document.getElementById(id)?.textContent ?? "" : ""))
      .join(" ");
  }

  /** @param {any} element */
  function labelOf(element) {
    const labels = element.labels ? [...element.labels].map((label) => label.innerText).join(" ") : "";
    const previous = element.previousElementSibling;
    return firstLabel([
      labels,
      textOfIds(element.getAttribute("aria-labelledby")),
      element.getAttribute("aria-label"),
      element.getAttribute("placeholder"),
      element.getAttribute("title"),
      previous && !previous.matches("input, select, textarea") ? previous.innerText : "",
    ]);
  }

  /** @param {Element} element */
  function groupLabelOf(element) {
    const fieldset = element.closest("fieldset");
    const group = element.closest("[role='radiogroup']");
    return firstLabel([
      fieldset?.querySelector("legend")?.innerText,
      group ? textOfIds(group.getAttribute("aria-labelledby")) : "",
      group?.getAttribute("aria-label"),
    ]);
  }

  /** @param {any} element */
  function isFilled(element, kind) {
    if (kind === "checkbox") return element.checked === true;
    if (kind === "radio") return element.checked === true;
    if (kind === "custom-select") return (element.value ?? element.innerText ?? "").trim() !== "";
    return (element.value ?? "").trim() !== "";
  }

  function read() {
    for (const marked of document.querySelectorAll(`[${MARK}]`)) marked.removeAttribute(MARK);
    /** @type {any[]} */
    const raws = [];
    /** @type {Element[]} */
    const elements = [];
    for (const element of document.querySelectorAll("input, textarea, select, [role='combobox'], [aria-haspopup='listbox']")) {
      const kind = fieldKind({ tag: element.tagName, type: element.getAttribute("type") ?? undefined, role: element.getAttribute("role"), hasPopup: element.getAttribute("aria-haspopup") });
      if (!kind) continue;
      // The input inside a custom drop-down belongs to it.
      if (elements.some((outer) => outer.contains(element))) continue;
      const any = /** @type {any} */ (element);
      if (any.disabled || any.readOnly || !visible(element)) continue;
      const raw = {
        kind,
        label: labelOf(any),
        required: any.required === true || element.getAttribute("aria-required") === "true",
        filled: isFilled(any, kind),
      };
      if (kind === "text") raw.inputType = (element.getAttribute("type") ?? "text").toLowerCase();
      const help = firstLabel([textOfIds(element.getAttribute("aria-describedby"))]);
      if (help) raw.help = help;
      if (kind === "select") raw.options = [...any.options].map((option) => firstLabel([option.text])).filter(Boolean);
      if (kind === "radio" && any.name) {
        raw.group = `${any.form ? [...document.forms].indexOf(any.form) : -1}:${any.name}`;
        raw.groupLabel = groupLabelOf(element);
      }
      raws.push(raw);
      elements.push(element);
    }
    const { fields, idOf } = groupRadios(raws);
    elements.forEach((element, at) => element.setAttribute(MARK, String(idOf[at])));
    const main = document.querySelector("main, [role='main']");
    // Frames the page shows, which may hold a form from another site (F77).
    const frames = [...document.querySelectorAll("iframe")].filter(shows).map((frame) => {
      const box = frame.getBoundingClientRect();
      return { src: frame.src, width: box.width, height: box.height };
    });
    return {
      url: location.href,
      title: document.title,
      text: pickText(main ? /** @type {HTMLElement} */ (main).innerText : "", document.body?.innerText),
      fields,
      frames,
    };
  }

  /**
   * Sets a text field's or drop-down's value the way typing does, so the page's own scripts
   * (React and the like) see it: through the element's native setter, then input and change events.
   * @param {any} element
   * @param {string} value
   */
  function setValue(element, value) {
    const prototype =
      element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
    if (setter) setter.call(element, value);
    else element.value = value;
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /**
   * Puts the app's answers into the fields `read` marked (F77). A field that got a value since is
   * left alone. A radio button or checkbox is changed through its own click, which is how pages
   * see it: it is an input, not one of the page's buttons. Answers what happened to each.
   * @param {Array<{ field: number, kind: string, value: string | boolean }>} items
   * @returns {Array<{ field: number, status: "filled" | "left" | "missing" }>}
   */
  function fill(items) {
    return items.map(({ field, kind, value }) => {
      /** @type {any[]} */
      const elements = [...document.querySelectorAll(`[${MARK}="${field}"]`)];
      if (elements.length === 0) return { field, status: "missing" };
      if (kind === "radio") {
        if (elements.some((element) => element.checked)) return { field, status: "left" };
        const at = choiceIndex(elements.map(labelOf), String(value));
        if (at === -1) return { field, status: "missing" };
        elements[at].click();
        return { field, status: "filled" };
      }
      const element = elements[0];
      if (kind === "checkbox") {
        if (element.checked) return { field, status: "left" };
        if (value === true) element.click();
        return { field, status: "filled" };
      }
      if (isFilled(element, kind)) return { field, status: "left" };
      if (kind === "select") {
        const option = [...element.options].find((choice) => choiceIndex([firstLabel([choice.text])], String(value)) === 0);
        if (!option) return { field, status: "missing" };
        setValue(element, option.value);
        return { field, status: "filled" };
      }
      setValue(element, String(value));
      return { field, status: "filled" };
    });
  }

  globalThis.resumeManagerPage = { tidyText, pickText, fieldKind, firstLabel, groupRadios, choiceIndex, read, fill };
})();
