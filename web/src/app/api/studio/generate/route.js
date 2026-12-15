import { NextResponse } from 'next/server';
import { cfFetch } from '@/lib/cfApi';

export async function POST(request) {
  try {
    const form = await request.formData();
    const res = await cfFetch('/studio/generate', {
      method: 'POST',
      body: form,
    });
    const data = await res.json().catch(() => ({ error: 'Generation failed' }));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: 'Could not reach the image service' }, { status: 502 });
  }
}
