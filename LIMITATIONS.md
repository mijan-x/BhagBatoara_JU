# Limits of Bhag-Batoara

This is a hackathon version. Use made-up families and papers only.

## What it does not do

- It does not decide who the heirs are, or prove who owns a property.
- It gives no legal or religious ruling. The final summary is not a deed. The family must take it to a lawyer, and agree and register a partition deed where one is needed.
- It does not find out what a property is worth on the market. It uses only the values that the heirs enter.

## Families it can calculate

Automatic shares cover only Muslim families with one spouse and children, including at least one son, no living parent or grandparent of the deceased, and no child who died earlier and left children. Every other family must enter shares confirmed by an expert.

- Debts, funeral costs and any will must be settled first.
- The case stops if an heir is a minor or if ownership is disputed.
- A case can have at most five heirs and eight items. Every item goes whole to one heir. A plot cannot be split.
- A parcel cannot be kept together with the plot next to it.

An expert has not yet reviewed the share rules.

## What the solver promises, and what it does not

**It promises** that each heir gets at least their legal share, measured by the values they entered, and that the cash adds up to exactly zero. Rounding to whole taka can move an heir by less than one taka.

**It does not promise** that

- nobody prefers another heir's items and cash
- nobody enters false values to gain an advantage
- an heir can afford the cash they must pay

## Privacy

- The app shows an heir's values only to that heir. The final division, the cash and an objection can still give others a **hint** about someone's values.
- The people who run the database and the server have the keys to it, so they could read the values. The promise covers the family and the mediator, not the project team.
- Someone who watches an heir's screen, shares their phone or knows their password can see their values.
- An invite link works for whoever opens it first. The mediator must send each link to the right person.
- The app can reduce family pressure, but it cannot remove it.

## AI

- Gemini only drafts a property list from a photo and rewrites a finished result in plain Bangla. It never sets a share, a value, a division or a payment. The app works without it.
- It can misread a photo. A person must check every item before it counts.
- Explanations are checked against the saved division. If anything does not match, the app shows a fixed text instead.
- Photos and item names are sent to Google. Never upload a real land paper.

## Not tested yet

- Real families, mediators and lawyers have not used it. Demand is still an assumption.
- It has had no outside security review.
