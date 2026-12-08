# Integration roadmap

Build one useful adapter at a time. Obsidian is the knowledge/context store; source services retain their own authoritative data. Every imported record needs a source ID or URL, capture time, content hash and an idempotency key. Saving a source does not mean the user read or mastered it.

| Adapter | Useful first slice | Required access / unresolved boundary |
|---|---|---|
| Anki | Source-linked card creation, edits, review counts and gap analysis from selected Obsidian notes | Reuse the existing AnkiConnect bridge; desktop/headless runtime and Sync must be separately verified. Anki holds tests; the vault holds explanations. Reviews must record actual user answers, never invented performance. |
| Garmin | Read activity and wellness summaries with timestamps and metric provenance | Verify eligibility and scope of Garmin's Personal API for the owner's account; otherwise use supported exports. No health data goes into a public vault layer. |
| Calo | Read delivered meals and nutrition summaries | Confirm the exact meal-service app and supported data access. No verified public API is claimed. Do not confuse similarly named calorie apps. |
| Kindle | Link reading context, highlights, locations and vocabulary to book/source notes | Verify access for the actual device and Send-to-Kindle documents. Online notebook availability does not establish access to every personal document. Full books and DRM access are not implied. |
| X | Import bookmarks with provenance; prepare tweet drafts | Use approved user-context API access where available. Publishing is a separate explicit action; preparing a draft never publishes it. |
| YouTube | Import selected watch-history records, retrieve available source material, draft distilled notes | Watch history is not exposed through the ordinary Data API; supported account exports or a separately authorized capture path are needed. Watched is not learned; mark processed only after a verified vault write. |

These adapters are plans, not implemented tools. First implement read-only discovery and a bounded sample import. Add mutations only with approval, upstream idempotency, retry classification, conflict handling and recovery tests. Keep one integration's credentials and failures isolated from the others. Do not make purchases, scrape authenticated accounts or schedule ingestion as part of installing this template.

Sources: [Garmin developer FAQ](https://developer.garmin.com/gc-developer-program/enterprise/program-faq/), [X bookmarks](https://docs.x.com/x-api/posts/bookmarks/introduction), [YouTube Data API revision history](https://developers.google.com/youtube/data/revision_history), [AnkiConnect](https://git.sr.ht/~foosoft/anki-connect).
