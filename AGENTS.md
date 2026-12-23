<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Inventory merge happens in the `add_inventory_item` database function with unique indexes, so concurrent devices can't double-create rows; coded rows match on batch + code/color/discount/conditions/notes, while uncoded rows retain the full name/category/color/discount/conditions/notes identity. Keep `src/lib/inventory-rules.ts` in sync with it.
- Inventory data is read in the browser with the signed-in Supabase session (app renders inside `<ClientOnly>`), because every row is per-account under RLS.
- Product photos live in the private `liquidation-images` bucket under `<userId>/<batchId>/`; display via signed URLs, never public URLs.
- Excel export is generated client-side with exceljs (lazy-imported) and embeds images as PNG, aspect ratio preserved.
- Unsynced entries are queued in IndexedDB (`src/lib/offline-queue.ts`) and replayed on `online`.
- Internal username login maps plain usernames to `<username>@noibo.thanhlyft.vn` in `src/lib/auth-identifier.ts` and strips that suffix for display.
- Shared condition/defect tags live in `public.inventory_conditions` (per owner via RLS) and are auto-populated by a trigger on `inventory_items`, so newly added tags stay available across all batches even if older rows or batches are deleted.
- Product search (`src/lib/inventory-search.ts`) normalizes Vietnamese diacritics, matches every word across name/code/category/color/discount/conditions/notes with exact `%` filtering, and groups in-stock matches by batch so users can locate items across batches.
- The `/xem-hang` catalog uses a separate anonymous client and the read-only `public_catalog_items` projection; never modify management routes or expose inventory notes, owner IDs or other accounts through the catalog. Approved source selection lives in the projection trigger, not client-side filters.
- Public catalog removals become sanitized unlisted tombstones so INSERT/UPDATE realtime subscriptions refresh deletions without revealing private rows or relying on DELETE events.
