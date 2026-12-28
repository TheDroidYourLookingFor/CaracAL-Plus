"use strict";

const vm = require("node:vm");

const REPLACEABLE = ["self", "locationbar", "menubar", "personalbar", "scrollbars", "statusbar", "toolbar", "frames", "parent", "external", "length", "screen", "origin", "event"];

/** True when this Node can make a context whose global object is an ordinary one, and nobody asked for the former kind. */
const available = () => Boolean(vm.constants?.DONT_CONTEXTIFY) && process.env.CARACAL_PLAIN_GLOBAL !== "0";

/**
 * A script context with everything a jsdom window has. In a window that is made a context afterwards, every use of a global variable asks
 * the window first, which takes about half a microsecond; the game and the scripts consist of little else. Here the globals are ordinary
 * ones and the window's properties are laid over them. Null when this Node cannot do it.
 */
function plainWindow(dom) {
  if (!available()) return null;
  const { implForWrapper } = require("jsdom/lib/jsdom/living/generated/utils");
  const plain = vm.createContext(vm.constants.DONT_CONTEXTIFY);
  dom._globalProxy = dom._parent = dom._top = plain;
  implForWrapper(dom._document)._defaultView = plain;
  Object.setPrototypeOf(plain, Object.getPrototypeOf(dom));
  for (const key of Reflect.ownKeys(dom)) {
    const own = Object.getOwnPropertyDescriptor(plain, key), property = Object.getOwnPropertyDescriptor(dom, key);
    if (own && !own.configurable) continue;
    if (REPLACEABLE.includes(key) && property.get) {
      property.set = (value) => { Object.defineProperty(plain, key, { configurable: true, enumerable: true, writable: true, value }); };
    }
    Object.defineProperty(plain, key, property);
  }
  plain.close = () => { dom.close(); delete plain._document; };
  return plain;
}

module.exports = { plainWindow, available };
