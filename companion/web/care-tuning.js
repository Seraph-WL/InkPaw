// Native settings bridge. Store only overrides so pet-specific defaults can follow a coat change.
'use strict';
const send = payload => window.webkit?.messageHandlers?.settings?.postMessage(payload);
const values = {...TUNING};
(() => {
  const byId = id => document.getElementById(id);
  const fields = new Map(), buttons = new Map();
  const undo = byId('undo-preset');
  const desk = ['purrVolume','gamepadOn'];
  const independent = [...desk,'sprawlAfter','pomoFocus','pomoBreak','clockSize','breakAfter','nightOn','nightAt','annoyOn','slamOn','curiousOn'];
  let history, activePreset;
  function tag(type, css, text) {
    const node = document.createElement(type);
    if (css) node.className = css;
    if (text) node.textContent = text;
    return node;
  }
  function write(changes, replace = false) {
    care.tune = replace ? {...changes} : {...care.tune, ...changes};
    initTune(care.tune, care.coat);
    window.inkPreview?.sync(care);
    send(replace ? {preset:care.tune} : {tune:changes});
  }
  function selectPreset(preset) {
    history = {...care.tune};
    undo.disabled = false;
    const keep = preset ? independent : desk;
    const next = Object.fromEntries(Object.entries(history).filter(([k]) => keep.includes(k)));
    write({...next,...preset?.values}, true);
  }
  function control(key) {
    const metric = TUNING_SCHEMA.find(m => m.key === key);
    const check = metric.type === 'toggle' || key === 'needyAfter';
    const row = tag('div','row'), head = tag('div','head');
    const input = tag('input'), label = tag('label',null,metric.label);
    input.id = 'habit-' + key;
    label.htmlFor = input.id;
    input.type = check ? 'checkbox' : 'range';
    head.append(label,input);
    row.append(head);
    let output, marker, restore;
    if (!check) {
      Object.assign(input,{min:metric.min,max:metric.max,step:metric.step});
      output = tag('output','value');
      output.htmlFor.add(input.id);
      head.append(output);
    }
    if (metric.hint) {
      const hint = tag('p','hint',metric.hint);
      hint.id = input.id+'-hint';
      input.setAttribute('aria-describedby',hint.id);
      row.append(hint);
    }
    if (key === 'sprawlAfter') {
      marker = tag('small','default-marker');
      restore = tag('button','text-action one-reset','恢复默认');
      restore.type = 'button';
      restore.title = '恢复「' + metric.label + '」的默认值';
      restore.onclick = () => {
        const next = {...care.tune};
        delete next[key];
        write(next, true);
      };
      row.append(marker,restore);
    }
    input.addEventListener(check ? 'change' : 'input', () => {
      if (key === 'annoyOn') write({annoyOn:input.checked,slamOn:input.checked});
      else if (key === 'needyAfter') write({needyAfter:input.checked ? activePreset?.values.needyAfter || TUNING.needyAfter : 0});
      else write({[key]:check ? input.checked : input.valueAsNumber});
    });
    const format = metric.fmt || (v => v + (metric.unit === '%' ? '%' : ' ' + metric.unit));
    fields.set(key,saved => {
      const v = values[key];
      input.disabled = (key === 'nightAt' && !values.nightOn) || (key === 'purrVolume' && !care.sound);
      row.classList.toggle('off',input.disabled);
      if (check) input.checked = key === 'annoyOn' ? v && values.slamOn : !!v;
      else {
        input.value = v;
        output.textContent = format(v);
      }
      if (restore) {
        restore.disabled = !(key in saved);
        marker.textContent = '默认 ' + format(defaultSprawlAfter(care.coat));
      }
    });
    return row;
  }
  const goal = byId('sleep-settings').querySelector('.focus-entry');
  goal.before(...['sprawlAfter','pomoFocus','pomoBreak','clockSize'].map(control));
  byId('care-reminders').append(...['breakAfter','nightOn','nightAt'].map(control));
  byId('daily-interactions').append(...['annoyOn','curiousOn','needyAfter'].map(control));
  byId('desk-sound').querySelector('[data-field="sound"]').after(control('purrVolume'));
  for (const preset of TUNING_PRESETS) {
    const b = tag('button',null,preset.name);
    b.type = 'button';
    b.onclick = () => selectPreset(preset);
    buttons.set(preset,b); byId('presets').append(b);
  }
  undo.onclick = () => {
    if (history) write(history,true);
    history = null; undo.disabled = true;
  };
  byId('reset').onclick = () => selectPreset();
  window.initTune = (saved = {}, coat) => {
    Object.assign(values,TUNING,{sprawlAfter:defaultSprawlAfter(coat)},saved);
    for (const update of fields.values()) update(saved);
    activePreset = activePersonality(values);
    for (const [preset,b] of buttons) b.setAttribute('aria-pressed',preset === activePreset);
    byId('presetHint').textContent = activePreset?.hint || '已按你的喜好调过。';
  };
  initTune();
})();
