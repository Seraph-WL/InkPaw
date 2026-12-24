'use strict';

const assert = require('assert').strict;
const {execFile, exec} = require('child_process');
const http = require('http');
const path = require('path');
const cli = path.join(__dirname, 'cli.js');
const token = '0f'.repeat(16);
const requests = [];
const server = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const bytes = Buffer.concat(chunks);
  assert.equal(req.socket.remoteAddress, '127.0.0.1');
  assert.equal(req.method, 'POST');
  assert.equal(req.url, '/agent/status');
  assert.equal(req.headers.host, '127.0.0.1:' + server.address().port);
  assert.equal(req.headers['content-type'], 'application/json');
  assert.equal(req.headers['content-length'], String(bytes.length));
  assert.equal(req.headers['transfer-encoding'], undefined);
  assert.equal(req.headers.origin, undefined);
  requests.push(JSON.parse(bytes.toString()));
  res.statusCode = req.headers.authorization === 'Bearer ' + token ? 200 : 401;
  res.end(JSON.stringify({ok: res.statusCode === 200}));
});

global.window = {};
require('../../companion/web/agent-config.js');
const config = window.InkAgentConfig;
const request = (id, method, params) => ({jsonrpc: '2.0', id, method, params});
const call = (id, name, args) => request(id, 'tools/call', {name, arguments: args});

async function run(info) {
  const {command, args, env} = JSON.parse(config('claude', 'mcp', info, cli)).mcpServers.inkpaw;
  assert.equal(command, 'node');
  assert.deepEqual(args, [cli]);
  async function rpc(messages, overrides) {
    const output = await new Promise((resolve, reject) => {
      const proc = execFile(process.execPath, args, {timeout: 6000, env: {...process.env, ...env, ...overrides}},
        (err, stdout, stderr) => err || stderr ? reject(err || Error(stderr)) : resolve(stdout));
      proc.stdin.end(messages.map(m => typeof m === 'string' ? m : JSON.stringify(m)).join('\n') + '\n');
    });
    assert(!output.includes(token));
    return output.trim().split('\n').map(line => JSON.parse(line));
  }

  const _meta = {'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {}};
  const messages = [
    request(0, 'initialize', {protocolVersion: '2025-06-18', clientInfo: {name: 'test', version: '1'}, capabilities: {}}),
    request(undefined, 'notifications/initialized'), request(1, 'ping'), request(2, 'tools/list'),
    call(undefined, 'inkpaw_set_state', {state: 'idle'}),
    call(3, 'inkpaw_set_state', {state: 'coding', tool: 'Codex', note: '工具'}),
    call(4, 'inkpaw_say', {text: '🐾'.repeat(280)}),
    call('5', 'inkpaw_apply_desk', {theme: 'sage'}),
    request(6, 'server/discover', {_meta}),
  ];
  const replies = await rpc(messages);
  assert.deepEqual(replies.map(m => m.id), [0, 1, 2, 3, 4, '5', 6]);
  assert.equal(replies[0].result.protocolVersion, '2025-06-18');
  assert.deepEqual(replies[0].result.capabilities, {tools: {}});
  assert.deepEqual(replies[1].result, {});
  assert.deepEqual(replies[2].result.tools.map(t => t.name), ['inkpaw_set_state', 'inkpaw_say', 'inkpaw_apply_desk']);
  for (const {result} of replies.slice(3, 6)) assert.equal(result.isError, false);
  assert(replies[6].result.supportedVersions.includes('2026-07-28'));
  assert.deepEqual(requests, [{state: 'coding', tool: 'Codex', note: '工具'},
    {state: 'say', note: '🐾'.repeat(280)}, {state: 'desk', note: 'sage'}]);
  const working=await rpc([call(7,'inkpaw_set_state',{state:'working'})]);
  assert.equal(working[0].result.isError,false);
  assert.deepEqual(requests.pop(),{state:'working'});

  const bad = await rpc([
    '{', null, request(1, 'unknown'), call(2, 'unknown', {}), call(3, 'inkpaw_set_state', {state: 'say'}),
    call(4, 'inkpaw_say', {text: ' '}), call(5, 'inkpaw_apply_desk', {theme: 'file:///etc'}),
    call(6, 'inkpaw_set_state', {state: 'coding', tool: 'a'.repeat(65)}),
    call(7, 'inkpaw_say', {text: '🐾'.repeat(281)}), call(8, 'inkpaw_set_state', {state: 'done', url: 'http://remote'}),
  ]);
  assert.deepEqual(bad.map(m => m.error.code), [-32700, -32600, -32601, ...Array(7).fill(-32602)]);
  const update = [call(1, 'inkpaw_set_state', {state: 'idle'})];
  assert((await rpc(update, {INKPAW_TOKEN: ''}))[0].result.isError);
  assert.equal(requests.length, 3);
  assert((await rpc(update, {INKPAW_TOKEN: '1'.repeat(32)}))[0].result.content[0].text.includes('401'));
  assert.equal(requests.length, 4);

  const win = 'C:\\Program Files\\InkPaw\\cli.js';
  assert.equal(JSON.parse(config('cursor', 'mcp', info, win)).mcpServers.inkpaw.args[0], win);
  assert(config('codex', 'mcp', info, win).includes('args = ' + JSON.stringify([win])));
  assert(config('codex', 'mcp', info, '').includes('["-y","inkpaw-mcp"]'));
  assert.equal(config('codex', 'hook', info, '/tmp/$(id)/cli.js'), '');
  assert.equal(config('cursor', 'hook', info, 'cli.js'), '');
  assert.equal(config('claude', 'mcp', {...info, token: ''}, cli), '');

  for (const client of ['claude', 'codex', 'cursor']) {
    const {hooks} = JSON.parse(config(client, 'hook', info, cli));
    const cmd = client === 'cursor' ? hooks.beforeSubmitPrompt[0].command : hooks.UserPromptSubmit[0].hooks[0].command;
    const result = await new Promise((resolve, reject) => {
      const proc = exec(cmd, {timeout: 5000}, (err, stdout, stderr) => err || stderr ? reject(err || Error(stderr)) : resolve(stdout));
      proc.stdin.end('{"prompt":"private","tool_input":{"key":"sensitive"}}');
    });
    assert.deepEqual(JSON.parse(result), {continue: true});
    assert.deepEqual(requests.pop(), {state: 'thinking'});
  }
  console.log('InkPaw MCP and hook smoke tests passed');
}

server.listen(0, '127.0.0.1', () => {
  run({port: server.address().port, token})
    .catch(error => { console.error(error); process.exitCode = 1; })
    .finally(() => server.close());
});
