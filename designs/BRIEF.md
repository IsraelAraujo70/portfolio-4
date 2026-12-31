# Brief: Israel's portfolio, from zero

Build ONE complete, working portfolio page in your own folder (`designs/<yours>/index.html`, `main.ts`, `style.css`, more files if useful). Three other directions are being built at the same time by others; yours must win on its own idea. This is not a wireframe: finish it to the level of an Awwwards Site of the Day.

## Who it is for
Recruiters and engineers. In ten seconds they must know: Israel Araújo, AI and systems engineer, now at Moneria (a fintech), and that he ships hard things. Then they should want to keep playing. His portfolios have always been unlike anyone else's: one had a dusk lake with a capybara in a paper boat, one was a macOS clone. Do not repeat those, nor the last one (cream paper, comic outlines, halftone, "fix it" games).

## His taste, in his words and choices
- Unique above all. Humour that is dry, never cute-corporate. Simple words.
- He made and loves the ASCII Greek statue on https://anabasis.israeldeveloper.com.br/ : quiet ground, big tight type, little colour, one central piece that invites touch.
- He called the last version HORRIBLE. Look at refs/REJEITADO-painel-pingo.png: a bordered popup, a flat clip-art capybara, pill buttons, a default input. Never ship a chat widget like that. He also rejected hand-drawn SVG hands three times. **Do not draw people, hands or characters by hand in SVG.** Get beauty from what code does superbly: type, light, shaders, simulation, generated geometry, motion.
- Also avoid what AI-made pages look like: cream background + serif accent + terracotta, dark + neon gradient, eyebrow labels over every heading, numbered 01/02/03 sections, rows of identical rounded cards, pill badges, glass panels, fake terminal chrome.

## References (look at them): /home/israel/.cache/agent-runs/hill-climb/2026-12-31-portfolio-do-zero/refs/
Screenshots of awarded sites (wodniack, lalle, caffe, lama, nothin, pertant), his Anabasis page and his current live portfolio (atual). Browse more on awwwards.com/websites/winner_category_portfolio/ if you can. Take principles, never copy a layout. What they share: one idea carried all the way through, extreme scale contrast, few elements, motion with a reason, confident empty space, and transitions that connect sections instead of stacking them.

## Pingo
Pingo is a capybara with a yuzu on his head and a real AI agent that knows Israel's work. He must be part of the world of your design, not a widget in a corner: present from the first screen, his question field woven into the composition, and his answer should visibly DO something on the page (travel to the project, change the scene, rearrange the type). Use `designs/shared/pingo.ts` (`askPingo`, `prepared`, `answerFrom`); it already falls back to prepared answers since there is no AI credit yet. Map every `Destination` to a place on your page. `answer.cards` may be ignored. He must be recognisable as a capybara (blocky long muzzle, small round ears set far back, tiny eyes high on the head, barrel body, calm). Check this by looking at your render; if a stranger would say bear, hamster or potato, redo it.
Contract for the capture script: an element with `data-pingo-open` opens or focuses him (may be the same as the field), `data-pingo-input` is the text input, Enter submits.

## Content (only these facts; never invent)
/home/israel/.cache/agent-runs/hill-climb/2026-12-31-portfolio-do-zero/facts.txt and the previous page `index.html` hold all facts, links and scopes. Must be present: name and role; five projects (Anabasis, DiveIn, computer-use, InsiderXL, OpenSM768), each with what it is, one measured result where it exists with its honest scope, and its link; work history (Moneria, Metropolis Comics, GarantiaBR, AdaSistemas, freelance) with dates; the smaller ones (Loupe, Reason, gpui-kit PR, OpenCode PR); résumé `/israel-araujo.pdf`; email, LinkedIn, GitHub, X. Keep the credits to Matt Carey (everystate) and agent-sh. DiveIn has no benchmark; don't make one up. The photo is /israel.jpg (optional).
Write short, plain, specific copy. No slogans that could be on another site, no em dashes, no "not X but Y".
English and Portuguese: `?lang=pt` / `?lang=en`, else browser language, with a visible switch. Portuguese is Brazilian, natural, not a literal translation.

## Engineering
- Vite + TypeScript, no framework. `three`, `gsap`, `lenis` are installed; use them only if they earn it. Do NOT touch package.json or anything outside your folder. Fonts: put woff2 files in your folder (`npm pack @fontsource-variable/<name>` in a temp dir works); no CDN, no external requests at all. Pick a typeface with character that suits the idea; not Inter, Space Grotesk, Bricolage, Instrument Serif or JetBrains Mono.
- 60fps on a normal laptop, DPR capped, animation paused off screen. `prefers-reduced-motion` gets a complete, beautiful still version. Text is real, selectable HTML; keyboard and screen reader work; contrast AA.
- Phone (390 px, also 360) is composed for the phone, not a squeezed desktop. No sideways scroll. Portuguese is longer: check it.
- Run your own server: `PINGO_OFFLINE=1 npx vite --port <PORT> --strictPort` and open /designs/<yours>/ . Stop it when you finish.
- Look at your work: `node designs/shoot.mjs http://localhost:<PORT>/designs/<yours>/?lang=en /tmp/shots-<yours>` photographs desktop, phone and Pingo. It must print "clean". This machine has no GPU, so WebGL is slow in captures; that's expected, but keep shaders cheap. OPEN the images, be your own harshest art director, and do at least three full rounds of look and fix. Also check ?lang=pt.
- `npx tsc --noEmit --skipLibCheck` errors in your folder must be zero. Four agents share this checkout and 4 cores: no git commands that write, no edits to others' folders, no killing others' processes.

Work alone, without subagents. Finish with: the idea in two sentences, what you are least happy with, and what you did not verify.
