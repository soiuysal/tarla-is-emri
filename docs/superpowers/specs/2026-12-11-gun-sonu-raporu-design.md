# End-of-day report e-mail (design)

Approved by the owner on 2026-12-11.

- **Why:** one mail per completed job is clutter. The owner wants at most one summary a day.
- **Goals:** a Turkish summary around 20:00 Europe/Istanbul; no mail on a day without job activity; nothing lost when a completion syncs late.
- **Non-goals:** UI toggle, HTML mail, driver mails.
- **Approaches:** (a) time trigger that reads `Kayitlar` since the previous report (picked: covers late sync); (b) filter by completion date (loses offline completions synced after 20:00); (c) keep per-job mails with a mail filter (still clutter).
- **Content:** completed since the previous report; jobs currently Başlandı / Yarım kaldı; count and da of due jobs still Yapılacak.
- **Switch:** `Ayarlar.gun_sonu_raporu`; only `Hayır` turns it off.
