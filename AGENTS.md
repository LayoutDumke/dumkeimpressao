<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep rework in a separate append-only ledger linked to the original service, with authenticated atomic database RPCs; this preserves billing, production counts and stock integrity under concurrent actions.
- Deduct replacement material when rework is registered, and never again at completion; the original spoiled print has already consumed stock.
- Printing-panel writes use authenticated row-locked RPCs with version checks and atomic audit entries; counters or stage reversals never automatically refund physically consumed material.
- Full-order deletion resolves all order items server-side with administrator authorization and an expected count; UI filters must never limit the deletion scope.
- Live sync: one app-wide realtime subscription in AppShell (src/lib/tempo-real.ts) with debounced query invalidation; avoids per-page channels and refetch bursts.
- Continuous production projects one service into printing and finishing columns using separate counters; finishing writes use the version-checked production RPC, never duplicate stock or billing, and cannot exceed printed units. Legacy orders adopt the guarded workflow on quantity registration.
