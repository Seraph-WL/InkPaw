export default function inkpaw(pi) {
  const report=(event,kind)=>pi.on(event,(value,ctx)=>{
    send(typeof kind==='function' ? kind(value) : kind, {sessionID:ctx.sessionManager.getSessionId()});
  });
  report('agent_start','busy');
  report('tool_execution_start','tool');
  report('tool_execution_end',e=>e.isError?'failed':'resume');
  // agent_end can be followed by a retry. Only the settled event ends the turn.
  report('agent_settled',e=>e.aborted?'deleted':'idle');
  report('session_shutdown','deleted');
}
