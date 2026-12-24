const actions = new Map([
  ['session.execution.started', 'busy'], ['session.execution.succeeded', 'idle'],
  ['session.execution.failed', 'failed'], ['session.execution.interrupted', 'deleted'],
  ['permission.asked', 'permission'], ['permission.replied', 'resume'],
  ['session.deleted', 'deleted']
]);

export default {
  id: 'inkpaw',
  setup(ctx) {
    const controller = new AbortController();
    const stream = async () => {
      for await (const event of ctx.event.subscribe({types:[...actions.keys()],signal:controller.signal})) {
        send(actions.get(event.type), event.data);
      }
    };
    void stream().catch(() => {});
    return () => controller.abort();
  },
  async server() {
    return { event: async ({event}) => {
      const p = event.properties;
      const kind = event.type === 'session.status' ? (p?.status?.type === 'busy' ? 'busy' : null)
        : event.type === 'session.error' ? 'failed'
        : event.type === 'session.idle' ? 'idle' : actions.get(event.type);
      send(kind, p);
    }};
  }
};
