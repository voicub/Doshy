import Eyebrow from '@/core/components/ui/eyebrow';
import Rule from '@/core/components/ui/rule';

/** The head of a guest card: the small-capitals Doshy, the title in the serif and the engraved double rule under it. */
export default function GuestHead({ title }: { title: string }) {
  return (
    <header className="guest-head">
      <Eyebrow accent>Doshy</Eyebrow>
      <h1 className="guest-title">{title}</h1>
      <Rule variant="double" />
    </header>
  );
}
