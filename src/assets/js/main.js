/**
 * main.js — Mobile menu toggle and general UI enhancements.
 */

(function () {
  'use strict';

  document.querySelectorAll('picture source[srcset="/images/new-year-2027.webp"]').forEach(function (source) {
    const picture = source.parentElement;
    const container = document.createElement('div');
    container.className = 'fireworks';
    picture.before(container);
    const button = document.createElement('button');
    button.type = 'button';
    container.append(picture, button);
    const motion = source.media;
    function setPaused(paused) {
      source.media = paused ? 'not all' : motion;
      button.textContent = paused ? '▶' : 'Ⅱ';
      button.setAttribute('aria-label', paused ? 'Play fireworks' : 'Pause fireworks');
    }
    setPaused(false);
    button.addEventListener('click', function () { setPaused(source.media === motion); });
  });

  // ── Mobile menu toggle ──────────────────────────────────────────────────────
  const toggle = document.getElementById('mobile-menu-toggle');
  const mobileNav = document.getElementById('mobile-nav');

  let activeGroup;
  function closeGroup() {
    if (!activeGroup) return;
    activeGroup.querySelector('button').setAttribute('aria-expanded', 'false');
    activeGroup.querySelector('.nav-group__links').hidden = true;
    activeGroup = null;
  }

  document.querySelectorAll('.nav-group').forEach(function (group) {
    const button = group.querySelector('.nav-group__toggle');
    const links = group.querySelector('.nav-group__links');
    let timer;
    function openGroup() {
      if (activeGroup !== group) closeGroup();
      activeGroup = group;
      button.setAttribute('aria-expanded', 'true');
      links.hidden = false;
    }
    button.addEventListener('click', function () {
      clearTimeout(timer);
      if (links.hidden) openGroup();
      else closeGroup();
    });
    group.addEventListener('pointerenter', function (event) {
      if (event.pointerType !== 'mouse' || group.closest('.mobile-nav')) return;
      clearTimeout(timer);
      timer = setTimeout(function () {
        if (!activeGroup || !activeGroup.contains(document.activeElement)) openGroup();
      }, 120);
    });
    group.addEventListener('pointerleave', function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        if (activeGroup === group && !group.contains(document.activeElement)) closeGroup();
      }, 180);
    });
  });
  function closeOutside(event) {
    if (activeGroup && !activeGroup.contains(event.target)) closeGroup();
  }
  document.addEventListener('click', closeOutside);
  document.addEventListener('focusin', closeOutside);
  document.addEventListener('identity:logout', closeGroup);
  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape' || !activeGroup) return;
    const button = activeGroup.querySelector('button');
    closeGroup();
    button.focus();
    event.preventDefault();
  });

  if (toggle && mobileNav) {
    toggle.addEventListener('click', function () {
      const isOpen = mobileNav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(isOpen));
      toggle.setAttribute(
        'aria-label',
        isOpen ? 'Close navigation menu' : 'Open navigation menu'
      );
    });

    // Close on Escape
    document.addEventListener('keydown', function (e) {
      if (!e.defaultPrevented && e.key === 'Escape' && mobileNav.classList.contains('is-open')) {
        mobileNav.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.setAttribute('aria-label', 'Open navigation menu');
        toggle.focus();
      }
    });

    // Close on outside click
    document.addEventListener('click', function (e) {
      if (
        mobileNav.classList.contains('is-open') &&
        !mobileNav.contains(e.target) &&
        !toggle.contains(e.target)
      ) {
        mobileNav.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.setAttribute('aria-label', 'Open navigation menu');
      }
    });
  }

  // ── Mark current nav links ──────────────────────────────────────────────────
  const currentPath = window.location.pathname;
  document.querySelectorAll('[data-nav-link]').forEach(function (link) {
    const href = link.getAttribute('href');
    if (href && (href === currentPath || (href !== '/' && currentPath.startsWith(href)))) {
      link.setAttribute('aria-current', 'page');
    }
  });

  // ── Cookie notice ──────────────────────────────────────────────────────────
  const cookieNotice = document.querySelector('[data-cookie-notice]');
  const cookieAccept = document.querySelector('[data-cookie-accept]');
  const cookieDecline = document.querySelector('[data-cookie-decline]');
  const cookieStorageKey = 'ipace_analytics_consent';

  if (cookieNotice && cookieAccept) {
    try {
      if (!window.localStorage.getItem(cookieStorageKey)) {
        cookieNotice.hidden = false;
      }
    } catch {
      cookieNotice.hidden = false;
    }

    cookieAccept.addEventListener('click', function () {
      try {
        window.localStorage.setItem(cookieStorageKey, 'yes');
      } catch {
        // Storage may be unavailable; still dismiss for the current page view.
      }
      cookieNotice.hidden = true;
    });
    if (cookieDecline) cookieDecline.addEventListener('click', function () {
      try { window.localStorage.setItem(cookieStorageKey, 'no'); } catch {
        cookieDecline.dataset.storageUnavailable = 'true';
      }
      cookieNotice.hidden = true;
    });
  }

})();
