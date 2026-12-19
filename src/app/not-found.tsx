import Link from 'next/link';
import Eyebrow from '@/core/components/ui/eyebrow';
import Plate from '@/core/components/ui/plate';
import Rule from '@/core/components/ui/rule';
import './not-found.css';

/** A page that does not exist (an unknown address, a mobile dashboard that was removed): the same quiet plate as the guest pages, in the theme in force, instead of the framework's bare 404. */
export default function NotFound() {
  return (
    <main className="nf-shell">
      <Plate as="section" ticks className="nf-card">
        <Eyebrow accent>Doshy</Eyebrow>
        <h1 className="nf-title">This page does not exist</h1>
        <Rule variant="double" />
        <p className="nf-note">The address may be mistyped, or the page was removed.</p>
        <Link href="/" className="btn primary nf-btn">
          Open your home
        </Link>
      </Plate>
    </main>
  );
}
