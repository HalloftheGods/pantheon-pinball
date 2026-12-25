/** Focuses an element when it appears. The autofocus attribute only works on first page load. */
export const vFocus = { mounted: (element: HTMLElement): void => element.focus({ preventScroll: true }) };
