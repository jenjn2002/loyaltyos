# Program Book source review and company decisions

Source: original `091126 Credit Program Rule Book.pdf` (16 pages), read without modification.

| Item | Source | Implementation / latest decision |
| --- | --- | --- |
| P expiry per Seed batch | §7.4 p9; Seed/Bulk Seed table p13 | Choose an expiry date for each manual or selected-member P Seed; remove preset/default controls. CSV and recurring Events retain duration support. |
| Cash threshold | §7.2 p9; anti-abuse table p13; §16.4 p15 explicitly say “minimum” | Company chat now requests a maximum. Enforce an upper bound per redemption, retaining the configured value under the renamed setting. |
| Receipt cycle | §7.1–7.2 p9; Manage redemption timing p13 | Monthly, quarterly, twice yearly or annual; redemption open throughout; actual receipt on a fixed day. |
| First receipt cycle starts on | No specific field prescribed | Current implementation anchor. Await company proposal before changing. |
| Receipt day within each cycle | Fixed day required; numeric offset not prescribed | Current implementation uses 1-based day offset from the anchor, clamped in shorter periods. Await company proposal. |
| Requests after receipt day | PDF does not explicitly describe rollover | Current implementation chooses next cycle's receipt day. Await decision. |
| Credit value versions | §7.2 p9; Manage Credit value p13 | Effective-dated versions and immutable cash snapshots. Allow adding a missing earlier date, reject duplicate effective instants. |

Current behavior example (unchanged): monthly, anchor 1 December, day 25 → receipt 25 December; a request on 26 December gets 25 January. Anchor 10 December, day 5 → receipt 14 December. This offset representation is why the two current fields may be confusing; the PDF leaves the UI representation to the product design.
