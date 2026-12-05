// Assemble physical layouts from the alphanumeric block, navigation cluster and number pad.
// Distances are in key widths, measured from the typist's left.
'use strict';
const DeskLayouts = (() => {
  const names = {auto:'系统默认布局'};
  for (const count of [61,68,84,87,98,104,108]) names[count] = count + ' 键';
  const legends = {
    Escape:'esc', Backquote:'`', Minus:'-', Equal:'=', Backspace:'⌫', BracketLeft:'[', BracketRight:']', Backslash:'\\',
    CapsLock:'Caps', Semicolon:';', Quote:"'", Enter:'↵', ShiftLeft:'⇧', ShiftRight:'⇧', Comma:',', Period:'.', Slash:'/',
    Space:'space', ControlLeft:'Ctrl', ControlRight:'Ctrl', ContextMenu:'☰', Fn:'fn', Insert:'Ins', Delete:'Del',
    PageUp:'Pg↑', PageDown:'Pg↓', ArrowUp:'↑', ArrowLeft:'←', ArrowDown:'↓', ArrowRight:'→',
    PrintScreen:'Prt', ScrollLock:'Scr', Pause:'Brk', NumpadDivide:'/', NumpadMultiply:'×', NumpadSubtract:'−',
    NumpadAdd:'+', NumpadEnter:'↵', NumpadDecimal:'.', NumpadEqual:'=',
  };
  function build(id = 'auto', mac = /Mac/.test(navigator.platform)) {
    if (!Object.hasOwn(names,id)) id = 'auto';
    const compact = ['68','84','98'].includes(id), small = ['61','68'].includes(id);
    const applePad = mac && id === 'auto';
    const label = code => {
      if (code.startsWith('Alt')) return mac ? '⌥' : 'Alt';
      if (code.startsWith('Meta')) return mac ? '⌘' : 'Win';
      if (code === 'NumLock') return mac ? 'Clr' : 'Num';
      return legends[code] ?? code.replace(/^(Key|Digit|Numpad)(?=[A-Z0-9]$)/, '');
    };
    const key = (code, width = 1, kind = 'base', height = 1) => [code,label(code),width,kind,height];
    const mod = (code,w) => key(code,w,'mod');
    const accent = (code,w,h) => key(code,w,'orange',h);
    const letters = row => [...row].map(c => key('Key' + c));
    const run = (...codes) => codes.map(code => mod(code));
    const gap = w => [null,'',w];
    const widthOf = row => row.reduce((n,k) => n + k[2], 0);
    function at(row, x, group) {
      if (group.length) row.push(gap(x - widthOf(row)), ...group);
    }
    const bottom = mac ? ['ControlLeft','AltLeft','MetaLeft','Space','MetaRight','AltRight','Fn','ControlRight']
      : ['ControlLeft','MetaLeft','AltLeft','Space','AltRight','MetaRight','ContextMenu','ControlRight'];
    const rows = [
      [small ? accent('Escape') : key('Backquote'), ...[...'1234567890'].map(c => key('Digit'+c)), key('Minus'),key('Equal'),mod('Backspace',2)],
      [mod('Tab',1.5), ...letters('QWERTYUIOP'),key('BracketLeft'),key('BracketRight'),key('Backslash',1.5)],
      [mod('CapsLock',1.75), ...letters('ASDFGHJKL'),key('Semicolon'),key('Quote'),accent('Enter',2.25)],
      [mod('ShiftLeft',2.25), ...letters('ZXCVBNM'),key('Comma'),key('Period'),key('Slash'),mod('ShiftRight', compact ? 1.75 : 2.75)],
      bottom.filter((_,i) => !compact || i !== 6).map((code,i) => code === 'Space' ? key(code,6.25) : mod(code,compact && i >= 4 ? 1 : 1.25)),
    ];
    if (id === '61') return {id,rows,units:15};
    const fn = n => key('F'+n);
    const functionKeys = Array.from({length:12},(_,i) => fn(i + 1));
    const sys = mac ? [13,14,15].map(fn) : run('PrintScreen','ScrollLock','Pause');
    const top = [accent('Escape')];
    if (compact) {
      rows[3].push(...run('ArrowUp','PageDown'));
      rows[4].push(...run('ArrowLeft','ArrowDown','ArrowRight'));
      const topNavigation = run('Delete','Home','PageUp');
      if (id !== '98') topNavigation.forEach((k,r) => rows[r].push(k));
      if (id === '68') return {id,rows,units:16};
      top.push(...functionKeys);
      if (id === '84') {
        top.push(sys[0],...run('Insert','End'));
        return {id,rows:[top,...rows],units:16};
      }
      at(top,16.25,topNavigation);
    } else {
      functionKeys.forEach((k,i) => {
        if (i % 4 === 0) top.push(gap(i === 0 ? 1 : .5));
        top.push(k);
      });
      at(top,15.5,sys);
      at(rows[0],15.5,run('Insert','Home','PageUp'));
      at(rows[1],15.5,run('Delete','End','PageDown'));
      at(rows[3],16.5,run('ArrowUp'));
      at(rows[4],15.5,run('ArrowLeft','ArrowDown','ArrowRight'));
      if (id === '87') return {id,rows:[top,...rows],units:18.5};
      if (id === '108' || applePad) at(top,19,[16,17,18,19].map(fn));
    }
    const pad = (digits) => [...digits].map(c => key('Numpad'+c));
    const padRows = [
      run('NumLock',...(applePad ? ['NumpadEqual','NumpadDivide','NumpadMultiply'] : ['NumpadDivide','NumpadMultiply','NumpadSubtract'])),
      [...pad('789'),applePad ? mod('NumpadSubtract') : key('NumpadAdd',1,'mod',2)],
      [...pad('456'),...(applePad ? [mod('NumpadAdd')] : [])],
      [...pad('123'),accent('NumpadEnter',1,2)],
      [key('Numpad0',2),key('NumpadDecimal')],
    ];
    const start = compact ? 16.25 : 19;
    padRows.forEach((group,r) => at(rows[r],start,group));
    return {id,rows:[top,...rows],units:start + 4};
  }
  return {names,build};
})();
