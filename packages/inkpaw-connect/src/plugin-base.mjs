// InkPaw · managed local status adapter. Disconnect in InkPaw settings.
import { spawn } from 'node:child_process';
const executable = '__INKPAW_HELPER__';
const client = '__INKPAW_TOOL__';
// Serialize tiny event markers only. No transcript, messages, or tool input is queued.
let sending=false;
const queue=[];
function send(kind, data) {
  const session = data?.sessionID ?? data?.info?.id;
  if (!kind || typeof session !== 'string' || !session || session.length > 512 || data?.info?.parentID) return;
  if(queue.length>=24)queue.shift();
  queue.push({kind,session});
  if(!sending)next();
}
function next() {
  sending=!!queue.length;
  if(!sending)return;
  const {kind,session}=queue.shift();
  try {
    const child = spawn(executable, ['--inkpaw-event', client, kind], {
      windowsHide:true, stdio:['pipe','ignore','ignore'], timeout:1500
    });
    child.on('error',()=>{});
    child.once('close',next);
    child.stdin.on('error',()=>{});
    child.stdin.end(JSON.stringify({session_id:session}));
  } catch { next(); }
}
