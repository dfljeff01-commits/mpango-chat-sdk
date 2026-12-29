# Start here: one local chat rehearsal

Use a packaged copy, Node.js 24 or later, a local browser and fictional information only. Keep the legacy support route open throughout.

1. **Maintainer:** From the unpacked package run `node examples/v4/start.mjs`. Open the practice site at port 4198 and note its private directory. [Prepare an operator and separate seats](MAINTAINER.md); don't share sign-in codes in the handoff.
2. **Shop owner:** On the practice page follow **Set up chat for this practice page**. Sign in to Merchant Setup, choose plain HTML, enter the visible site origin, pick a seat, and review before creating a disabled preview. Generate the HTML instructions for that app. Send only the dated integration card to the website maintainer. [Merchant steps](MERCHANT.md)
3. **Website maintainer:** Insert the snippet once in the private `merchant.html` file. After the owner enables the app, run **Local installation check** with its confirmed ID, origin and enabled status. Reload after changes. A ready entry does not mean a customer was served. [Other integration types](INTEGRATE.md)
4. **Visitor and agent:** Open **First human reply rehearsal**. In separate browser contexts verify the visitor sends, the assigned seat replies and the same visitor sees **HUMAN SUPPORT**. Without the third observation, record unconfirmed.
5. **Stop and undo:** Review any outstanding work before disabling the app. Remove the snippet and reload: no chat entry or new request from the replacement page, and the original help and form must still work. To reconnect, use the confirmed current instructions once and see only one entry. To revert a package and its state, use the [separate backup and restore procedure](MAINTAINER.md#batch-19-compare-and-restore-sequence-18).

Record four elapsed intervals separately: launcher and role preparation, shop configuration/card, installation/check, and visitor-to-human-reply. Report any intervention or uncertainty. Automated elapsed time is not first-use or a ten-minute human acceptance result.

## Kiswahili: zoezi la ndani

Endesha `node examples/v4/start.mjs` katika kifurushi. Tumia taarifa za kubuni. Mmiliki athibitishe duka, programu, anwani na mhudumu; msimamizi wa tovuti atumie maagizo ya sasa na aweke msimbo mara moja. Kagua usakinishaji kwenye ukurasa wa mazoezi. Mgeni atume swali na mhudumu ajibu katika kikasha tofauti. Hakikisha mgeni anaona jibu lenye lebo **MHUDUMU** katika kichupo chake. Ukiondoa gumzo, hakikisha fomu na usaidizi wa awali bado vinafanya kazi. Hifadhi nakala ya hali ya awali tofauti unapojaribu kurudi kwenye toleo la awali.

For the signed-in V5 rehearsal, use the [V5 one-page guide](V5-QUICKSTART.md).
