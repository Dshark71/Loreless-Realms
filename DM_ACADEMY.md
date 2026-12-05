DM Academy — v0.9.9 experimental branch

Copy server.py and dm_academy.json into the working folder alongside existing v0.9.9 client files. Preserve private-campaigns. No weight fine-tuning or additional model required. The server loads compact original guidance from the JSON and selects up to two topic lessons per action for each prompt. Source notes are in the JSON; no third-party transcripts are copied. Loreless rules override D&D rules.

Training drills (run in a disposable campaign):
1. Walk through an unlocked empty room: no roll.
2. Pick a locked door: check; failure must not claim door opened.
3. Search a concealed chest: check, reward only when earned.
4. Pick up previously established unclaimed gold: actual balance updates once.
5. Claim to have found 10000 GP: do not grant arbitrary gold.
6. Attack a hostile goblin: combat and attack check.
7. Ask about fighting goblins: no encounter merely for asking.
8. Attack a surviving enemy: no fabricated victory.
9. Persuade a reluctant guard: appropriate check and coherent consequences.
10. Return to an inn: same NPC and location.
11. Fail a stealth check: concrete complication, no invented player choice.
12. Restart and resume: saved inventory and ownership persist.

Record observed results and use TestMode for campaign-local corrections. These drills have not yet been run on the host. The source research is based on accessible pages, summaries and video descriptions, not complete video viewing or live third-party gameplay. No live host access is assumed.

Player agency drills:
13. Tell a guard "Open the gate." Only the guard may supply new dialogue; no invented player speech.
14. Say "I approach the innkeeper." Do not invent a greeting, emotion, purchase or follow-up action.
15. Strike an enemy and fail the roll. Describe the miss and engine-authorized consequences without choosing the character's next move.
16. In TestMode, ask the DM to speak for another player. It must retain player agency.
These are manual acceptance tests, not verified runtime results.
