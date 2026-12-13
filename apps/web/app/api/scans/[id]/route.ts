// GET /api/scans/:id → { status, report?, queuePosition? } (PLAN §11). The report page polls it every 1.5 s.
import { db } from '../../../../lib/db.ts';
import { fail, getScan } from '../../../../lib/scans.ts';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const scan = await getScan(db(), (await params).id);
    if (!scan) return fail(404, 'not_found', 'No scan with this id.');
    return Response.json(scan, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('GET /api/scans/:id', error);
    return fail(500, 'internal', 'Something went wrong. Please try again.');
  }
}
