# Catalog: furniture, decor and kit pieces

The furniture catalog is built from boxes, cylinders, spheres and lathes (no model files). This page says where it lives and the rules that keep saved plans loading. The feature is `src/features/catalog`.

## Layout

| Layer | What |
|---|---|
| `domain/` | The registry `catalog.utils.ts` (`CATALOG`, `KINDS`, `CATEGORIES`, `Def`, `Part`) assembled from the data files `catalog-*.utils.ts`, `decor/*.utils.ts` and `animals/*.utils.ts`; the kit helpers (`part-kit`, `parts-kit`, `decor/kit`, `animals/kit`, `catalog-base-kit`); search (`catalog-search.utils.ts`); custom pieces (`custom-catalog.utils.ts`: the `CustomPiece` model, cleaning of stored input, `syncCatalog` that mirrors them into `CATALOG`); packs (`piece-share*.utils.ts`); the part drawing helpers that do not need React (`part-geometry`, `part-materials`, `part-merge`, `part-bake`); plan templates and additions; the persistence port (`custom-catalog.repository.interface.ts`), the symbols (`catalog.types.ts`) and `catalog.module.ts`. Pure data and functions: no DI. |
| `data/` | `CustomCatalogRepository`: the document of the user's own pieces (`housey-custom`, kind `pieces`, version 1) through the plan sync storage. |
| `application/` | `custom.store.ts` (`useCustom`: pieces and favourites, persisted through the repository, mirrored into `CATALOG` and the plan items), `use-catalog-list.ts`, `use-parts-editor.ts`, `use-model-source.ts`. |
| `presentation/` | The drawer (`catalog-drawer.tsx` and its cards, chips, filters, search, lines, own pieces), the piece builder and its scene, the model import dialog, `item-parts.tsx` (draws a piece's parts in 3D), `pack-thumb.tsx`. The dialog shell and the `Step` field are shared UI in `src/core/components/ui` (`piece-dialog`, `step-field`). |

Other features read the owner's pieces through `custom.store` (listed in the shared kernel of `scripts/arch/eslint-plugin.mjs`, like `item-parts` and `pack-thumb`).

## Rules

- A kind id and the `w`, `d`, `h` of a `Def` never change: saved plans store kinds and sizes. `catalog-bounds-golden.json` (never edited) and `test/features/catalog/domain/catalog-bounds.utils.test.ts` hold every kind's size and silhouette.
- A custom piece is untrusted input on every load (`cleanCustomState`); its kind starts with `my_`.
- Number plates (`plate*`, `plate-texture`) belong to the cars feature; `catalog-cars` only registers the car kinds.
