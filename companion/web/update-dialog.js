'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const send = (action,extra) => window.webkit?.messageHandlers?.update?.postMessage({action,...extra});
  const t = key => InkLocale.text(key);
  const errors = {
    offline: /*i18n*/ '无法连接更新服务，请检查网络后重试。',
    timeout: /*i18n*/ '更新请求超时，请稍后重试。',
    invalid: /*i18n*/ '更新包未通过验证，请重新检查。',
    unsupported: /*i18n*/ '此版本暂不支持自动更新。',
    unpublished: /*i18n*/ '暂无公开的正式版。',
    error: /*i18n*/ '更新未完成，请稍后重试。'
  };

  // Release text is data only. Never create navigable links, load images,
  // interpret HTML, or pass a release-provided string to a host command.
  function renderNotes(source) {
    const out=document.createDocumentFragment();
    let list, fenced=false;
    function inline(parent,line) {
      const text=line.replace(/!\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1');
      const tokens=/(\*\*|__|\x60|\*|~~)(.+?)\1/g;
      let cursor=0;
      for(const match of text.matchAll(tokens)) {
        parent.append(text.slice(cursor,match.index));
        const el=document.createElement(match[1]==='\x60'?'code':match[1]==='*'?'em':match[1]==='~~'?'s':'strong');
        el.textContent=match[2];
        parent.append(el);
        cursor=match.index+match[0].length;
      }
      parent.append(text.slice(cursor));
    }
    for (let line of source.slice(0,32768).split(/\r?\n/)) {
      line=line.trim();
      if (/^(\x60{3}|~~~)/.test(line)) {fenced=!fenced; continue;}
      if (!line || /^[-_*]{3,}$/.test(line)) {list=null;continue;}
      const bullet=!fenced && line.match(/^([-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.+)/);
      const heading=!fenced && line.match(/^#{1,6}\s+(.+?)\s*#*$/);
      if (bullet) {
        const type=/^\d/.test(bullet[1])?'ol':'ul';
        if (!list || list.localName!==type) {list=document.createElement(type);out.append(list);}
        const li=document.createElement('li');
        inline(li,bullet[2]);
        list.append(li);
      } else {
        list=null;
        const node=document.createElement(heading?'h3':'p');
        if(fenced)node.textContent=line;
        else inline(node,heading?heading[1]:line.replace(/^>\s*/,''));
        out.append(node);
      }
    }
    $('notes').replaceChildren(out);
    $('notes').scrollTop=0;
  }
  function bytes(n) {
    const units=['B','KB','MB','GB'];
    let i=0;
    while (n>=1024 && i<3) { n/=1024;i++; }
    return n.toFixed(i?1:0)+' '+units[i];
  }
  function action(id,caption,command) {
    const node=$(id);
    node.hidden=!caption;
    node.textContent=caption?t(caption):'';
    node.onclick=caption?()=>send(command):null;
  }
  // Use the rendered height, including wrapped labels in each locale. The
  // notes have their own scroll area, so the footer always stays in reach.
  const content=document.querySelector('main');
  const fit=new ResizeObserver(()=>{
    if (document.body.hidden) return;
    send('fit',{compact:document.body.classList.contains('compact'),
      height:Math.ceil(content.getBoundingClientRect().height)});
  });
  fit.observe(content);
  let lastNotes;
  window.inkUpdateDialog = model => {
    InkLocale.set(model.language,model.systemLanguage);
    const {status,version,current,verifying}=model;
    const ready=status==='ready', offered=status==='available', loading=status==='downloading';
    const release=ready||offered||loading;
    const format = key => t(key).replaceAll('{new}',version).replaceAll('{current}',current);
    let title,summary='';
    if (ready) {
      title=t(/*i18n*/ '新版本的 InkPaw 可以安装了');
      summary=format(model.pendingInstallOnQuit? /*i18n*/ 'InkPaw v{new} 将在退出时安装。也可以现在重启并安装。'
        : /*i18n*/ 'InkPaw v{new} 已下载完毕并可以使用（当前 v{current}）。要立刻安装并重启 InkPaw 吗？');
      if(/^zh/.test(InkLocale.language)) summary=summary.replace('）。','）。\n');
      if(model.portable)summary+=' '+t(/*i18n*/ '将安装到当前用户目录并保留便携版。请从开始菜单打开新版。');
    } else if(offered || loading) {
      title=t(offered? /*i18n*/ '发现新版本的 InkPaw' : verifying? /*i18n*/ '正在验证更新…': /*i18n*/ '正在下载更新');
      summary=format(offered? /*i18n*/ 'InkPaw v{new} 已发布（当前 v{current}）。现在下载吗？'
        : /*i18n*/ '从 v{current} 更新至 v{new}。验证完成后，可选择安装时间。');
    } else if(status==='current') title=format(/*i18n*/ '墨爪已是最新版本（v{current}）');
    else if(status==='checking') title=t(/*i18n*/ '正在检查更新…');
    else if(status==='installing') title=t(/*i18n*/ '正在准备安装…');
    else if(status==='cancelled') title=t(/*i18n*/ '下载已取消');
    else {
      title=t(/*i18n*/ '暂时无法更新墨爪');
      summary=t(errors[status]||errors.error);
    }
    $('title').textContent=title;
    $('summary').textContent=summary;
    $('summary').hidden=!summary;
    $('release').hidden=!release;
    document.body.classList.toggle('compact',!release);
    if(release) {
      $('notes-label').textContent=t(/*i18n*/ '更新日志');
      $('version').textContent='v'+version;
      const notes=model.notes?.trim() || t(/*i18n*/ '此版本没有附加说明。');
      if(notes!==lastNotes){renderNotes(notes);lastNotes=notes;}
    }
    $('transfer').hidden=!loading;
    if(loading){
      $('amount').textContent=bytes(model.received||0)+(model.total?' / '+bytes(model.total):'');
      const bar=document.querySelector('progress');
      if(Number.isFinite(model.progress)) {
        bar.value=model.progress;
        $('percent').textContent=bar.value+'%';
      } else {
        bar.removeAttribute('value');
        $('percent').textContent='';
      }
    }
    $('auto').checked=model.autoUpdate!==false;
    $('auto-text').textContent=t(/*i18n*/ '以后自动下载并安装更新');
    action('skip',(ready||offered)&& /*i18n*/ '跳过这个版本','skip');
    action('later',ready? /*i18n*/ '退出应用时安装':offered? /*i18n*/ '稍后提醒'
      : loading&&!verifying? /*i18n*/ '取消下载':!release&& /*i18n*/ '关闭',
      ready?'quitInstall':loading?'cancel':'close');
    if(ready)action('primary',/*i18n*/ '安装并重启应用','install');
    else if(offered)action('primary',/*i18n*/ '下载并安装','download');
    else action('primary',!release&&!['checking','installing','current'].includes(status)&& /*i18n*/ '重试','check');
    document.body.hidden=false;
  };
  $('auto').onchange=()=>send('auto',{enabled:$('auto').checked});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();send('close');}});
  send('init');
})();
