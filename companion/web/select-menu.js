// Keep the form's select as the source of truth, including host-driven preference updates.
'use strict';
(() => {
  const menu = document.createElement('div');
  menu.id = 'settings-options';
  menu.setAttribute('role', 'listbox');
  menu.tabIndex = -1;
  menu.hidden = true;
  document.body.append(menu);
  let field = null;
  let active = -1;
  let prefix = '', typedAt = 0;

  function close(restoreFocus = false) {
    if (!field) return;
    const previous = field;
    field = null;
    menu.hidden = true;
    menu.replaceChildren();
    previous.removeAttribute('aria-controls');
    previous.removeAttribute('aria-expanded');
    if (restoreFocus && previous.isConnected) previous.focus({preventScroll:true});
  }
  function highlight(index) {
    const row = menu.children[index];
    if (!row) return;
    menu.children[active]?.classList.remove('active');
    active = index;
    row.classList.add('active');
    menu.setAttribute('aria-activedescendant', row.id);
    row.scrollIntoView({block:'nearest'});
  }
  function choose(index) {
    if (!field || !menu.children[index]) return;
    const select = field, next = Number(menu.children[index].dataset.index);
    const changed = select.selectedIndex !== next;
    close(true);
    if (changed) {
      select.selectedIndex = next;
      select.dispatchEvent(new Event('input', {bubbles:true}));
      select.dispatchEvent(new Event('change', {bubbles:true}));
    }
  }
  function open(select) {
    close();
    const options = Array.from(select.options).filter(option => !option.hidden && !option.disabled && !option.parentElement.disabled);
    if (!options.length) return;
    const label = select.getAttribute('aria-label') || Array.from(select.labels || [], el =>
      Array.from(el.childNodes).filter(n => n !== select).map(n => n.textContent).join('').trim()).join(' ');
    field = select;
    prefix = '';
    active = -1;
    menu.setAttribute('aria-label', label || select.selectedOptions[0]?.text || '');
    menu.setAttribute('translate','no');  // The option labels already follow the interface language.
    options.forEach((option,index) => {
      const row = document.createElement('div');
      row.id = 'settings-option-' + index;
      row.dataset.index = option.index;
      row.setAttribute('role','option');
      row.setAttribute('aria-selected', String(option.selected));
      row.textContent = option.label;
      menu.append(row);
    });
    const edge = 8, gap = 5;
    const rect = select.getBoundingClientRect();
    const below = innerHeight - rect.bottom - gap - edge;
    const above = rect.top - gap - edge;
    const drop = below >= Math.min(options.length * 34 + 10, 220) || below >= above;
    menu.style.maxHeight = Math.max(40, Math.min(310, drop ? below : above)) + 'px';
    menu.style.width = Math.min(innerWidth - 2*edge, Math.max(184,rect.width)) + 'px';
    menu.hidden = false;
    const width = menu.offsetWidth;
    menu.style.left = Math.max(edge,Math.min(rect.right-width,innerWidth-width-edge)) + 'px';
    menu.style.top = (drop ? rect.bottom+gap : Math.max(edge,rect.top-gap-menu.offsetHeight)) + 'px';
    select.setAttribute('aria-controls', menu.id);
    select.setAttribute('aria-expanded','true');
    menu.focus({preventScroll:true});
    highlight(Math.max(0,options.findIndex(option => option.selected)));
  }
  function single(target) {
    return target instanceof HTMLSelectElement && !target.multiple && target.size < 2 && !target.disabled;
  }
  document.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    if (single(e.target)) {
      e.preventDefault();
      if (field === e.target) close(true); else open(e.target);
    } else if (field && !menu.contains(e.target)) close();
  });
  menu.addEventListener('click', e => {
    const row = e.target.closest('[role=option]');
    if (row) choose(Array.from(menu.children).indexOf(row));
  });
  document.addEventListener('keydown', e => {
    if (!field) {
      if (single(e.target) && ['Enter',' ','F4','ArrowDown','ArrowUp'].includes(e.key)) {
        e.preventDefault();
        open(e.target);
      }
      return;
    }
    const max = menu.childElementCount-1;
    if (e.key === 'Tab') { close(true); return; }
    if (e.key === 'Escape') close(true);
    else if (e.key === 'Enter' || e.key === ' ') choose(active);
    else if (e.key === 'ArrowDown') highlight(Math.min(max,active+1));
    else if (e.key === 'ArrowUp') highlight(Math.max(0,active-1));
    else if (e.key === 'Home' || e.key === 'End') highlight(e.key === 'Home' ? 0 : max);
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = performance.now();
      prefix = (now-typedAt < 650 ? prefix : '') + e.key.toLocaleLowerCase();
      typedAt = now;
      const match = Array.from(menu.children).findIndex(el => el.textContent.toLocaleLowerCase().startsWith(prefix));
      if (match >= 0) highlight(match);
    } else return;
    e.preventDefault();
  });
  document.addEventListener('focusin', e => { if (field && e.target !== menu && e.target !== field) close(); });
  document.addEventListener('scroll', e => { if (field && !menu.contains(e.target)) close(); }, true);
  document.addEventListener('ink-language', () => close());
  window.addEventListener('resize', () => close());
  window.addEventListener('blur', () => close());
})();
