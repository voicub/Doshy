'use client';
import ImportFileBlock from './import-file-block';
import ImportReview from './import-review';
import NorthBlock from './north-block';

/** The review of a read drawing: the shell hands it to the floor plan panel as its top slot. */
export const FloorImportReview = ImportReview;

/** The file box and north: the panel's bottom slot. */
export default function FloorImportExtras() {
  return (
    <>
      <ImportFileBlock />
      <NorthBlock />
    </>
  );
}
