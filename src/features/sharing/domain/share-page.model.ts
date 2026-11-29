/** The pages of the Share dialog (`menu` is the list of them). Each page's component is registered in the shell (src/app/_shell/share-pages.tsx). */
export type SharePage = 'menu' | 'snapshot' | 'video' | 'pack' | 'link';

/** What the Share dialog hands each page. A page draws only its body: the dialog supplies the title, the close button and the way back to the list. */
export type SharePageProps = {
  /** Back to the list of things to share. */
  onBack: () => void;
  /** Close the whole dialog (for example while a picture is being taken: the dialog gets out of the way). */
  onClose: () => void;
  /** The plan a link is about (null = the plan on screen). */
  planId: number | null;
};
