'use strict';
// No paths, tokens or command strings in a settings request. The host selects
// fixed per-user locations and performs each requested edit independently.
(() => {
  const $ = id => document.getElementById(id);
  const names = {
    codex:'Codex',claude:'Claude Code',cursor:'Cursor',copilot:'GitHub Copilot CLI',
    gemini:'Gemini CLI',kimi:'Kimi Code CLI',qwen:'Qwen Code',qoder:'Qoder CLI',
    codebuddy:'CodeBuddy Code',trae:'TRAE CLI',traecn:'TRAE IDE (CN)',droid:'Factory Droid',opencode:'OpenCode',
    antigravity:'Google Antigravity',zcode:'ZCode',grok:'Grok Build',devin:'Devin Local',vibe:'Mistral Vibe',pi:'Pi Agent'
  };
  const messages = {
    available:/*i18n*/ '可接入',
    repair:/*i18n*/ '配置不完整',
    linked:/*i18n*/ '已配置，等待首次响应',
    live:/*i18n*/ '已收到状态',
    thinking:/*i18n*/ '思考中',
    coding:/*i18n*/ '敲键中',
    working:/*i18n*/ '工作中',
    waiting:/*i18n*/ '等你确认',
    error:/*i18n*/ '遇到问题',
    done:/*i18n*/ '刚刚完成',
    manual:/*i18n*/ '已有自定义配置，请手动检查',
    disabled:/*i18n*/ '工具已停用通知',
    invalid:/*i18n*/ '请先检查配置文件格式',
    unsafe:/*i18n*/ '请检查路径或文件权限',
    changed:/*i18n*/ '文件刚刚发生变化，请重新检测',
    missing:/*i18n*/ '尚未检测到支持的工具。请先运行一次，再重新检测。',
    pending:/*i18n*/ '正在检测本机工具…',
    writing:/*i18n*/ '正在更新所选工具…',
    failed:/*i18n*/ '部分设置未能写入，请查看对应工具的提示。',
    unavailable:/*i18n*/ '暂时无法检测，请重新打开墨爪后再试。'
  };
  const text = input => window.InkLocale?.text(input) ?? input;
  const sessions = window.InkToolSessions();
  let expiry;
  const seen = new Set(), panel = $('panel-ai'), card = $('tool-panel');
  const list = $('tool-detected'), all = $('tool-all'), result = $('tool-result');
  let enabled = false, models = [], ready = false, pending = '', error = '', timer;
  const available = () => models.filter(v => v.status==='available' && !v.enabled).map(v=>v.id);
  const strong = (id) => {
    const label = document.createElement('strong');
    label.textContent=names[id]; label.className='tool-name'; label.translate=false;
    return label;
  };
  function describe(item) {
    const {state,count}=sessions.summary(item.id);
    const live=item.status==='linked' && seen.has(item.id);
    return text(messages[live?(state||'live'):item.status] || messages.invalid)+(count>1?' × '+count:'');
  }
  function showActivity() {
    clearTimeout(expiry);
    const now=Date.now()/1000;
    sessions.choose(now);
    for(const item of models){
      const label=$('tool-state-'+item.id);
      if(!label)continue;
      const value=describe(item);
      if(label.textContent!==value)label.textContent=value;
      label.closest('.tool-item').dataset.live=String(item.status==='linked' && seen.has(item.id));
    }
    $('tool-trust').hidden=!models.some(s=>s.status==='linked'&&!seen.has(s.id));
    if(Number.isFinite(sessions.next))expiry=setTimeout(showActivity,Math.max(16,(sessions.next-now)*1000+8));
  }
  function row(item) {
    const {id,path,status} = item;
    const el = document.createElement('div'), info=document.createElement('div');
    const title=document.createElement('div'), filename=document.createElement('code');
    const state=document.createElement('small');
    const active = item.enabled || status==='linked';
    const live = status==='linked' && seen.has(id);
    el.className='tool-item';
    el.dataset.tool=id;
    el.dataset.linked=String(status==='linked');
    el.dataset.live=String(live);
    el.dataset.issue=String(!['available','linked'].includes(status));
    info.className='tool-copy';title.className='tool-id';
    state.className='tool-state';
    state.id='tool-state-'+id;
    state.textContent=describe(item);
    title.append(strong(id),state);
    filename.textContent=path;
    filename.id='tool-path-'+id;
    filename.translate=false;
    info.append(title,filename);
    el.append(info);
    if(status==='repair'){
      const fix=document.createElement('button');
      fix.type='button';fix.textContent=text(/*i18n*/ '修复接入');
      fix.onclick=()=>request('link',[id]);el.append(fix);
    }
    if(active || status==='available'){
      const toggle=document.createElement('input');
      toggle.type='checkbox';toggle.checked=active;
      toggle.setAttribute('aria-label',names[id]);
      toggle.setAttribute('aria-describedby',state.id+' '+filename.id+' tool-consent');
      toggle.onchange=()=>request(active?'unlink':'link',[id]);
      el.append(toggle);
    }
    return el;
  }
  function paint(){
    card.hidden=!enabled;
    const found=models.filter(s=>s.status!=='missing' || s.enabled);
    const other=Object.keys(names).filter(id=>!found.some(s=>s.id===id));
    const focus=document.activeElement?.closest('.tool-item')?.dataset.tool;
    list.replaceChildren(...found.map(row));
    const roster=$('tool-other');
    roster.replaceChildren(...other.map(strong));
    $('tool-catalog').hidden=!other.length;
    $('tool-catalog-label').textContent=text(ready?/*i18n*/ '未检测到的工具':/*i18n*/ '支持的开发工具');
    $('tool-count').textContent=other.length;
    $('tool-consent').hidden=!found.length;
    $('tool-trust').hidden=!found.some(s=>s.status==='linked'&&!seen.has(s.id));
    result.dataset.error=String(!!error);
    result.textContent=text(pending?messages[pending]:messages[error]||(ready&&!found.length?messages.missing:''));
    all.hidden=available().length<2;
    for(const b of card.querySelectorAll('button,input'))b.disabled=!!pending;
    if(focus && !pending)list.querySelector('[data-tool="'+focus+'"] :is(input,button)')?.focus({preventScroll:true});
  }
  function request(action,clients=[]){
    if(!enabled||pending)return;
    error='';
    pending=action==='inspect'?'pending':'writing';
    paint();
    clearTimeout(timer);
    timer=setTimeout(()=>{pending='';error='unavailable';paint();},10000);
    send({toolAction:action,clients});
  }
  $('tool-scan').onclick=()=>request('inspect');
  all.onclick=()=>request('link',available());
  window.inkToolSeen = event => {
    const id=event?.source;
    if(!enabled || !Object.hasOwn(names,id))return;
    seen.add(id);
    if(event.state)sessions.update(event,Date.now()/1000);
    showActivity();
  };
  window.inkToolResult = reply => {
    if(!enabled)return;
    clearTimeout(timer);
    pending='';
    if(Array.isArray(reply?.profiles)){
      models=reply.profiles.filter(item=>item && Object.hasOwn(names,item.id));
      if(Array.isArray(reply.seen)){
        seen.clear();
        for(const id of reply.seen)if(Object.hasOwn(names,id))seen.add(id);
      }
      for(const item of models)if(item.status!=='linked'){
        sessions.update({state:'idle',source:item.id},Date.now()/1000);
      }
      error=models.some(item=>item.failed)?'failed':'';
      ready=true;
    }else error='unavailable';
    paint();
  };
  // Opening the settings window on another tab must not inspect any tool.
  function detectIfVisible() {
    if(enabled && !ready && !pending && !error && !panel.closest('[hidden]'))request('inspect');
  }
  const observer=new MutationObserver(detectIfVisible);
  for(const node of [panel,panel.closest('[data-section]')])if(node)observer.observe(node,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('ink-language',paint);
  window.InkTools={
    bind(info) {
      clearTimeout(timer);clearTimeout(expiry);
      sessions.update({state:'idle',reset:true},Date.now()/1000);
      pending=error='';models=[];ready=enabled=false;
      seen.clear();
      for(const id of info?.seen||[])if(Object.hasOwn(names,id))seen.add(id);
      $('tool-manual').open=false;
      paint();
    },
    refresh(value) {
      if(enabled!==value){enabled=value;paint();}
      detectIfVisible();
    }
  };
  paint();
})();
