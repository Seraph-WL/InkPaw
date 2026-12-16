'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const modes = document.querySelectorAll('[data-input-mode]');
  const summaries = {
    rhythm:'只传左右区域和节拍，不显示具体按键。',
    exact:'按实际键位落爪。可在桌面工坊隐藏键名。',
    paused:'已停止键鼠监听，伙伴安静休息。'
  };
  const text = key => window.InkLocale?.text(key) ?? key;
  const goal = $('focusGoal'), feedback = $('agent-feedback');
  let connection, requested = false;
  for (const button of modes) button.onclick = () => applyPrefs({inputMode:button.dataset.inputMode});
  for (const id of ['musicEnabled','musicPhones','musicTitles','agentEnabled']) {
    $(id).onchange = () => {
      if (id === 'agentEnabled') {
        requested = $(id).checked;
        feedback.textContent = '';
        if (!requested) connection = null;
      }
      applyPrefs({[id]:$(id).checked});
    };
  }
  goal.onchange = () => applyPrefs({focusGoal:goal.value.trim()});
  goal.onkeydown = event => { if (event.key === 'Enter' && !event.isComposing) goal.blur(); };
  // The chat endpoint is independent of the local, status-only integration.
  const chat = $('partner-agent');
  if (chat) {
    const details = document.createElement('details'), label = document.createElement('summary');
    details.className = 'legacy-compat form-block';
    label.textContent = '可选对话接口';
    chat.before(details);
    details.append(label,chat);
  }
  async function copy(client,kind) {
    const path = $('agent-file').value.trim();
    const value = path && window.InkAgentConfig(client,kind,connection,path);
    if (!value) {feedback.textContent = text('请填写本地脚本的绝对路径。');return;}
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const field = document.createElement('textarea');
      field.style.cssText = 'position:fixed;left:-200vw';
      field.value = value;
      document.body.append(field);
      field.select();
      try {
        if (!document.execCommand('copy')) throw Error();
      } catch {
        feedback.textContent = text('复制失败，请检查剪贴板权限。');
        return;
      } finally { field.remove(); }
    }
    const target = kind === 'hook'
      ? {claude:'~/.claude/settings.json',codex:'~/.codex/hooks.json',cursor:'~/.cursor/hooks.json'}
      : {claude:'~/.claude.json',codex:'~/.codex/config.toml',cursor:'~/.cursor/mcp.json'};
    feedback.textContent = text('已复制')+' · '+target[client];
  }
  for (const [client,name] of Object.entries({claude:'Claude Code',codex:'Codex',cursor:'Cursor'})) {
    const row = document.createElement('div'), title = document.createElement('strong');
    row.className = 'care-row';
    title.textContent = name;
    row.append(title);
    for (const kind of ['hook','mcp']) {
      const button = document.createElement('button');
      button.textContent = kind === 'hook' ? '复制 Hook' : '复制 MCP';
      button.onclick = () => copy(client,kind);
      row.append(button);
    }
    $('agent-clients').append(row);
  }
  window.companionSettings = {
    connection(info,path) {
      if (requested && !info) feedback.textContent = text('未能启动本机连接，请重试。');
      requested = false;
      if (connection?.token !== info?.token) {
        $('agent-file').value = path || '';
        feedback.textContent = '';
      }
      connection = info;
    },
    refresh(prefs) {
      const mode = Object.hasOwn(summaries,prefs.inputMode) ? prefs.inputMode : 'rhythm';
      for (const b of modes) b.setAttribute('aria-pressed',String(mode===b.dataset.inputMode));
      $('input-summary').textContent = text(summaries[mode]);
      $('pause-shortcut').textContent = prefs.pauseShortcut===false ? text('请使用托盘菜单') :
        prefs.isMac ? '⌃ ⌥ P' : 'Ctrl + Alt + P';
      if (mode === 'paused') $('access-state').textContent = text('已暂停');
      if (document.activeElement !== goal) goal.value = prefs.focusGoal || '';
      $('musicEnabled').checked = !!prefs.musicEnabled;
      for (const id of ['musicPhones','musicTitles']) {
        $(id).checked = prefs[id]!==false;
        $(id).disabled = !prefs.musicEnabled;
      }
      $('agentEnabled').checked = !!prefs.agentEnabled;
      $('agent-connection').hidden = !connection || !prefs.agentEnabled;
      $('agent-endpoint').textContent = connection ? '127.0.0.1:'+connection.port+'/agent/status' : '';
    }
  };
})();
