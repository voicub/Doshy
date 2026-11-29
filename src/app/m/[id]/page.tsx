import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import MobileViewer from '@/app/_shell/mobile-viewer';

// A mobile dashboard (docs/mobile.md): never indexed. The manifest is this dashboard's own, so "Add to Home Screen" opens it (not the 3D home).
export const dynamic = 'force-dynamic';

const ID = /^[1-9]\d{0,9}$/;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: 'Doshy',
    robots: { index: false, follow: false },
    ...(ID.test(id) ? { manifest: `/m/${id}/manifest.webmanifest` } : {}),
  };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  return <MobileViewer id={Number(id)} />;
}
