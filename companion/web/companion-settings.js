'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const modes = document.querySelectorAll('[data-input-mode]');
  const privacy = $('input-privacy').querySelector('[data-field="privacy"]');
  const summaries = {
    rhythm:'只传左右区域和节拍，不显示具体按键。',
    exact:'按实际键位落爪，可隐藏按键提示。',
    paused:'已停止键鼠监听，伙伴安静休息。'
  };
  const text = key => window.InkLocale?.text(key) ?? key;
  // The hosts own the update source, package verification and installation.
  // Only a short status and display version cross the settings bridge.
  const about = $('about-inkpaw'), automatic = $('auto-update');
  const check = $('check-update'), installer = $('download-installer');
  const updateMessages = {
    idle:'',
    available:/*i18n*/ '发现新版本的 InkPaw',
    cancelled:/*i18n*/ '下载已取消',
    checking:/*i18n*/ '正在检查更新…',
    current:/*i18n*/ '已是最新版本。',
    unpublished:/*i18n*/ '暂无公开的正式版。',
    downloading:/*i18n*/ '正在下载更新',
    ready:/*i18n*/ '新版已下载并通过验证',
    installing:/*i18n*/ '正在准备安装…',
    offline:/*i18n*/ '无法连接更新服务，请检查网络后重试。',
    timeout:/*i18n*/ '更新请求超时，请稍后重试。',
    invalid:/*i18n*/ '更新包未通过验证，请重新检查。',
    error:/*i18n*/ '更新未完成，请稍后重试。',
    unsupported:/*i18n*/ '此版本暂不支持自动更新。'
  };
  let update = {status:'idle'}, lastPrefs;
  function paintUpdate() {
    const status = Object.hasOwn(updateMessages, update?.status) ? update.status : 'error';
    const downloading = status === 'downloading', ready = status === 'ready';
    const installing = status === 'installing';
    about.dataset.status = status;
    $('about-version').textContent = $('app-version').textContent || '—';
    const note = automatic.checked
      ? /*i18n*/ '每天检查更新，自动下载并验证。你可以立即重启安装，也可以选择退出应用时安装。'
      : /*i18n*/ '每天检查更新，发现新版时提醒你。经你确认后才下载。';
    const description = text(note);
    if ($('update-note').textContent !== description) $('update-note').textContent = description;
    let message = text(updateMessages[status]);
    if ((ready || downloading) && typeof update.version === 'string' && /^[0-9a-zA-Z.+-]{1,64}$/.test(update.version)) {
      message += ' · ' + update.version;
    }
    $('update-portable').hidden = !(ready && update.portable === true);
    const label = $('update-status');
    if (label.textContent !== message) label.textContent = message;
    const hasProgress = downloading && Number.isFinite(update.progress);
    $('update-meter').hidden = !hasProgress;
    if (hasProgress) {
      const percent = Math.min(100, Math.max(0, Math.round(update.progress)));
      $('update-progress').value = percent;
      $('update-percent').textContent = percent+'%';
    }
    check.disabled = installing;
    // Optional second copy, after the native updater has verified the offer.
    // The direct asset URL never comes from a web view or a settings profile.
    installer.hidden = !ready || typeof update.version!=='string' || update.version.length>32 ||
      !/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(update.version);
  }
  window.inkUpdateResult = result => {
    update = result;
    if (typeof result.autoUpdate === 'boolean') {
      care.autoUpdate = automatic.checked = result.autoUpdate;
    }
    paintUpdate();
  };
  document.addEventListener('ink-language',paintUpdate);
  automatic.onchange = () => {
    care.autoUpdate = automatic.checked;
    paintUpdate();
    send({autoUpdate:automatic.checked});
  };
  check.onclick = () => {
    if (!window.webkit?.messageHandlers?.settings) return window.inkUpdateResult({status:'unsupported'});
    if (!['ready','available','downloading'].includes(update.status)) window.inkUpdateResult({status:'checking'});
    send({systemAction:'checkUpdate'});
  };
  installer.onclick = () => {
    if (!installer.hidden && update.status==='ready') send({systemAction:'downloadInstaller'});
  };
  $('report-issue').onclick = () => send({systemAction:'reportIssue'});
  const goal = $('focusGoal'), feedback = $('agent-feedback');
  let connection, requested = false;
  for (const button of modes) button.onclick = () => applyPrefs({inputMode:button.dataset.inputMode});
  const displays = document.querySelectorAll('input[name="musicDisplay"]');
  for (const radio of displays) radio.onchange = () => {
    if (radio.checked && !radio.disabled) applyPrefs({musicDisplay:radio.value});
  };
  for (const id of ['musicEnabled','musicPhones','agentEnabled']) {
    $(id).onchange = () => {
      if (id === 'agentEnabled') {
        requested = $(id).checked;
        feedback.textContent = '';
        if (!requested) {connection = null; window.InkTools.bind(null);}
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
    details.className = 'legacy-compat form-block tools-fold';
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
      if (connection?.token !== info?.token) {
        window.InkTools.bind(info);
        $('agent-file').value = path || '';
        feedback.textContent = '';
      }
      if (requested && !info) feedback.textContent = text('未能启动本机连接，请重试。');
      requested = false;
      connection = info;
    },
    refresh(prefs) {
      // Avoid replacing a newer asynchronous report during a local repaint.
      if (prefs !== lastPrefs && prefs.update) update = prefs.update;
      lastPrefs = prefs;
      automatic.checked = prefs.autoUpdate !== false;
      paintUpdate();
      const mode = Object.hasOwn(summaries,prefs.inputMode) ? prefs.inputMode : 'rhythm';
      for (const b of modes) b.setAttribute('aria-pressed',String(mode===b.dataset.inputMode));
      $('input-summary').textContent = text(summaries[mode]);
      privacy.hidden = privacy.querySelector('input').disabled = mode !== 'exact';
      $('pause-shortcut').textContent = prefs.pauseShortcut===false ? text('请使用托盘菜单') :
        prefs.isMac ? '⌃ ⌥ P' : 'Ctrl + Alt + P';
      if (mode === 'paused') $('access-state').textContent = text('已暂停');
      if (document.activeElement !== goal) goal.value = prefs.focusGoal || '';
      $('musicEnabled').checked = !!prefs.musicEnabled;
      $('musicPhones').checked = prefs.musicPhones!==false;
      $('demo-music').disabled = $('musicPhones').disabled = !prefs.musicEnabled;
      $('companion-music').classList.toggle('music-off',!prefs.musicEnabled);
      for (const radio of displays) {
        radio.checked = radio.value === prefs.musicDisplay;
        radio.disabled = !prefs.musicEnabled;
      }
      $('netease-access').hidden = !(prefs.isMac && prefs.musicEnabled && prefs.netEaseAccessNeeded);
      $('lyrics-note').hidden = prefs.musicDisplay !== 'lyrics';
      $('agentEnabled').checked = !!prefs.agentEnabled;
      $('agent-connection').hidden = !connection || !prefs.agentEnabled;
      window.InkTools.refresh(!!connection && !!prefs.agentEnabled);
      $('agent-endpoint').textContent = connection ? '127.0.0.1:'+connection.port+'/agent/status' : '';
    }
  };
})();
