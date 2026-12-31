// The page's elements, each looked up once.
const found = new Map<string, HTMLElement>();

const byId = <Found extends HTMLElement>(
  id: string,
  kind: new () => Found,
): Found => {
  const element = found.get(id) ?? document.querySelector(`#${id}`);
  if (!(element instanceof kind)) {
    throw new Error(`The page has no ${kind.name} called "${id}".`);
  }
  found.set(id, element);
  return element;
};

export const element = (id: string) => byId(id, HTMLElement);
export const buttonOf = (id: string) => byId(id, HTMLButtonElement);
export const inputOf = (id: string) => byId(id, HTMLInputElement);
export const canvasOf = (id: string) => byId(id, HTMLCanvasElement);
export const dialogOf = (id: string) => byId(id, HTMLDialogElement);
export const selectOf = (id: string) => byId(id, HTMLSelectElement);

// Touches the page only when the text has changed.
export const write = (target: Element, text: string) => {
  if (target.textContent !== text) {
    target.textContent = text;
  }
};
export const put = (id: string, text: string) => write(element(id), text);

export const make = <Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  ...children: ReadonlyArray<Node | string>
) => {
  const made = document.createElement(tag);
  made.append(...children);
  return made;
};

export const RELEASES = ['pointerup', 'pointerleave', 'pointercancel'] as const;
