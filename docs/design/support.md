# In-app support

A learner who is stuck opens support from the header, writes a typed message with context attached, and reads the reply in the app or in their inbox.

## Goal and success metric

- User goal: get unstuck without leaving the lab or hunting for an address.
- Metric: median time from opening the panel to a sent message is under 30 s. Track open, sent and abandoned counts per type.
- Guardrail: at least 80% of Bug messages arrive with an exercise id and lab state, so support never has to ask for them.

## Decisions

1. **Header launcher, no floating bubble.** Every developer tool in the references puts support in the header or a help menu (Linear, Supabase, Resend, WorkOS, Customer.io). Bubbles (WorkOS, Navattic) sit on content, and ours would sit on the terminal.
2. **Modal side sheet, never terminal output.** Terminal output can hold tokens and other secrets, so nothing reads it. A learner copies an error into the message themselves. The draft survives closing the sheet, so they can close it, copy from the terminal and come back. Zoom ("Include log file") shows the opt-in pattern if we ever add a scrubbed log.
3. **Type is preselected.** Linear opens on "Question" with three tabs. A blocking type choice (Zapier, LangChain dropdowns) adds a step. Default: Bug on error pages, Question everywhere else.
4. **No email field when signed in.** WorkOS asks for an email from a signed-in user. Supabase states the address replies go to on the confirmation. We do the same.
5. **Screenshot v1 is a file: pick, paste or drop.** Most references (LangChain, Grok, Dropbox Dash, WhatsApp, Bevel) take a file. Only Google Meet captures in place. `getDisplayMedia` opens the browser's share picker and the sheet covers the page it would capture. Tab capture can follow if Bug messages lack visuals.
6. **The app is the reply channel, mail is the fallback.** Most dev tools answer by mail only. We answer in the thread, and a reply nobody opened in the app within 10 minutes goes out by mail with a link back. A learner who answers that mail lands in the queue as a new message: a reply-to address with a thread token can join them later.

## Information architecture

```
Header: [Help •]  ->  Sheet "Support"
  Tabs: New message | Your messages (n)
  New message: type radio group, textarea, "What we attach" disclosure, screenshot, Send
    -> Sent view: confirmation, link to the thread
  Your messages: thread list (unread first, then newest)
    -> Thread: messages, status, reply box, back
  Footer: "Read the docs" link to /help
```

- Launcher in the app header (`apps/web/src/routes/app/+layout.svelte`), left of the What's new bell. The account menu "Help" item becomes "Docs".
- Launcher in the workspace header (`+page@.svelte`), after Search and Ask trainer. Ask trainer stays: it goes to the workshop trainer, Help goes to KubeLab support.
- The search palette gets a "Contact support" command.

## Layout

| Width       | Sheet                            | Notes                                                                                                                                 |
| ----------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 320 to 767  | Full height and width, slides up | Close button 44 px target. Type group in one row of four, icons hidden below 400 px. Send is sticky at the bottom above the keyboard. |
| 768 to 1279 | Right sheet, 420 px, full height | Scrim at 40% over the page.                                                                                                           |
| 1280 and up | Right sheet, 440 px              | Same. The workspace stays visible to the left.                                                                                        |

Order inside New message: type, textarea (min 6 rows, grows to 12), screenshot, disclosure, Send. Footer: "Replies go to {email} and appear here." Use existing tokens from `apps/web/src/routes/layout.css` (canvas, subtle, line, fg, fg-2, accent, success, danger). One component, `Support.svelte`, holds launcher and sheet. Split out a segmented radio once a second screen needs it.

## Context attached

The disclosure "What we attach" lists the real values, not field names:

```
Page        /app/learn/kubernetes-basics/first-steps/run-pod
Exercise    Run a pod (kubernetes-basics)
Lab state   Running, 23 min
Browser     Firefox 133 on macOS
Screen      1440 x 900
```

The plan name is always attached. Opt-in, off by default: the screenshot, as a chip with a thumbnail (opens full size) and Remove. It is re-encoded in the browser as a JPEG of at most 1600 px, so no photo location or other metadata leaves the device. Only a confirmed address can add one, at most 20 per account while they are kept, and only the sender and admins can open it (`/api/support/[id]/screenshot`, `/admin/support/[id]/screenshot`). The thread and the data export link it. The export carries no image bytes. The admin MCP sees only that there is one. Never attached: terminal output, files, tokens, other learners' data.

## States

| State        | What the learner sees                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Empty list   | "No messages yet. Questions about an exercise, a bug, an idea: write to us." Button: New message                               |
| Empty draft  | Send enabled. On Send: inline error under the textarea.                                                                        |
| Sending      | Send shows a spinner and "Sending", fields read-only.                                                                          |
| Sent         | Check icon, "Sent. We usually answer within a day.", "Replies also go to {email}.", link "View message", button "Done".        |
| Error        | Inline banner above Send: "Could not send. Your message is still here. Try again." Draft kept.                                 |
| Rate-limited | "You sent several messages in a short time. Try again in {n} min." Send disabled with the reason in text.                      |
| Offline      | "You are offline. We keep your draft and you can send it when you are back." Send disabled.                                    |
| Unread reply | Dot on the launcher. Thread is bold with "New reply". The "Your messages" tab shows the count.                                 |
| Answered     | Status chip "Answered" (success tone). Reply box open.                                                                         |
| Closed       | Chip "Closed" (neutral). Reply box with note "Replying reopens this conversation."                                             |
| Loading list | Three skeleton rows, no spinner.                                                                                               |
| Unconfirmed  | "Confirm your address to add a screenshot." in place of the button. Text messages still send.                                  |
| Shot limit   | After 20 kept screenshots, Send shows "We keep at most 20 screenshots per account, and you reached that. Send it without one." |
| Bad file     | "That file could not be added. Try a PNG or JPEG image." An attached screenshot stays and the message says so.                 |

Drafts persist per tab in `sessionStorage` until sent, so closing the sheet by mistake loses nothing.

## Keyboard and screen reader

- Launcher: `aria-haspopup="dialog"`, `aria-expanded`. Name: "Help" or "Help, 1 unread reply".
- Open: focus moves to the selected type radio on New message, to the first unread thread on Your messages if one exists.
- Focus is trapped in the sheet. Escape closes it and focus returns to the launcher that opened it.
- Type group: `role="radiogroup"`, arrow keys move and select, one tab stop.
- Ctrl+Enter or Cmd+Enter sends. The workspace capture-phase handler uses Cmd+Enter for checks: it must skip keys while the sheet is open.
- No global single-key shortcut: `?` and letters belong to the shell in the terminal.
- One polite live region announces "Sent", "Sending" and new replies while open. Errors use `role="alert"`. After sending, focus moves to the confirmation heading (`tabindex="-1"`).
- Thread list items are links. Their names include status and unread, for example "Lab does not start, answered, new reply".
- Visible focus ring: accent-600, 2 px, offset 2 px, on every control including the radio segments.

## Copy

| Element               | Text                                              |
| --------------------- | ------------------------------------------------- |
| Launcher              | Help                                              |
| Sheet title           | Support                                           |
| Tabs                  | New message, Your messages                        |
| Types                 | Bug, Question, Idea, Billing                      |
| Placeholder: Bug      | What did you do, and what happened instead?       |
| Placeholder: Question | What are you trying to do?                        |
| Placeholder: Idea     | What would make KubeLab better for you?           |
| Placeholder: Billing  | What is your question about your plan or invoice? |
| Empty draft error     | Write a few words first.                          |
| Disclosure            | What we attach                                    |
| Screenshot            | Add a screenshot, or paste or drop one            |
| Screenshot chip       | Screenshot. Only KubeLab support sees it.         |
| Sent screenshot       | Screenshot attached (opens it)                    |
| Send                  | Send                                              |
| Footer                | Replies go to {email} and appear here.            |
| Docs link             | Read the docs                                     |
| Reply box             | Write a reply                                     |

Tone: plain US English, short sentences, no exclamation marks, no em dashes, no "Oops".

## Light, dark and motion

- Both themes use the same tokens. Scrim: black at 40% in light, 60% in dark. Chips use the 50 and 600 steps of each tone, checked at 4.5:1.
- Sheet slides in from the right (bottom on phones) in 200 ms ease-out, out in 150 ms. With `prefers-reduced-motion: reduce` it fades in 100 ms. The unread dot does not pulse.

## References (Mobbin)

| Product      | What we take                                                                         | URL                                                             |
| ------------ | ------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| Linear       | Help menu with "Contact us", three type tabs, toast confirmation                     | https://mobbin.com/flows/26c4c4f2-ffc0-4795-bdae-472b321a5362   |
| Supabase     | Header "Feedback" button, Issue or Idea choice, confirmation names the reply address | https://mobbin.com/flows/827eaf77-8ae0-4a76-a8f2-a65aa589e912   |
| Mintlify     | Problem area and project prefilled, attach button, toast                             | https://mobbin.com/flows/72eb5be6-11ba-446f-b685-02b6c412f6c2   |
| WorkOS       | Header help menu; anti-pattern: email asked while signed in, floating bubble         | https://mobbin.com/flows/527ac130-dd5b-4b2e-9386-facbcae24623   |
| Google Meet  | Right side sheet, "Capture screenshot" optional                                      | https://mobbin.com/screens/69cf812b-b819-4fd3-84bf-26068132d495 |
| Zoom         | "Include log file" opt-in, character counter                                         | https://mobbin.com/screens/3e171520-1ccb-4476-8550-0b0c00aaca89 |
| Dropbox Dash | Type as a compact chip above the text, drop zone for images                          | https://mobbin.com/screens/80b2bdb5-2060-44f7-b560-3b3ab4431e68 |
| Resend       | Header "Feedback" with a shortcut hint, impact field                                 | https://mobbin.com/screens/348d67b2-ac8e-4a10-ba66-b2746248c740 |
| Pi           | Send error keeps the draft; anti-pattern: diagnostics sent without listing them      | https://mobbin.com/screens/38fe50c9-92e8-4b33-aabc-01ec1deef24a |
| Zoho CRM     | Side sheet with Browse or Record attachment                                          | https://mobbin.com/screens/bc9951e7-321a-4845-a70a-37d4cabfaa04 |
| WhatsApp     | Contact form becomes an in-app thread with replies                                   | https://mobbin.com/flows/262d3750-7ce8-490a-a309-b23cbf959560   |
| Bevel (iOS)  | Full-height phone sheet, optional photo                                              | https://mobbin.com/screens/20ea7a62-19db-4330-bbd4-b11cc6edbe23 |

Anti-patterns seen: floating chat bubbles over content, email field for signed-in users, context sent but not shown, disabled Send without a reason, required category dropdown before writing.
