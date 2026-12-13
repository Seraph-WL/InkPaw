// Native settings bridge and the behaviour editor. Values are sparse on disk.
'use strict';
const send = payload => window.webkit?.messageHandlers?.settings?.postMessage(payload);
const values = {...TUNING};
(() => {
  const defaults = {...TUNING};
  const metrics = TUNING_SCHEMA.flatMap(section => section.items);
  const fields = new Map(), buttons = new Map();
  const byId = id => document.getElementById(id);
  const undo = byId('undo-preset');
  const demos = {annoyOn:'annoy', curiousOn:'curious', mouseGain:'push', purrAfter:'knead', sprawlAfter:'sleeping', breakAfter:'nag'};
  let history;
  function tag(type, css, text) {
    const node = document.createElement(type);
    if (css) node.className = css;
    if (text) node.textContent = text;
    return node;
  }
  function command(text, css, click) {
    const b = tag('button', css, text);
    b.type = 'button'; b.addEventListener('click', click);
    return b;
  }
  function write(changes, preset) {
    care.tune = preset ? {...changes} : {...care.tune, ...changes};
    initTune(care.tune,care.coat);
    send(preset ? {preset:care.tune} : {tune:changes});
  }
  function selectPreset(changes) {
    history = {...care.tune};
    undo.hidden = false;
    write(changes, true);
  }
  function labelValue(metric, value) {
    if (metric.fmt) return metric.fmt(value);
    const number = metric.step < 1 ? Number(value).toFixed(1) : String(value);
    return number + ' ' + metric.unit;
  }
  function control(section, metric) {
    const {key} = metric, check = metric.type === 'toggle';
    const row = tag('div','row');
    row.dataset.group = section.group;
    const head = tag('div','head'), input = tag('input'), label = tag('label',null,metric.label);
    input.id = 'habit-' + key;
    label.htmlFor = input.id;
    input.type = check ? 'checkbox' : 'range';
    head.append(label);
    const output = tag('span','value');
    const restore = command('恢复默认', 'one-reset', () => {
      // Remove the override so future coat changes follow that pet's default.
      const next = {...care.tune};
      delete next[key];
      write(next, true);
    });
    restore.title = '恢复「' + metric.label + '」的默认值';
    row.append(head);
    if (check) head.append(input);
    else {
      Object.assign(input,{min:metric.min, max:metric.max, step:metric.step});
      head.append(output);
      row.append(input);
    }
    head.append(restore);
    if (metric.hint) row.append(tag('div','hint',metric.hint));
    const marker = tag('small','default-marker');
    if (!check) row.append(marker);
    input.addEventListener(check ? 'change' : 'input', () => write({[key]:check ? input.checked : input.valueAsNumber}, false));
    fields.set(key, saved => {
      const v = values[key], def = defaults[key];
      let active = !(section.switch && section.switch !== key && !values[section.switch]);
      if (key === 'nightAt') active &&= values.nightOn;
      if (key === 'slamOnlyFast') active &&= values.slamOn;
      row.classList.toggle('off', !active);
      input.disabled = !active;
      restore.disabled = v === def && !(key === 'sprawlAfter' && key in saved);
      if (check) input.checked = v;
      else {
        input.value = v;
        output.textContent = labelValue(metric, v);
        marker.textContent = '默认 ' + labelValue(metric, def);
        row.style.setProperty('--default-position', (100 * (def - metric.min) / (metric.max - metric.min)) + '%');
      }
    });
    return row;
  }
  function redraw(saved = {}) {
    for (const update of fields.values()) update(saved);
    let activePreset;
    for (const [preset, b] of buttons) {
      const match = metrics.every(m => values[m.key] === (preset.values[m.key] ?? defaults[m.key]));
      b.classList.toggle('on', match);
      if (match) activePreset = preset;
    }
    byId('presetHint').textContent = activePreset ? activePreset.hint || '每项都是默认值。' : '已按你的喜好调过。';
  }
  for (const section of TUNING_SCHEMA) {
    const panel = tag('details','tune-group');
    panel.append(tag('summary',null,section.group));
    const demoKey = section.items.find(item => demos[item.key])?.key;
    if (demoKey) panel.append(command('演示反应','group-demo',() => send({test:demos[demoKey]})));
    const card = tag('div','card');
    card.append(...section.items.map(metric => control(section, metric)));
    panel.append(card);
    byId('form').append(panel);
  }
  for (const preset of TUNING_PRESETS) {
    const b = command(preset.name, null, () => selectPreset(preset.values));
    buttons.set(preset, b); byId('presets').append(b);
  }
  undo.onclick = () => {
    if (history) write(history, true);
    history = null; undo.hidden = true;
  };
  byId('reset').onclick = () => selectPreset({});
  const actions = [
    ["bubble", "心情气泡"],
    ["annoy", "生气"],
    ["curious", "好奇"],
    ["smash", "摔键盘"],
    ["groom", "洗脸"],
    ["stretch", "伸懒腰"],
    ["drink", "喝水", "both"],
    ["snack", "吃小鱼干", "cat"],
    ["chew", "啃骨头饼干", "dog"],
    ["resting", "趴着歇会儿", "both"],
    ["sidelying", "侧身蜷睡", "both"],
    ["sleeping", "枕爪入睡", "both"],
    ["push", "推杯子"],
    ["turnaround", "转身"],
    ["inkpawListen", "侧耳倾听", "inkpaw"],
    ["inkpawLift", "抬起左爪", "inkpaw"],
    ["inkpawLook", "抬头仰望", "inkpaw"],
    ["inkpawTail", "卷尾轻摆", "inkpaw"],
    ["board", "霸占键盘"],
    ["yawn", "打哈欠"],
    ["knead", "呼噜踩奶"],
    ["nag", "提醒休息"]
  ];
  const mount = byId('habit-demos');
  for (const [id, label, species] of actions) {
    const button = command(label, null, () => send({test:id}));
    button.dataset.test = id;
    if (species) button.dataset.animal = species;
    mount.append(button);
  }
  window.initTune = (saved = {}, coat) => {
    defaults.sprawlAfter = defaultSprawlAfter(coat);
    Object.assign(values, defaults, saved);
    redraw(saved);
  };
  redraw();
})();
