// The frame every view shares: title, path, icon, the responsive grid settings and its sections. A view with no section is null (it is left out of the dashboard).
export function viewOf(title, path, icon, sections) {
  const kept = sections.filter(Boolean);
  if (!kept.length) return null;
  return {
    title,
    path,
    icon,
    type: 'sections',
    max_columns: 4,
    dense_section_placement: true,
    sections: kept,
  };
}

/** The card with a YAML comment line right after its `type` (a comment cannot come first in a list item). */
export function noted(card, text) {
  const { type, ...rest } = card;
  return { type, '# Privacy:': text, ...rest };
}
