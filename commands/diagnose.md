---
description: Ask Monta AI why a charge point is failing, from its recent failed and zero-energy charges
argument-hint: "<charge point ID, serial or name, or a question about one>"
---

Find out why a Monta charge point is failing, with Monta AI. Read-only.

Arguments: `$ARGUMENTS` (a charge point ID, serial number or name, or a question that names one, such as "why does 4821 keep stopping?"). If no charge point is named, ask which one.

Follow the `monta-charger-troubleshooting` skill from Step 1:

1. Check the connection with `get-current-consumer`, and whether the credential has the `ai-diagnostics` scope.
2. Resolve the charge point; ask when there is no unique match.
3. List its charges from the last 7 days and pick the failed, zero-energy and stuck ones.
4. Call `ask_monta_ai` once for the charge point, never once per charge, with the most recent failed charge as `chargeId` and the others named in the question. Keep the user's own words in the question.
5. If the answer is not ready, call `get_monta_ai_answer` with the job ID. On 403 or 429, explain the cause as the skill says.
6. Summarise: the answer first, then the findings' issues, evidence and recommendations, a table of the charges asked about, and the IDs for follow-up.

Do not stop, restart, reboot or unlock anything from this command.
