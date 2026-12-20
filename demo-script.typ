#set page(paper: "a4", margin: (x: 20mm, y: 18mm), numbering: "1")
#set text(font: "Libertinus Serif", size: 11pt, lang: "en")
#set heading(numbering: none)
#show heading.where(level: 1): set text(size: 20pt, weight: "bold")
#show heading.where(level: 2): set text(size: 14pt, weight: "bold")
#show heading.where(level: 3): set text(size: 12pt, weight: "bold")
#show link: it => text(fill: rgb("#b01f1f"))[#it]

= Fog Mode — demo script

*Live demo:* https://mae68q2fch.execute-api.us-east-1.amazonaws.com/demo/ \
*Code:* https://github.com/Gurkirat90/fog

#v(4pt)
*How to use this document.* This is a word-for-word presenter script (about 3–4 minutes spoken, plus pauses while the demo ticks). Stage directions are in *[brackets]*. The written explanation of the project — problem, architecture, AWS services, evidence and limitations — is in the companion document, `writeup.pdf`.

= Part 1 — Presenter script

== Opening (30 seconds)

*[Open the live URL on screen.]*

"Hi — this is Fog Mode. You're taking two trains home, and your first train is running late. Enter both legs of the trip, and Fog Mode tells you whether your connection is at risk — and if it is, it hands you the next service you could take instead.

The hard part of this problem isn't the arithmetic. It's deciding *when to raise an alarm* when train information is patchy, and when the time it takes to change platforms is itself an estimate."

== The demo journey (90 seconds)

*[Click "Try a sample journey".]*

"This is our synthetic sample: Train A arrives at New Delhi at 18:12, Train B leaves at 18:40. Twenty-eight minutes to change — comfortably fine, so the card says *Keep the original plan*.

Notice what's on screen: both trains, their platforms, and how old each report is. That freshness matters — you'll see why in a moment."

*[Enable alerts, then Start replay. Wait for the flip.]*

"At 18:11, Train A is delayed to 18:32. Now there are only eight minutes between the trains, but changing platforms takes twelve to eighteen. So the advice flips to *Prepare the backup now* — and it names the next reachable service, the 19:25, while being explicit that seats are unknown and your original reservation stays valid. Fog Mode never books or cancels anything; it advises, you decide.

One more tick, because the same delay report arrives twice — watch the decision version. It stays at version two, and only one warning is ever sent. Duplicates don't spam you."

*[Wait for recovery.]*

"And then the interesting bit: Train B itself is delayed, to 19:00. That *restores* the connection — twenty-eight minutes again — and the card flips straight back to *Keep the original plan*, decision version three. A delay to your second train can save your connection, and the app has to notice that too."

== When information is patchy (45 seconds)

*[Open "Explore time and walking allowance", scrub to 18:11, add +5 minutes.]*

"The twelve-to-eighteen-minute walking allowance is an estimate — some people move faster, some slower, some have luggage. So the card can be explored: drag the report time back to 18:11 and add five minutes, and you see the old eight-minute gap measured against a seventeen-to-twenty-three-minute walk. Previewing changes nothing — your live trip is untouched until you explicitly apply an allowance.

And if reports simply stop arriving, they expire after ten minutes and the advice degrades honestly to *verify the named train* instead of pretending certainty it doesn't have. That 'I don't know' state is a feature."

== Real trains, any station (45 seconds)

*[End this journey, open "Enter dated services". Pick From / Connecting / To stations from the dropdowns, enter two real train numbers (for example via Kanpur Central), and Assess. Pan and zoom the map.]*

"The demo pair is synthetic, but nothing in the app is tied to it — or to Delhi. Pick any connecting station, enter two real train numbers, and within seconds you have live arrivals and departures from the Loko railway API, plotted on the map. Drag to pan, scroll to zoom, tap any station.

From here the server polls both trains every minute. If the gap collapses, you get the same backup advice — against real, later departures from that station — and an email alert."

== Architecture and close (40 seconds)

*[Show the architecture summary below, or just talk.]*

"Under the hood it's deliberately boring, in a good way. One shared decision engine powers the web card, the scheduled worker, and historical previews — so the advice, the alert, and the explanation are always the same decision. On AWS: API Gateway serves the card, a one-minute EventBridge schedule wakes a Lambda clock, DynamoDB holds each journey and its pending alert atomically, and a worker Lambda publishes to SNS — which emails only me, the demo subscriber.

Everything deploys from `main` via GitHub Actions. What I'd build next: partner-provided live data instead of a community API, a public domain with a certificate, and the five-traveller study we designed but haven't run yet — the honest gap in this project is measured human value, not technology."

*[Pause. Take questions.]*

== If something goes wrong

- *Live API is slow:* the card falls back to last-known reports and says so; after ten simulated minutes it asks you to verify.
- *Wrong station pair:* the form explains the mismatch (e.g. NDLS vs DLI) and offers a one-click correction.
- *Email hasn't arrived:* alerts are opt-in per journey; check the journey trace (decision version + event) before assuming the pipeline broke.
