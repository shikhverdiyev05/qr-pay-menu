/** A free API server sleeps without visitors and needs about a minute to start. */
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

/**
 * Called by the cron jobs in vercel.json. The API sends the daily reports by itself once it is
 * awake, so this only knocks. It tells nothing and changes nothing, so it needs no secret.
 */
export async function GET() {
  const api = process.env.API_URL ?? 'http://127.0.0.1:4000';
  try {
    const res = await fetch(`${api}/readyz`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(55_000),
    });
    return Response.json({ awake: res.ok }, { status: res.ok ? 200 : 502 });
  } catch {
    return Response.json({ awake: false }, { status: 502 });
  }
}
