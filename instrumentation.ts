/** The kit starts with the app, so texts that waited since before a restart go out without a visit. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') await (await import('./lib/kit')).kit.ready().catch(() => {});
}
