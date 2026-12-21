# Test set

The test set for choosing the models, as `models.md` describes. The ids
are those of the real Dataset in `data/seed/`. The producer checks that the Romanian questions sound like a person
in marketing, not like a translation.

## Interpret

The Expected column holds only the fields that differ from the defaults
in `query-spec.md`. Every other field must keep its default, so an extra
filter is a mistake. `unknownNames` lists the names that match nothing;
when it is missing, the list is empty. Periods are calculated for
**today = 2026-12-10**; on another day, recalculate them.

| # | Language | Question | Expected |
|---|-------|-----------|----------|
| 1 | ro | Cine ar fi potrivit ca invitat în Testul Poligraf luna viitoare? | `{"anchorType":"project","anchorId":"prj_testul_poligraf","periodStart":"2027-01-01","periodEnd":"2027-01-31","roles":["guest"]}` |
| 2 | ro | Cu cine ar trebui să colaboreze Antonia ca să ajungă la un public nou? | `{"anchorType":"talent","anchorId":"tal_antonia","goal":"new_audience"}` |
| 3 | ro | Găsește trei oameni din divizii diferite, care n-au mai lucrat împreună, pentru un serial video. | `{"groupSize":3,"differentDivisions":true,"collaboration":"never_worked","projectType":"video_series"}` |
| 4 | ro | Ce au făcut împreună Smiley și Alex Velea? | `{"intent":"facts","projectFacts":{"talentId":"tal_smiley","withTalentId":"tal_alex_velea","kind":"relationship"}}` |
| 5 | ro | Vreau oameni pentru publicul Gen Z urban de festival, fără externi. | `{"anchorType":"segment","anchorId":"seg_genz_urban_festivals","includeExternal":false}` |
| 6 | ro | Recomandă-mi oameni din zona trap care pot cânta live. | `{"anchorType":"genre","anchorId":"gen_trap","skillIds":["skl_live_singing"]}` |
| 7 | ro | Cine ar putea fi co-prezentator la BigBro Podcast în martie 2027? | `{"anchorType":"project","anchorId":"prj_bigbro_podcast","roles":["co_host"],"periodStart":"2027-03-01","periodEnd":"2027-03-31"}` |
| 8 | ro | Cine n-a mai lucrat niciodată cu Alex Velea și ar putea fi co-prezentator? | `{"anchorType":"talent","anchorId":"tal_alex_velea","collaboration":"never_worked","roles":["co_host"]}` |
| 9 | ro | Dă-mi 3 variante de grupuri de câte doi oameni din divizia Global Talent United, cu un buget de 10000 de euro. | `{"limit":3,"divisionIds":["div_global_talent_united"],"budget":10000}` |
| 10 | ro | Cine s-ar potrivi cu Carla's Dreams pentru un videoclip? | `{"anchorType":"talent","anchorId":"tal_carlas_dreams","projectType":"music_video"}` |
| 11 | en | Who would fit as a guest on BigBro Podcast next month? | `{"anchorType":"project","anchorId":"prj_bigbro_podcast","periodStart":"2027-01-01","periodEnd":"2027-01-31","roles":["guest"]}` |
| 12 | en | Who reaches an audience similar to Cezara Cristescu's on TikTok? | `{"anchorType":"talent","anchorId":"tal_cezara_cristescu","goal":"similar_audience","platforms":["tiktok"]}` |
| 13 | en | Suggest three people for a festival line-up who have worked together before. | `{"groupSize":3,"collaboration":"worked_before","projectType":"festival"}` |
| 14 | en | Which actors could join Alex Bogdan in a film? | `{"anchorType":"talent","anchorId":"tal_alex_bogdan","talentTypes":["actor"],"projectType":"film"}` |
| 15 | en | Who should INNA work with on a song, excluding Smiley? | `{"anchorType":"talent","anchorId":"tal_inna","projectType":"song","excludeTalentIds":["tal_smiley"]}` |
| 16 | en | Show me high-energy comedians in the comedy genre. | `{"anchorType":"genre","anchorId":"gen_comedy","energyLevels":["high"],"roles":["comedian"]}` |
| 17 | en | Who fits the Romanian diaspora audience and is available between 1 and 15 February 2027? | `{"anchorType":"segment","anchorId":"seg_diaspora_romanian","periodStart":"2027-02-01","periodEnd":"2027-02-15"}` |
| 18 | en | Pairs of a singer and a tiktoker from different divisions. | `{"talentTypes":["singer","tiktoker"],"differentDivisions":true}` |
| 19 | en | Who should Erika Isac team up with for a song, within a budget of 5000 euros? | `{"anchorType":"talent","anchorId":"tal_erika_isac","projectType":"song","budget":5000}` |
| 20 | en | Find a guest for Testul Poligraf this month who is not external and does improvisation. | `{"anchorType":"project","anchorId":"prj_testul_poligraf","roles":["guest"],"periodStart":"2026-12-01","periodEnd":"2026-12-31","includeExternal":false,"skillIds":["skl_improvisation"]}` |
| 21 | ro | Ce pereche de invitați s-ar potrivi la Testul Poligraf? | `{"anchorType":"project","anchorId":"prj_testul_poligraf","resultType":"groups","roles":["guest"]}` |
| 22 | en | Who should be on the next episode of Testul Poligraf? | `{"anchorType":"project","anchorId":"prj_testul_poligraf"}` |

## Extract

To be written once a model is chosen for Interpret.

## Pitch

To be written once a model is chosen for Interpret.
