# Lab hours and plans

Every account can read every exercise. Your plan sets how long your lab runs and which courses you can work on in it.

## How lab hours count

Lab hours count while your lab runs, from the moment it is ready until it stops. Booting does not count. Reading a task with a stopped lab does not count either.

Paid hours reset on the 1st of each month. Free hours do not reset. **Settings → Billing** shows how many you used. When you run out, your lab stops and your progress stays.

## More hours

On every plan except workshops you can add {{pack.hours}} lab hours under **Settings → Billing**. You pay once through Stripe and get an invoice. The hours count right away and stay valid for {{pack.days}} days from the purchase. Your lab uses the hours of your plan first and the pack after them, the pack that expires first before a newer one. **Settings → Billing** shows what is left in each pack and until when. You can buy up to {{pack.perMonth}} packs a calendar month, one on {{free.name}}. A pack adds hours only: on {{free.name}} the courses, certificates and exams stay as they are.

Packs stay valid when your plan changes or ends.

Workshop accounts cannot buy hours. Ask your trainer.

## Invite a friend

**Settings → Billing** shows your invite link. When a friend signs up with it and finishes their first exercise, you both get {{invite.hours}} lab hours. They work like a pack: valid for {{pack.days}} days, used after your plan's hours. Every plan gets them, {{free.name}} too. An account gets up to {{invite.cap}} hours from invites.

## When a lab stops on its own

- **Idle.** With no activity in the terminal and no checks for the idle time of your plan, the lab stops.
- **Session length.** One start runs for up to the session length of your plan. Start again to continue.
- **Hours used up.** A session never runs past the hours you have left.

Every stop saves your cluster and your home directory. The next start restores them.

## Plans

- **{{free.name}}:** {{free.hours}} lab hours to try, once per account. They do not reset. Sessions up to {{free.session}}, idle stop after {{free.idle}}. Beginner courses only. No certificates.
- **{{pro.name}}:** {{pro.hours}} lab hours a month, sessions up to {{pro.session}}, idle stop after {{pro.idle}}. Every course and completion certificates. Monthly or yearly.
- **{{pass.name}}:** the same limits as {{pro.name}} for {{pass.days}} days. You pay once and it does not renew.
- **{{team.name}}:** per seat, from {{team.seats}} seats. {{team.hours}} lab hours a month, sessions up to {{team.session}}, every course and certificates. Admins manage seats and get one invoice.
- **{{workshop.name}}:** {{workshop.hours}} lab hours a month and sessions up to {{workshop.session}} while you attend a workshop. See [Workshops](/help/workshops).

If more than one applies, for example a workshop on top of {{free.name}}, you get the better one. Prices are on the [pricing page](/pricing).

## Change or cancel

**Manage billing** in **Settings → Billing** opens Stripe. There you change your payment method or cancel. A cancelled subscription stays active until the end of the paid period. Invoices are listed in **Settings → Billing**.

You can also cancel without signing in: [Cancel contracts here](/cancel), linked at the bottom of every page. We confirm by email.
