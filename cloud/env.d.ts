// Just enough of the Workers runtime for the type check.
declare module 'cloudflare:workers' {
  export class DurableObject {
    constructor(state: any, env: any);
    ctx: any;
    env: any;
  }
}
declare module '*.sql' {
  const text: string;
  export default text;
}
