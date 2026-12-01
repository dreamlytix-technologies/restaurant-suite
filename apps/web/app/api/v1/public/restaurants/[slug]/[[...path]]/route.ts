// Same-origin public API for the browser.
// DATA_SOURCE=mock (default during the UI phase): answered by the in-memory mock store.
// DATA_SOURCE=api: proxied to API_ORIGIN — only /api/v1/public/* is exposed, never staff endpoints.
import { NextResponse, type NextRequest } from 'next/server';
import { RESTAURANT_SLUG, USE_MOCK } from '@/lib/api';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ slug: string; path?: string[] }> };

const err = (status: number, code: string, message: string, details?: unknown) =>
  NextResponse.json({ error: { code, message, details } }, { status });

async function mock(req: NextRequest, slug: string, path: string[]) {
  const m = await import('@/lib/mock/store');
  if (slug !== RESTAURANT_SLUG) return err(404, 'NOT_FOUND', 'Restaurant not found');
  const body = req.method === 'POST' ? await req.json().catch(() => null) : null;
  try {
    const [a, b, c] = path;
    if (req.method === 'GET' && !a) return NextResponse.json(m.restaurant);
    if (req.method === 'GET' && a === 'menu' && !b) return NextResponse.json({ categories: m.menu });
    if (req.method === 'GET' && a === 'availability') {
      const q = req.nextUrl.searchParams;
      return NextResponse.json(m.availability(q.get('date') ?? '', Number(q.get('guests'))));
    }
    if (a === 'reservations') {
      if (req.method === 'POST' && !b) return NextResponse.json(m.createReservation(body), { status: 201 });
      if (req.method === 'GET' && b && !c) {
        const r = m.getReservation(b);
        return r ? NextResponse.json(r) : err(404, 'NOT_FOUND', 'Reservation not found');
      }
      if (req.method === 'POST' && b && c === 'cancel') return NextResponse.json(m.cancelReservation(b, body?.phone));
    }
    if (req.method === 'POST' && a === 'contact' && !b) return NextResponse.json(m.submitContact(body), { status: 201 });
    return err(404, 'NOT_FOUND', 'Not found');
  } catch (e) {
    if (e instanceof m.MockError) return err(e.status, e.code, e.message, e.details);
    throw e;
  }
}

async function proxy(req: NextRequest, slug: string, path: string[]) {
  const origin = process.env.API_ORIGIN ?? 'http://localhost:4000';
  const url = `${origin}/api/v1/public/restaurants/${encodeURIComponent(slug)}${path.map((p) => `/${encodeURIComponent(p)}`).join('')}${req.nextUrl.search}`;
  try {
    const res = await fetch(url, {
      method: req.method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Forwarded-For': req.headers.get('x-forwarded-for') ?? '',
      },
      body: req.method === 'POST' ? await req.text() : undefined,
      cache: 'no-store',
    });
    return new NextResponse(res.status === 204 ? null : await res.text(), {
      status: res.status,
      headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json' },
    });
  } catch {
    return err(502, 'UPSTREAM_UNAVAILABLE', 'We could not reach the restaurant right now. Please try again.');
  }
}

async function handle(req: NextRequest, ctx: Ctx) {
  const { slug, path = [] } = await ctx.params;
  return USE_MOCK ? mock(req, slug, path) : proxy(req, slug, path);
}

export const GET = handle;
export const POST = handle;
