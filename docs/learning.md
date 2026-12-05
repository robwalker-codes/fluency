# Learning specification v1

## Facts and evidence

The first operand identifies the times table. The ordered key `7x8` indexes one profile. Its relationship key uses the smaller operand first. The scheduler considers evidence from the reverse orientation when weighting candidates. Only direct attempts contribute to a fact's score. Untested scores are null.

Attempts are replayed in UTC timestamp order with an identifier tie break. A lifetime profile counts correct and incorrect responses, accuracy, current and best runs, dates, typical response time, successful days, review stage and longest successful interval. Reports use the median of correct responses with valid timing. A null time means the response remains useful accuracy evidence.

## Scoring

Recent accuracy uses the last ten attempts. Automaticity uses valid correct times within that same window. The speed curve interpolates through 2, 3, 4, 5, 8 and 12 seconds at 100%, 80%, 60%, 40%, 20% and 0%. Times outside the curve take the nearest endpoint. The timing allowance divides measured milliseconds by the selected multiplier for scoring. Raw milliseconds remain available.

Retention is half the fraction of four additional successful UTC dates demonstrated after the first, plus half the fraction of a 30-day retrieval gap demonstrated. Both fractions are capped at one. A correct answer earns gap evidence only on or after its due review, following a prior success with no intervening exposure. A miss interrupts the gap. Elapsed calendar time alone earns no credit.

The initial composite is ten times the sum of 50% recent accuracy, 30% automaticity and 20% retention. Missing automaticity contributes zero and appears as unestablished in analysis. Fewer than three attempts caps the score at five. Fewer than three successful dates caps it at eight. A longest demonstrated interval below seven days caps it at nine. Full mastery requires ten recent correct answers, at least three valid timings within those ten, a median at the fastest threshold, five successful dates and a demonstrated 30-day interval. Other assessed scores cap at 9.9. Consecutive lapses also cap the score at the last successful profile's score less 0.5 per miss, with a floor of zero. This prevents a failed third attempt or a slow sample leaving the window from increasing competency.

Stored measurements retain their precision. The display truncates to one decimal to keep the displayed classification within the evidence band.

## Scheduling

The first 18 responses prioritise sampling untested ordered facts. Later draws redistribute the following weights proportionately among nonempty eligible categories.

| Class                                 | Score                              | Selection category | Weight |
| ------------------------------------- | ---------------------------------- | ------------------ | ------ |
| Not assessed                          | null                               | Untested           | 15     |
| Weak or emerging                      | below 3 or below 5                 | Weak               | 50     |
| Developing                            | 5 to below 7                       | Developing         | 25     |
| Strong, highly proficient or mastered | 7 to below 9, 9 to below 10, or 10 | Strong             | 10     |

Within a group, low scores, low recent accuracy, slow recall, a recent miss, time since assessment, reverse-orientation weakness and overdue reviews increase priority. Prior exposure reduces priority with a square-root factor. Exposure in the last six responses also reduces weight. The last three facts are ineligible. Before the category draw, the oldest eligible missed fact in the retry window takes priority. It normally returns after three intervening questions. This window spans sessions. A target table or fact receives a 65% priority draw when eligible. Weights, thresholds and review intervals are initial product heuristics in `src/domain/config.ts`.

The initial review interval is one day. Successful due reviews with calibrated automaticity of at least 60% advance through 1, 3, 7, 14, 30 and 60 days. A slow or untimed success holds the stage. A miss regresses one stage. Every exposure restarts the wait. UTC millisecond intervals avoid local daylight-saving transitions. System-clock changes can affect real-world interval estimates on a device without an external clock.

## Reports

The assessed mean averages scores across tested facts. The coverage-adjusted mean divides the sum by 144. Weak and emerging facts count as requiring improvement. Practice time sums measured response time. Interrupted responses have no measured duration. Session gains compare each practised fact with its pre-session evidence.

Daily history replays raw records using the current calibration and scoring version. Coverage, mastery and overall score are cumulative at the end of each practice day. Accuracy, median correct time and activity describe that day's answers. Discrete points represent observations, with no interpolated performance on missing dates. Fact trend plots sample up to approximately 100 checkpoints for long histories. The history table can reveal all earlier attempts.
