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
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## App architecture
- Use TanStack Start file-based routing and client-side Web Speech/Web Audio for the web prototype; operating-system control is outside the browser's scope.
- Keep command matching and playback transitions in a client-safe module so all input paths use the same tested rules.
- Keep the Windows companion sources in `windows/` and package them as a fixed download; its loopback endpoint must require the per-run pairing token and allow only defined media actions so web recognition can control Windows without exposing an unauthenticated system-control API.
- For each user-visible release, increment the affected version and replace its short notes in `src/lib/releases.ts`; for Windows also increment `$VoxWindowsVersion`, rebuild the ZIP and `src/lib/windows-package.server.ts`, so installed clients can detect published changes accurately. Windows updates must fetch only the pinned immutable production origin, validate SHA-256 and exact archive entries, and never accept URLs or executable content from loopback callers.
