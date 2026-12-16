'use strict';

// Copy into user-level configuration only. The token grants access to the local agent.
window.InkAgentConfig = function (client, kind, agentInfo, scriptPath = '') {
  const {port, token} = agentInfo || {};
  if (!['claude', 'codex', 'cursor'].includes(client) || !['hook', 'mcp'].includes(kind)
      || !Number.isInteger(port) || port < 1 || port > 65535
      || typeof token !== 'string' || !/^[a-f0-9]{32}$/i.test(token)
      || typeof scriptPath !== 'string') return '';

  const path = scriptPath.trim();
  if (path && (!/^(?:\/|[A-Za-z]:[\\/])/.test(path) || /[\x00-\x1f\x7f]/.test(path))) return '';
  const command = path ? 'node' : 'npx';
  const args = path ? [path] : ['-y', 'inkpaw-mcp'];
  const env = {INKPAW_PORT: String(port), INKPAW_TOKEN: token};
  const json = value => JSON.stringify(value, null, 2);
  if (kind === 'mcp') {
    if (client === 'codex') return [
      '[mcp_servers.inkpaw]',
      'command = ' + JSON.stringify(command),
      'args = ' + JSON.stringify(args),
      '[mcp_servers.inkpaw.env]',
      'INKPAW_PORT = "' + port + '"',
      'INKPAW_TOKEN = "' + token + '"',
    ].join('\n');
    return json({mcpServers: {inkpaw: {command, args, env}}});
  }

  // Hook commands go through a shell. Reject expansion characters across sh, cmd and PowerShell.
  if (/["“”„‟$`%!]/.test(path) || path.endsWith('\\')) return '';
  const run = path ? 'node "' + path + '"' : 'npx -y inkpaw-mcp';
  const hook = state => run + ' --hook ' + state + ' ' + port + ' ' + token;
  if (client === 'cursor') {
    return json({version: 1, hooks: {
      beforeSubmitPrompt: [{command: hook('thinking')}],
      afterFileEdit: [{command: hook('coding')}],
      postToolUseFailure: [{command: hook('error')}],
      stop: [{command: hook('done')}],
      sessionEnd: [{command: hook('idle')}],
    }});
  }
  const on = state => [{hooks: [{type: 'command', command: hook(state), timeout: 3}]}];
  const hooks = {
    UserPromptSubmit: on('thinking'),
    PreToolUse: on('coding'),
    PermissionRequest: on('waiting'),
    Stop: on('done'),
    SessionEnd: on('idle'),
  };
  if (client === 'claude') hooks.PostToolUseFailure = on('error');
  return json({hooks});
};
