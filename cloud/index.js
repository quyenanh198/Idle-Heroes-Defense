// Entry of the Worker. Saves live in the SQLite database of one Durable Object, as in Chat, so there is no database to create by hand.
import { DurableObject } from 'cloudflare:workers';
import schema from './schema.sql';
import worker from './worker.js';

export class DefenseStore extends DurableObject {
  constructor(state, env) {
    super(state, env);
    state.storage.sql.exec(schema);
  }

  /**
   * @param {string} sql
   * @param {any[]} args
   */
  query(sql, args) {
    return this.ctx.storage.sql.exec(sql, ...args).toArray();
  }
}

/** The part of the D1 interface that worker.js uses, on top of the object. */
function database(store) {
  const statement = (sql, args) => ({
    bind: (...values) => statement(sql, values),
    first: async () => (await store.query(sql, args))[0] ?? null,
    all: async () => ({ results: await store.query(sql, args) }),
    run: async () => {
      await store.query(sql, args);
      return { success: true };
    },
  });
  return { prepare: (sql) => statement(sql, []) };
}

export default {
  fetch(request, env) {
    return worker.fetch(request, { ...env, DB: database(env.STORE.get(env.STORE.idFromName('main'))) });
  },
};
