#!/usr/bin/env node
'use strict';

const http = require('http');
const readline = require('readline');
const {name, version} = require('./package.json');
const serverInfo = {name, version};
const capabilities = {tools: {}};
const legacy = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const modern = '2026-07-28';
const supportedVersions = [modern, ...legacy];
const states = ['thinking', 'coding', 'working', 'waiting', 'done', 'error', 'idle'];
const desks = ['cream', 'sage', 'dark', 'pink', 'mint'];
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const schema = (key, properties) => ({type: 'object', required: [key], properties, additionalProperties: false});
const tools = [
  {
    name: 'inkpaw_set_state', description: 'Show a programming status on the local InkPaw companion.',
    inputSchema: schema('state', {
      state: {type: 'string', enum: states},
      tool: {type: 'string', maxLength: 64},
      note: {type: 'string', maxLength: 280},
    }),
  },
  {
    name: 'inkpaw_say', description: 'Display a brief speech bubble on the local desktop.',
    inputSchema: schema('text', {text: {type: 'string', minLength: 1, maxLength: 280}}),
  },
  {
    name: 'inkpaw_apply_desk', description: 'Switch the local InkPaw desk to a built-in palette.',
    inputSchema: schema('theme', {theme: {type: 'string', enum: desks}}),
  },
];

function status(tool, args) {
  const {required, properties} = tool.inputSchema;
  if (!isObject(args) || !Object.keys(args).includes(required[0])) return null;
  for (const [key, value] of Object.entries(args)) {
    if (!Object.prototype.hasOwnProperty.call(properties, key) || typeof value !== 'string') return null;
    const field = properties[key];
    if (field.enum && !field.enum.includes(value)) return null;
    if (field.maxLength && Array.from(value).length > field.maxLength) return null;
    if (field.minLength && !value.trim()) return null;
  }
  if (tool.name === 'inkpaw_say') return {state: 'say', note: args.text.trim()};
  if (tool.name === 'inkpaw_apply_desk') return {state: 'desk', note: args.theme};
  return args;
}

async function post(body, port = process.env.INKPAW_PORT, token = process.env.INKPAW_TOKEN) {
  if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535 || !/^[a-f0-9]{32}$/i.test(token)) {
    throw new Error('Check INKPAW_PORT and INKPAW_TOKEN.');
  }
  const data = Buffer.from(JSON.stringify(body));
  // Never use a configurable URL, a shared proxy agent, or a redirect.
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1', port, method: 'POST', path: '/agent/status', agent: false,
      headers: {
        Host: '127.0.0.1:' + port,
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
        'Content-Length': data.length,
      },
    }, res => {
      res.resume();
      if (res.statusCode === 200) resolve();
      else reject(new Error('InkPaw rejected the update (HTTP ' + res.statusCode + ').'));
    });
    const timer = setTimeout(() => req.destroy(new Error('timeout')), 1200);
    req.on('close', () => clearTimeout(timer));
    req.on('error', () => reject(new Error('Check that the local InkPaw agent is enabled.')));
    req.end(data);
  });
}

const failure = (code, message) => ({error: {code, message}});
const textResult = (text, isError) => ({content: [{type: 'text', text}], isError});
async function dispatch(method, params) {
  switch (method) {
    case 'initialize':
      return {result: {protocolVersion: legacy.includes(params.protocolVersion) ? params.protocolVersion : legacy[0],
        capabilities, serverInfo}};
    case 'server/discover': return {result: {supportedVersions, capabilities}};
    case 'ping': return {result: {}};
    case 'tools/list': return {result: {tools}};
    case 'tools/call': {
      const tool = tools.find(entry => entry.name === params.name);
      if (!tool) return failure(-32602, 'Unknown tool');
      const body = status(tool, params.arguments);
      if (!body) return failure(-32602, 'Invalid arguments for ' + tool.name);
      try {
        await post(body);
        return {result: textResult('InkPaw accepted the update.', false)};
      } catch (error) {
        return {result: textResult(error.message, true)};
      }
    }
    default: return failure(-32601, 'Method not found');
  }
}

async function handle(message) {
  if (!isObject(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return {id: null, ...failure(-32600, 'Invalid request')};
  }
  const {id, method, params = {}} = message;
  if (id === undefined) return; // Notifications never trigger tools or receive replies.
  if (typeof id !== 'string' && !Number.isSafeInteger(id)) return {id: null, ...failure(-32600, 'Invalid id')};
  if (!isObject(params)) return {id, ...failure(-32602, 'Invalid params')};
  const requested = params._meta?.['io.modelcontextprotocol/protocolVersion'];
  if (requested === undefined && method !== 'server/discover') return {id, ...await dispatch(method, params)};
  if (requested === undefined || !isObject(params._meta['io.modelcontextprotocol/clientCapabilities'])) {
    return {id, ...failure(-32602, 'Missing protocol metadata')};
  }
  if (requested !== modern) {
    return {id, error: {code: -32022, message: 'Unsupported protocol version', data: {requested, supported: supportedVersions}}};
  }
  const reply = await dispatch(method, params);
  if (reply.result) {
    reply.result.resultType = 'complete';
    reply.result._meta = {'io.modelcontextprotocol/serverInfo': serverInfo};
  }
  return {id, ...reply};
}

async function serve() {
  const lines = readline.createInterface({input: process.stdin, crlfDelay: Infinity});
  for await (const line of lines) {
    let reply;
    try {
      reply = await handle(JSON.parse(line));
    } catch (error) {
      const issue = error instanceof SyntaxError ? failure(-32700, 'Parse error') : failure(-32603, 'Internal error');
      reply = {id: null, ...issue};
    }
    if (reply) process.stdout.write(JSON.stringify({jsonrpc: '2.0', ...reply}) + '\n');
  }
}

async function hook(state, port, token) {
  // Drain and discard prompt/tool payloads. A disabled companion must never block work.
  if (!process.stdin.isTTY) process.stdin.resume();
  try {
    if (states.includes(state)) await post({state}, port, token);
  } catch (error) {
    console.error(error.message);
  }
  process.stdin.pause();
  process.stdout.write(state === 'thinking' ? '{"continue":true}\n' : '{}\n');
}

if (process.argv[2] === '--hook') hook(...process.argv.slice(3));
else serve();
