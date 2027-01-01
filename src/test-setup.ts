import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
afterEach(cleanup);

// jsdom does not implement pointer capture or image loading used by Radix controls.
window.PointerEvent = MouseEvent as typeof PointerEvent;
HTMLElement.prototype.hasPointerCapture = () => false;
HTMLElement.prototype.setPointerCapture = () => {};
HTMLElement.prototype.releasePointerCapture = () => {};
HTMLElement.prototype.scrollIntoView = () => {};
Element.prototype.scrollTo = () => {};
window.scrollTo = () => {};
Object.defineProperty(window.Image.prototype, 'src', {
  set(value: string) { this.setAttribute('src', value); queueMicrotask(() => this.onload?.(new Event('load'))); },
  get() { return this.getAttribute('src'); },
});
Object.defineProperty(window.Image.prototype, 'complete', { get: () => true });
Object.defineProperty(window.Image.prototype, 'naturalWidth', { get: () => 100 });
