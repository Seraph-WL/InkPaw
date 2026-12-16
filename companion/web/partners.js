'use strict';
(() => {
  const page = document.querySelector('[data-section="系统"]');
  if (!page || document.getElementById('peer-room')) return;
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = 'partners.css';
  document.head.append(style);
  const catalog = new Map((window.InkPartnerCatalog || '').trim().split('\n').map(s => {
    const [zh, en, ja, tw, ko] = s.split('|'); return [zh, {zh, en, ja, 'zh-TW':tw, ko}];
  }));
  function tr(zh, en, variables = {}) {
    const lang = document.documentElement.lang;
    const value = catalog.get(zh)?.[lang] || (lang === 'en' ? en : zh);
    return value.replace(/\{(\w+)\}/g, (_, k) => Array.isArray(variables[k]) ? tr(...variables[k]) : variables[k] ?? '');
  }
  const copy = new WeakMap();
  function text(node, ...words) {
    copy.set(node, words); node.setAttribute('data-partner-label', '');
    node.textContent = tr(...words);
    return node;
  }
  new MutationObserver(() => { for (const node of page.querySelectorAll('[data-partner-label]')) node.textContent = tr(...copy.get(node)); })
    .observe(document.documentElement, {attributes: true, attributeFilter: ['lang']});
  function element(kind, parent, id) {
    const node = document.createElement(kind);
    if (id) node.id = id;
    parent.append(node);
    return node;
  }
  function section(id, zh, en) {
    const group = document.createElement('div');
    group.id = id; group.className = 'form-block ink-partners'; group.setAttribute('translate', 'no');
    page.querySelector(id==='peer-room'?'#panel-friends':'#panel-ai').append(group);
    text(element('h2', group), zh, en);
    const body = element('div', group); body.className = 'form-list surface-card';
    return body;
  }
  function hint(parent, zh, en) { const p = element('p', parent); p.className = 'hint'; return text(p, zh, en); }
  function field(parent, id, zh, en, kind = 'text') {
    const label = element('label', parent); label.className = 'partner-field';
    text(element('span', label), zh, en);
    const input = element(kind === 'textarea' ? 'textarea' : 'input', label, id);
    if (kind !== 'textarea') input.type = kind;
    input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('translate', 'no');
    return input;
  }
  function button(parent, id, zh, en, run) {
    const b = element('button', parent, id);
    b.type = 'button'; b.onclick = run;
    return text(b, zh, en);
  }
  function buttons(parent) { const row = element('div', parent); row.className = 'partner-buttons'; return row; }
  function status(parent, id) {
    const el = element('p', parent, id);
    el.className = 'partner-status'; el.setAttribute('role', 'status'); return el;
  }
  const native = value => window.webkit?.messageHandlers?.settings?.postMessage(value);

  const peerBox = section('peer-room', '好友联机', 'Join a friend');
  hint(peerBox, '连接码含房间密钥，请只发给邀请的人。联机仅分享猫咪动作，可另选共享“正在打字”状态。', 'The invitation contains the room key. Send it only to your friend. Share cat actions and optional typing activity.');
  const iceOptions = element('details', peerBox);
  text(element('summary', iceOptions), '跨网络连接（可选）', 'Across networks (optional)');
  hint(iceOptions, '同一局域网可留空。跨网可填写自己的 STUN 或 TURN 地址；受限网络通常需要 TURN。', 'Leave blank on a local network. Add your STUN or TURN server to cross networks. Restricted networks usually need TURN.');
  const iceURL = field(iceOptions, 'peer-ice-url', 'STUN / TURN 地址', 'STUN / TURN URL');
  iceURL.placeholder = 'turns:relay.example.com:5349';
  const iceUser = field(iceOptions, 'peer-ice-user', 'TURN 用户名', 'TURN username');
  const icePass = field(iceOptions, 'peer-ice-key', 'TURN 密码', 'TURN password', 'password');
  const localIP = field(iceOptions, 'peer-host-ip', '局域网邀请地址（多网卡时可指定 IPv4）', 'LAN invitation address (optional IPv4 for multiple interfaces)');
  localIP.placeholder = '192.168.1.20';
  const codeIn = field(peerBox, 'peer-input', '收到的邀请码或回应', 'Received invitation or reply', 'textarea');
  codeIn.maxLength = 65536;
  const actions = buttons(peerBox);
  const invite = button(actions, 'peer-invite', '创建邀请', 'Create invitation', () => pairing('offer'));
  const join = button(actions, 'peer-join', '加入邀请', 'Join invitation', () => pairing('answer'));
  const confirm = button(actions, 'peer-confirm', '应用回应', 'Apply reply', () => pairing('confirm'));
  const leave = button(actions, 'peer-leave', '断开', 'Disconnect', async () => {
    const room = lan;
    try { if (room?.connected) await lanSend(room, 252); }
    finally { if (lan === room) stop(); }
  });
  const codeOut = field(peerBox, 'peer-output', '发给好友的连接码', 'Code to send to your friend', 'textarea');
  codeOut.readOnly = true;
  const copyCode = button(buttons(peerBox), 'peer-copy', '复制连接码', 'Copy code', () => {
    codeOut.focus(); codeOut.select(); document.execCommand('copy');
  });
  const active = element('div', peerBox);
  const motionRow = buttons(active);
  const motions = [
    ['正在打字', 'Typing'], ['探头', 'Peek'], ['伸懒腰', 'Stretch'], ['眯眼', 'Squint'], ['打哈欠', 'Yawn'],
  ];
  motions.forEach((names, i) => { if (i) button(motionRow, 'peer-motion-' + i, ...names, () => sendMotion(i)); });
  const typingLabel = element('label', active); typingLabel.className = 'care-row';
  text(element('span', typingLabel), '同步“正在打字”（每两秒最多一次）', 'Share typing activity (at most once every two seconds)');
  const share = element('input', typingLabel, 'peer-typing'); share.type = 'checkbox';
  share.onchange = () => native({partnerShareTyping: !!share.checked && (channel?.readyState === 'open' || !!lan?.connected)});
  const peerStatus = status(peerBox, 'peer-status');
  let pc, channel, lan, busy = false, waiting = false, lastReceived = 0, generation = 0;
  function updatePeer() {
    const connected = channel?.readyState === 'open' || !!lan?.connected;
    invite.disabled = join.disabled = busy || !!pc || !!lan;
    confirm.disabled = busy || !waiting || !!connected;
    leave.disabled = !pc && !lan && !busy;
    codeIn.disabled = !!connected;
    active.hidden = !connected;
    codeOut.parentElement.hidden = copyCode.parentElement.hidden = !codeOut.value;
    for (const field of [iceURL, iceUser, icePass, localIP]) field.disabled = !!pc || !!lan;
  }
  function stop(error) {
    generation++;
    const old = pc; pc = null; channel = null; busy = waiting = false;
    if (lan) { native({partnerLan:{id:lan.id, cmd:'close'}}); lan = null; }
    if (old) old.close();
    if (share.checked) { share.checked = false; native({partnerShareTyping: false}); }
    codeIn.value = codeOut.value = ''; lastReceived = 0;
    text(peerStatus, ...(error || ['未联机', 'Offline']));
    updatePeer();
  }
  function encode(description) {
    const data = new TextEncoder().encode(JSON.stringify({type: description.type, sdp: description.sdp}));
    return 'inkpaw1.' + btoa(Array.from(data, b => String.fromCharCode(b)).join(''));
  }
  function decode(raw, type) {
    const s = raw.trim();
    if (!s.startsWith('inkpaw1.') || s.length > 65536) throw Error('code');
    let info;
    try { info = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.slice(8)), c => c.charCodeAt(0)))); }
    catch { throw Error('code'); }
    const media = typeof info?.sdp === 'string' && info.sdp.match(/^m=[^\r\n]+/gm);
    if (info?.type !== type || !media || media.length !== 1 || !/^m=application\s/.test(media[0]) || !/^a=fingerprint:/m.test(info.sdp)) throw Error('code');
    return {type, sdp: info.sdp};
  }
  function sendMotion(id) {
    if (channel?.readyState === 'open' && channel.bufferedAmount < 256) channel.send(Uint8Array.of(id));
    else if (lan?.connected) lanSend(lan, id);
  }
  function receivedMotion(id) {
    if (id >= motions.length || Date.now() - lastReceived < 350) return;
    lastReceived = Date.now(); native({partnerMotion: id});
    text(peerStatus, '好友 · {action}', 'Friend · {action}', {action: motions[id]});
  }

  // Local sessions use a fresh AES-256-GCM key distributed only in the out-of-band invitation.
  // Authenticate direction and monotonically increasing sequence before accepting an action.
  const b64 = bytes => btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
  const bytes64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function lanSend(room, kind) {
    if (!room.remote || !room.key || room.seq >= 0xffffffff) return;
    const clear = new Uint8Array(6), seq = ++room.seq;
    clear[0] = room.host ? 1 : 0; clear[1] = kind;
    new DataView(clear.buffer).setUint32(2, seq);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt({name:'AES-GCM', iv}, room.key, clear);
    if (lan === room) native({partnerLan:{id:room.id,cmd:'send',...room.remote,bytes:[...iv,...new Uint8Array(encrypted)]}});
  }
  function validAddress(ip, port) {
    return typeof ip === 'string' && /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) && ip.split('.').every(n=>String(Number(n))===n && Number(n)<256)
      && Number(ip.split('.')[0]) > 0 && Number(ip.split('.')[0]) < 224 && Number.isInteger(port) && port>0 && port<=65535;
  }
  async function openLan(host) {
    const attempt = generation;
    let remote = null, raw;
    if (host) {
      if (localIP.value.trim() && !validAddress(localIP.value.trim(), 1)) throw Error('address');
      raw = crypto.getRandomValues(new Uint8Array(32));
    }
    else {
      try {
        const token = codeIn.value.trim();
        if (token.length > 500 || !token.startsWith('inklan1.')) throw Error();
        const parsed = JSON.parse(atob(token.slice(8)));
        if (!validAddress(parsed.ip, parsed.port)) throw Error();
        raw = bytes64(parsed.key); if (raw.length !== 32) throw Error();
        remote = {ip:parsed.ip, port:parsed.port};
      } catch { throw Error('code'); }
    }
    if (!window.webkit?.messageHandlers?.settings || !crypto.subtle) throw Error('unavailable');
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt','decrypt']);
    if (generation !== attempt) return;
    lan = {id:crypto.randomUUID(), host, raw:host ? b64(raw) : '', key, remote, seq:0, lastSeq:0, lastSeen:Date.now(), connected:false};
    native({partnerLan:{id:lan.id,cmd:'open'}});
    text(peerStatus, '正在连接好友…', 'Connecting to your friend…');
    updatePeer();
  }
  function lanConnected(room) {
    if (room.connected) return;
    room.connected=true; room.raw=''; codeIn.value=codeOut.value='';
    text(peerStatus,'已连接','Connected'); updatePeer();
  }
  window.inkLanEvent = async event => {
    const room = lan;
    if (!room || room.id !== event.id) return;
    if (event.type === 'open') {
      if (room.host) {
        codeOut.value='inklan1.'+btoa(JSON.stringify({ip:localIP.value.trim() || event.ip,port:event.port,key:room.raw})); room.raw='';
        text(peerStatus,'把连接码私下发给好友，对方点击“加入邀请”即可。','Send this private code to your friend and ask them to select Join invitation.');
        updatePeer();
      } else await lanSend(room,250);
      return;
    }
    if (event.type === 'error') { stop(['无法打开本地连接。','Could not open the local connection.']); return; }
    if (event.type === 'pulse') {
      if (room.remote && Date.now()-room.lastSeen>30000) { stop(['好友连接超时，请重新邀请。','Connection timed out. Create a new invitation.']); return; }
      if (room.remote) await lanSend(room,room.connected?253:250);
      return;
    }
    if (event.type!=='packet' || !Array.isArray(event.bytes) || event.bytes.length!==34 || !validAddress(event.ip,event.port)) return;
    if (room.remote && (room.remote.ip!==event.ip || room.remote.port!==event.port)) return;
    const packet = Uint8Array.from(event.bytes);
    let clear;
    try { clear = new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:packet.subarray(0,12)},room.key,packet.subarray(12))); }
    catch { return; }
    if (lan!==room || clear.length!==6 || clear[0] !== (room.host?0:1)) return;
    if (room.remote && (room.remote.ip!==event.ip || room.remote.port!==event.port)) return;
    const seq=new DataView(clear.buffer).getUint32(2), kind=clear[1];
    if (seq<=room.lastSeq || (kind>=motions.length && ![250,251,252,253].includes(kind))) return;
    if (!room.connected && kind!==(room.host?250:251)) return;
    room.lastSeq=seq; room.lastSeen=Date.now();
    if (room.host && kind===250) { room.remote={ip:event.ip,port:event.port}; lanConnected(room); await lanSend(room,251); }
    else if (!room.host && kind===251) lanConnected(room);
    else if (kind===252) stop(['好友已断开，可重新邀请。','Disconnected. Create a new invitation to reconnect.']);
    else if (kind<motions.length && room.connected) receivedMotion(kind);
  };
  function attach(owner, dc) {
    if (pc !== owner || channel || dc.label !== 'inkpaw-actions-v1') { dc.close(); return; }
    channel = dc; dc.binaryType = 'arraybuffer';
    dc.onopen = () => {
      if (pc !== owner) return;
      busy = waiting = false; codeIn.value = codeOut.value = '';
      text(peerStatus, '已连接', 'Connected'); updatePeer();
    };
    dc.onclose = () => { if (pc === owner) stop(['好友已断开，可重新邀请。', 'Disconnected. Create a new invitation to reconnect.']); };
    dc.onmessage = e => {
      if (pc !== owner || !(e.data instanceof ArrayBuffer) || e.data.byteLength !== 1) return;
      const id = new Uint8Array(e.data)[0];
      receivedMotion(id);
    };
  }
  function makePeer() {
    if (!window.RTCPeerConnection) throw Error('unavailable');
    const raw = iceURL.value.trim(), servers = [];
    if (raw) {
      if (!/^(stun|turn|turns):[^\s@]+$/i.test(raw) || raw.length > 1024) throw Error('ice');
      const server = {urls: raw};
      if (/^turns?:/i.test(raw)) { server.username = iceUser.value; server.credential = icePass.value; }
      servers.push(server);
    }
    const owner = new RTCPeerConnection({iceServers: servers}); pc = owner;
    owner.ondatachannel = e => attach(owner, e.channel);
    owner.onconnectionstatechange = () => {
      if (pc === owner && owner.connectionState === 'failed') stop(['连接失败。请检查网络或配置 TURN 后重试。', 'Connection failed. Check your network or configure TURN.']);
    };
    return owner;
  }
  async function gather(owner) {
    if (owner.iceGatheringState !== 'complete') {
      await new Promise(resolve => {
        const done = () => { clearTimeout(timer); owner.removeEventListener('icegatheringstatechange', check); resolve(); };
        const check = () => { if (owner.iceGatheringState === 'complete' || pc !== owner) done(); };
        const timer = setTimeout(done, 9000);
        owner.addEventListener('icegatheringstatechange', check); check();
      });
    }
    if (pc !== owner) return;
    if (!/^a=candidate:/m.test(owner.localDescription?.sdp || '')) throw Error('nocandidate');
    codeOut.value = encode(owner.localDescription);
  }
  async function pairing(mode) {
    if (busy || (mode !== 'confirm' && pc)) return;
    let owner = pc; const attempt = generation;
    busy = true; updatePeer();
    try {
      if ((mode==='offer' && !iceURL.value.trim()) || (mode==='answer' && codeIn.value.trim().startsWith('inklan1.'))) {
        await openLan(mode==='offer'); return;
      }
      const remote = mode === 'offer' ? null : decode(codeIn.value, mode === 'confirm' ? 'answer' : 'offer');
      if (mode === 'confirm') {
        if (!owner || !waiting) throw Error('code');
        await owner.setRemoteDescription(remote); waiting = false;
      } else {
        owner = makePeer(); updatePeer();
        if (mode === 'offer') attach(owner, owner.createDataChannel('inkpaw-actions-v1'));
        else await owner.setRemoteDescription(remote);
        await owner.setLocalDescription(mode === 'offer' ? await owner.createOffer() : await owner.createAnswer());
        await gather(owner);
        if (pc !== owner) return;
        waiting = mode === 'offer';
      }
      if (pc === owner && channel?.readyState !== 'open') {
        if (mode === 'offer') text(peerStatus, '把连接码发给好友，再粘贴对方的回应。', 'Send the code to your friend, then paste their reply.');
        else if (mode === 'answer') text(peerStatus, '把回应码发给邀请方。', 'Send your reply code back to the inviter.');
        else text(peerStatus, '正在连接好友…', 'Connecting to your friend…');
      }
    } catch(e) {
      if (owner && pc !== owner) return;
      const errors = {
        address: ['请输入有效的 IPv4 地址，或留空自动选择。','Enter a valid IPv4 address or leave blank for automatic selection.'],
        code: ['连接码无效或类型不符。', 'Invalid code or incorrect code type.'],
        unavailable: ['当前浏览器组件不支持 WebRTC 联机。', 'This browser engine does not support WebRTC.'],
        ice: ['请填写有效的 STUN / TURN 地址。', 'Enter a valid STUN / TURN URL.'],
        nocandidate: ['未获得可用地址。请检查局域网权限，或配置 TURN 后重试。', 'No connection address available. Check local network access or configure TURN.'],
      };
      const msg = errors[e.message] || ['连接失败，请检查连接码和网络。', 'Connection failed. Check the code and network.'];
      if (mode === 'confirm' && waiting) text(peerStatus, ...msg); else stop(msg);
    } finally { if (generation === attempt && (!owner || pc === owner)) { busy = false; updatePeer(); } }
  }
  window.inkPartners = {typing() { if (share.checked) sendMotion(0); }};
  window.addEventListener('pagehide', () => stop());
  stop();

  const ai = section('partner-agent', 'AI 伙伴', 'AI companion');
  hint(ai, '只发送在这里提交的对话。服务地址、密钥和聊天记录仅在本次应用会话内使用。', 'Only messages submitted here are sent. Connection settings, the key and this chat stay in the current session.');
  const endpoint = field(ai, 'agent-url', '兼容服务的完整对话地址', 'Chat completions endpoint', 'url');
  endpoint.value = 'http://127.0.0.1:11434/v1/chat/completions';
  const model = field(ai, 'agent-model', '模型名称', 'Model name');
  model.placeholder = 'qwen2.5:3b'; model.maxLength = 256;
  const key = field(ai, 'agent-key', '密钥（按服务需要填写）', 'API key (if required)', 'password'); key.maxLength = 4096;
  const log = element('div', ai, 'agent-history'); log.setAttribute('role', 'log');
  log.setAttribute('aria-live', 'polite'); log.className = 'partner-history';
  const prompt = field(ai, 'agent-message', '向伙伴提问', 'Message your companion', 'textarea'); prompt.maxLength = 8000;
  const controls = buttons(ai);
  const submit = button(controls, 'agent-send', '发送', 'Send', ask);
  const clear = button(controls, 'agent-clear', '清空对话', 'Clear chat', resetChat);
  const aiStatus = status(ai, 'agent-status');
  let history = [], pending = null, question = '';
  function resetChat() {
    if (pending) return;
    history = []; log.replaceChildren(); prompt.value = '';
    text(aiStatus, '', '');
  }
  for (const input of [endpoint, model, key]) input.addEventListener('change', () => {
    if (!history.length) return;
    history = []; log.replaceChildren(); text(aiStatus, '', '');
  });
  function append(role, content) {
    const row = element('p', log);
    text(element('strong', row), ...(role === 'user' ? ['你', 'You'] : ['伙伴', 'Companion']));
    const body = element('span', row); body.setAttribute('translate', 'no'); body.textContent = content;
    while (log.childElementCount > 20) { copy.delete(log.firstChild.querySelector('strong')); log.firstChild.remove(); }
    log.scrollTop = log.scrollHeight;
  }
  function lock(locked) { for (const input of [submit, clear, endpoint, key, model, prompt]) input.disabled = locked; }
  function ask() {
    const content = prompt.value.trim();
    if (pending || !content) return;
    let url;
    try { url = new URL(endpoint.value.trim()); } catch {}
    if (!url || url.username || url.password || url.hash || !(url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)))) {
      text(aiStatus, '远程服务使用 HTTPS；本机服务可使用 HTTP。', 'Use HTTPS for a remote service or HTTP for localhost.'); return;
    }
    if (!model.value.trim() || !/^[!-~]*$/.test(key.value)) { text(aiStatus, '请检查模型名称和密钥。', 'Check the model name and API key.'); return; }
    if (!window.webkit?.messageHandlers?.settings) { text(aiStatus, '请在桌面应用内使用 AI 伙伴。', 'Open the desktop app to chat.'); return; }
    const messages = [...history.slice(-14), {role: 'user', content}];
    const encoder = new TextEncoder();
    while (messages.length > 1 && messages.reduce((n, entry) => n + encoder.encode(entry.content).length, 0) > 120000) messages.splice(0, 2);
    pending = crypto.randomUUID(); question = content; lock(true);
    text(aiStatus, '正在等待伙伴回复…', 'Waiting for a reply…');
    native({partnerChat: {id: pending, endpoint:url.href, model:model.value.trim(), key:key.value, messages}});
  }
  window.inkPartnersReply = result => {
    if (!pending || result.id !== pending) return;
    pending = null; lock(false);
    if (typeof result.text === 'string' && result.text) {
      history.push({role:'user',content:question}, {role:'assistant',content:result.text}); history = history.slice(-14);
      append('user', question); append('assistant', result.text); prompt.value = '';
      text(aiStatus, '', ''); native({partnerMotion: 1});
    } else if (/^HTTP [0-9]{3}$/.test(result.error)) {
      text(aiStatus, '服务返回 {status}，请检查地址、模型和密钥。', '{status} from provider. Check the endpoint, model and key.', {status:result.error});
    } else {
      const invalid = result.error === 'response' || result.error === 'oversize';
      text(aiStatus, ...(invalid ? ['服务未返回支持长度的文本答复。', 'The provider did not return a supported text response.'] : ['未能完成请求，请检查服务配置后重试。', 'Request failed. Check the provider settings and retry.']));
    }
    question = '';
  };
})();
