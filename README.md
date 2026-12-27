# Próxima

Everyday Mexican Spanish, from zero to Mexico City. A plain web app: no framework, no accounts, no server code.

- `content/` the course and word meanings. **This is what you edit.**
- `app/` the finished app. `deploy.sh` publishes this folder.
- `build.mjs` turns `content/` into `app/data`, records missing audio with the Mac's Mexican voices (Paulina and Reed) and updates the offline list.
- `app/engine.js` answer checking, review schedule and exercise order. Tests are in `engine.test.js`.

## Add a book or topic

1. In Claude Code, give the file and say: "Add this to Próxima, following README.md".
2. Create `content/02-name.txt`. Files appear in the app in file name order. Start with `COURSE short-id | Title`.
3. Write original sentences. Use a book for topics and order, don't copy its text or exercises.
4. Add meanings for new words to `content/words.txt`, or a new `content/words-name.txt`, as `palabra=meaning`.
5. Run `npm run build`. It lists every mistake: missing meanings, duplicate sentences, bad choices.
6. Commit, then run `./deploy.sh`. It tests the app and publishes it to GitHub Pages.

### Format

    COURSE id | Title
    LINE Spanish title | English title | pink, blue, olive or teal
    LESSON short-id | Title | Subtitle | icon name from app/icons.js
    TIP Grammar title
    Any plain line is a paragraph.
    T left column ; right column
    S Spanish with the [blank] word | English | other right answers ; separated | d: wrong, choices, here
    DIALOGUE Title | The scene
    A What the other person says | English
    B What the learner says | English

About 16 sentences per lesson is one day. If `d:` is left out, wrong choices come from the same lesson.

Progress is tied to the Spanish text of a sentence and to the lesson id. New content never touches progress; rewording a sentence makes it new again.

## Exercise types

Each new sentence goes through all of these once in its lesson, then through one per review, rotating: build from word boxes, fill in the blank, hear it and write Spanish, hear it and write English, say it from English, write it from English. That is why every sentence needs one [blank] word. Free practice goes through learned sentences once, with the types you pick, and leaves the review plan alone.

In explanations, put `*stars*` around Spanish words: `Use *es la* for one o'clock`. They are shown in italics and in the colour of the line.

The learner can also tap any word and add it to their own words, which are asked in both directions. The question is the meaning from `content/words*.txt` without the parts that contain Spanish, so put a plain meaning first: `llamas=you call; ¿cómo te llamas? what's your name`.

## Rules for the content

Mexican Spanish, everyday use first, *tú* for peers and *usted* for staff, English marked (formal) or (informal) when it matters.

## Home screen widget

`widget/` holds a Claude widget (iPhone) that shows the stats. It is off until the learner turns it on in Settings, which creates a code. The app then sends a few numbers (minutes per day, goal, total, sentence counts, see `widgetStats` in `app/engine.js`) after each session to the Supabase edge function `proxima-stats` (table `proxima_stats`, in the project "vouch", separate from Vouch's own data). The code only reads; writing needs a key that stays on the phone and in its backups. Turning it off deletes the online copy.
