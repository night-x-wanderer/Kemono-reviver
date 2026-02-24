// ==UserScript==
// @name         Stripchat/Tsyndicate Killer (Anti-Crash)
// @namespace    http://tampermonkey.net/
// @version      2.2
// @description  Blocks all Tsyndicate/Stripchat script injections, pixel tracking, and network requests to prevent memory leaks and browser crashes.
// @author       wsVIC
// @match        *://kemono.cr/*
// @run-at       document-start
// @grant        none
// @updateURL https://raw.githubusercontent.com/night-x-wanderer/Kemono-reviver/master/main.user.js
// @downloadURL https://raw.githubusercontent.com/night-x-wanderer/Kemono-reviver/master/main.user.js
// ==/UserScript==

(function () {
  'use strict';

  console.log("🛡️ Anti-Crash Protection Activated: Targeting pxl-eu.tsyndicate.com");

  // ============================================================
  // 1. Network Layer Interception (Kill Switch)
  // ============================================================
  const BLOCK_PATTERNS = [
    "tsyndicate.com",
    "pxl-eu",
    "stripchat",
    "mnaspm.com",
    "bluetrafficstream",
    "whitelabel",
    "go.xlivrdr.com"
  ];

  // Intercept Fetch
  const originalFetch = window.fetch;
  window.fetch = function (...args) {
    const url = args[0] ? args[0].toString() : '';
    if (BLOCK_PATTERNS.some(p => url.includes(p))) {
      console.warn(`🚫 Blocked Fetch: ${url}`);
      return Promise.resolve(new Response(null, { status: 403, statusText: "Blocked by UserScript" }));
    }
    return originalFetch.apply(this, args);
  };

  // Lock window.XMLHttpRequest to prevent overwriting
  const originalXHR = window.XMLHttpRequest;
  Object.defineProperty(window, 'XMLHttpRequest', {
    get: function () { return originalXHR; },
    set: function (val) {
      console.warn("🛡️ Blocked malicious overwrite of window.XMLHttpRequest!");
      return true; // Pretend assignment succeeded
    },
    configurable: false // Prevent further modification
  });

  // Block specific global variable used by the malicious script
  Object.defineProperty(window, 'hCwcIJYQWudkyL', {
    get: () => [],
    set: () => { console.warn("Blocked global var hCwcIJYQWudkyL"); },
    configurable: false
  });

  // Intercept XHR Open
  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    if (typeof url === 'string' && BLOCK_PATTERNS.some(p => url.includes(p))) {
      console.warn(`🚫 Blocked XHR: ${url}`);
      this._isBlocked = true;
      return;
    }
    return originalOpen.apply(this, arguments);
  };

  // Intercept XHR Send
  const originalSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function () {
    if (this._isBlocked) return;
    return originalSend.apply(this, arguments);
  };

  // ============================================================
  // 2. Dynamic DOM Interception (Mutation Observer) - Prevent Flicker Creation
  // ============================================================
  const observer = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      mutation.addedNodes.forEach((node) => {
        // Check only element nodes
        if (node.nodeType !== 1) return;

        // Detect and block the specific XHR hijacking iframe
        if (node.id === 'xr' && node.tagName === 'IFRAME') {
          node.remove();
          console.warn("🛡️ Blocked malicious XHR hijacking iframe (#xr)");
          // Restore original XHR if it was somehow hijacked
          if (window.XMLHttpRequest !== originalXHR) {
            // This assignment might fail due to the defineProperty lock above,
            // but it's here as a fallback intent.
            // Since we locked it, this branch essentially confirms our lock held.
          }
          return;
        }

        const tagName = node.tagName.toLowerCase();
        let src = node.src || node.href || "";

        // Check <script>, <img>, <iframe>
        if (tagName === 'script' || tagName === 'img' || tagName === 'iframe') {
          // If src contains blacklisted keywords
          if (BLOCK_PATTERNS.some(p => src.includes(p))) {
            // 1. Remove node immediately
            node.remove();
            // 2. Block src to prevent browser request
            node.src = "";
            // 3. Clear content for script tags to prevent execution
            if (tagName === 'script') {
              node.innerHTML = "";
              node.textContent = "";
            }

            console.warn(`🛡️ Removed malicious node: <${tagName}> ${src}`);
          }
        }
      });
    });
  });

  // Start observing immediately, covering the entire document tree
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true
  });

  // ============================================================
  // 3. Prototype Hook - Prevent createElement for detached nodes
  // ============================================================
  // Some scripts use new Image().src = "..." without appending to DOM
  const originalCreateElement = Document.prototype.createElement;
  Document.prototype.createElement = function (tagName) {
    const element = originalCreateElement.apply(this, arguments);
    if (tagName.toLowerCase() === 'img' || tagName.toLowerCase() === 'script') {
      // Hijack src attribute setter
      const originalSetAttribute = element.setAttribute;
      Object.defineProperty(element, 'src', {
        set: function (value) {
          if (value && BLOCK_PATTERNS.some(p => value.includes(p))) {
            console.warn(`🚫 Blocked new Image().src assignment: ${value}`);
            return; // Reject assignment
          }
          // Restore default behavior (hacky, usually assigns to attribute)
          element.setAttribute('src', value);
        },
        get: function () {
          return element.getAttribute('src');
        },
        configurable: true
      });
    }
    return element;
  };

  console.log("💉 Injecting createContextualFragment Patcher...");

  // ============================================================
  // 4. React 'DangerousContent' Component Patcher
  // ============================================================
  const originalCreateContextualFragment = Range.prototype.createContextualFragment;

  Range.prototype.createContextualFragment = function (html) {
    // 1. Feature detection: Check if html string contains malicious signatures
    if (typeof html === 'string') {
      const isMalicious =
        html.includes('forceClient') ||
        html.includes('spot_') ||
        html.includes('pxl-eu') ||
        html.includes('tsyndicate') ||
        html.includes('bluetrafficstream');

      // Log potentially dangerous content for debugging
      // console.warn("DangerousContent Injection Check:" + html.substring(0, 50) + "...");

      if (isMalicious) {
        console.warn("🛡️ Blocked malicious DangerousContent injection!");
        console.log("Malicious HTML fragment:", html.substring(0, 100) + "...");
        // 2. Sanitize: Return an empty DocumentFragment
        return document.createDocumentFragment();
      }
    }

    // Allow normal content
    return originalCreateContextualFragment.call(this, html);
  };

})();