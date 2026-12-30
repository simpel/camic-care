# Design

What Camic Care looks like, and how to change it. Read this before you touch a screen, in the app or on the website. `design.test.ts` checks what a script can check. The rest is up to you.

## The idea

A parent opens this after an argument, tired, often at night. The screen should be the calmest thing in the room: black words on white, one thing to do, and nothing that asks for attention without a reason.

- **One picture: the symbol.** Two soft discs, one in front of the other. It is on the app's icon, the first screen and an empty Home. There are no other illustrations, photos or patterns.
- **No colour.** Ink, greys and white. Red is only for danger: the emergency number, and deleting for good. That way red still means something.
- **Type does the work.** Size and space show what matters. One heading font, Familjen Grotesk, and the phone's own font for everything else.

## Remove first

Before you add anything, try to take something away. Every element has to answer yes to one of these:

1. Does the parent need it to decide or do something here?
2. Does it keep someone safe, or say honestly what the AI is and where a method comes from?

If not, it goes. When two screens show the same thing, one of them stops.

- One question or one main button on a screen.
- No text that explains what the title already says.
- Space separates things before a line does, and a line before a box. Never a box in a box.
- Never remove, hide or make smaller: Get help, the help texts, what is said about AI, consent, "Why I'm asking this", or an accessibility label.

## Never

These are what a model draws when nobody has decided. They are out, also when they look good.

- Gradients, glows, blurs, shadows and glass of our own. The bars and buttons of the system bring theirs.
- Coloured cards, coloured header areas, borders in an accent colour, a stripe along one side of a card.
- A row or grid of cards that all look the same. Carousels.
- A small label over a heading, words in capitals, "Word — fragment", dots between facts, arrows after links.
- An icon next to a title for decoration. An icon has to be a button's meaning, or a state such as done.
- Emoji, sparkles, or a badge that says AI.
- Counts, streaks, rings and scores. This isn't a fitness app.
- Things that fade or slide in as you scroll.
- Cream paper with a warm accent colour, purple on white, or black with one neon colour.
- Friendly filler: "Welcome back!", "You're doing great".

## How to make a screen

1. Say in one sentence what the parent came to do. If you can't, ask.
2. Use what is in `apps/ios/App/Parts` and the system's own controls. A new part needs a second place that uses it.
3. Take every colour, font and size from `Look.swift`, or from `:root` in `apps/site/app/style.css`. Need a new one? Ask the owner first.
4. Remove one more thing.
5. Look at it: run the app with `-sample <screen>`, at the normal text size and at `accessibility-large`. Text may not be cut off, and everything to tap is at least 44 points high.
6. Show the owner a picture before and after. A test that passes doesn't mean that it looks good.

When code and this file disagree, this file is right. Don't copy the old code next to it.
