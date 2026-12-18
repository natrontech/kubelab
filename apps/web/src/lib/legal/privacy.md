# Privacy policy

KubeLab is run by Natron Tech AG, Weissenbühlweg 40a, 3007 Bern, Switzerland ("we"). We are responsible for the personal data on this page. It says which data we process, why, who receives it, and for how long. It follows the Swiss Federal Act on Data Protection (FADP) and, for users in the EU, the GDPR. Write to privacy@kubelab.ch for anything about your data.

## What we collect

- **Account:** name, email address, and your GitHub account if you sign in with GitHub. For passkeys we store what we need to check them. Your fingerprint or face never leaves your device.
- **Sessions:** for each sign-in, the IP address, the browser (user agent) and when the session was last used.
- **Learning progress:** exercises started and completed, check results, hints used, XP, badges and certificates. In a workshop, also the help requests you send to the trainer.
- **Lab usage:** when your labs start and stop, and how long they run. We use this to enforce plan limits.
- **Lab assignment log:** which lab VM and which IP address you used, from when to when. We need it to answer abuse reports about traffic from our lab VMs.
- **Lab contents:** files and cluster state in your lab. When you stop a lab, we save an archive so you can continue later.
- **Payments:** handled by Stripe. Link, LLC, a Stripe company, sells our plans to you as reseller. We store your Stripe customer ID, your plan, seats and hour packs, never your card number. For a Team plan, Stripe also collects the billing address and VAT number.
- **Support and workshop requests:** messages you send with Help in the app and the answers to them, emails you send to support, and what you enter in the workshop request form or on the cancel page. With a message from Help we store the page you were on, the exercise, your plan, the state, size and start time of your last lab, your browser and window size. We never attach what is in your terminal or your files. Help shows you all of it before you send. If you add a screenshot, Help removes its location and other metadata before sending. Only you and our support team can open it, never the AI assistant.
- **Invites:** your invite code, and which account invited you. A cookie (`kl_ref`) keeps the code from an invite link for 30 days, until you sign up. A second cookie (`kl_seen`) keeps a hash of the IDs of the last 10 accounts that signed in on this browser, for one year. An invite between two of them earns no hours.
- **Newsletter:** if you subscribe, your email address, when you asked and when you confirmed, and which issues we sent you and when. We do not track opens or clicks.
- **Analytics:** page views without cookies through Plausible, and product events (for example "check passed") in our own database.
- **Server logs:** for each request the time, your IP address, the page without its query parameters and the status of the answer. Our services and the server itself also write logs about their work. Before we store a log line, we remove sign-in codes, tokens and email addresses from it. We use the logs to find faults and attacks. Our egress proxy logs which allowed internet hosts a lab VM connects to.
- **Lab traffic:** how much data each lab sends and receives through our egress proxy, and how many connections and DNS lookups our filter refuses. From this traffic we never read full URLs. If the counts cross a threshold, we flag the lab and keep up to 32 names of refused hosts as evidence. If we have to quarantine a lab VM, we archive its files as evidence.
- **Abuse check:** our software automatically checks the lines you enter in the lab terminal, such as commands, and the files you save in the web editor. It looks for signs of abuse, for example attacks on other systems or crypto mining. It reads a line as the terminal shows it. If a line matches, we flag the lab and store that line as evidence, with the file name if it comes from a file. We keep at most 32 shortened lines per lab. Where we recognize passwords or tokens in them, we mask them. A stored line can also be the output of a program you ran. Only our admins can read these lines, and an admin decides what happens. The check stores no other lines.
- **Bot protection:** some forms use ALTCHA, a proof-of-work check that runs in your browser and on our server. It sets no cookie and uses no third party.

We use cookies only for sign-in, security and the two invite cookies above. We use no cookies for analytics or ads.

Without a name and an email address we cannot create an account. Everything else is either optional or comes from using KubeLab.

## Why

- **To provide KubeLab** (contract, GDPR Art. 6(1)(b)): your account, labs, progress, certificates, payments and the emails you need to use your account. You can turn off streak reminders and workshop messages in Settings, Notifications.
- **To keep KubeLab secure and prevent abuse** (legitimate interest, Art. 6(1)(f)): sessions, server logs, the lab assignment log, lab traffic counts, the abuse check, bot protection, plan limits and the invite check (`kl_seen`). We need them to protect accounts, to answer abuse reports about traffic from our lab VMs, and to notice early when someone uses a lab to harm others.
- **To answer support and workshop requests and carry out cancellations** (contract, legal obligation or legitimate interest). An AI assistant (Claude by Anthropic) drafts answers to support messages. It reads only the message, the answers so far and the account data needed to answer it. A person checks every draft and sends it. If you do not open an answer in the app within 10 minutes, we email it to you if your address is confirmed.
- **To improve KubeLab** (legitimate interest): page views through Plausible and product events, to learn which pages and exercises work.
- **To keep accounting records** (legal obligation, Art. 6(1)(c)): Swiss law requires us to keep invoices and payment records.
- **Newsletter** (consent, Art. 6(1)(a)): we send the newsletter only after you confirmed your address. Every newsletter has a link to unsubscribe.

We do not sell data and we do not show ads. We make no automated decisions that have legal effects on you.

## Who receives your data

- **Service providers** that host KubeLab, send email or take payments for us. They may use the data only for us. See [Subprocessors](/legal/subprocessors).
- **Stripe, Link and GitHub** also process some data on their own responsibility, for example Stripe for fraud prevention and Link for the sale and VAT. Their own privacy policies apply.
- **Workshop trainers** see the name, the progress in the workshop's course and the help requests of their participants. They never see email addresses.
- **Team admins** see the name and email address of every member of their team.
- **Anyone with the link** to a certificate sees the certificate page and its badge: the name on the certificate, the course and the date. We ask search engines not to index these pages.
- **Authorities**, where the law requires it.

## Countries

We host KubeLab in the EU. Our providers process data in the EU, and Stripe, Resend, GitHub and Anthropic also in the USA. Switzerland recognises the EU countries as having adequate data protection. For the USA we rely on the Swiss-U.S. and EU-U.S. Data Privacy Framework where the provider is certified under it, and otherwise on the European Commission's standard contractual clauses in the provider's data processing terms.

## How long

- Account, sessions and progress: until you delete your account.
- Saved lab archives: deleted when you delete your account or choose **Start fresh**.
- Inactive accounts: deleted after 24 months without a sign-in or other use, together with progress, certificates and saved labs. We email you 30 days before. We never delete an account while a paid plan runs. Suspended accounts are kept as long as we need them to handle abuse.
- Lab VMs: rebuilt from a clean image before anyone else uses them.
- Support and workshop requests, with the answers to them: 12 months, or until you delete your account if that comes first. Email to support that we sort out as spam: 30 days.
- Lab assignment log: 90 days, also after you delete your account.
- Lab traffic counts: up to 90 days after the lab VM is deleted. Lab flags and their evidence: 90 days after the last unusual traffic or matching line, or 30 days after we dismiss the flag. Files of a quarantined lab VM: 90 days. Flags and these files stay also after you delete your account.
- Server logs: 30 days. That covers the logs of the web app, the lab gateway, the egress proxy and the server itself. The archive copy we keep of them: 90 days.
- Product events: when you delete your account, they lose the link to you and only count towards statistics.
- Database backups: 30 days. Data you delete disappears from them when they expire.
- Payment records: 10 years, as Swiss accounting law requires (Art. 958f of the Code of Obligations).
- Newsletter: until you unsubscribe, which deletes your address and the list of issues we sent you. An address that is not confirmed within 7 days is deleted.

## Your rights

You can ask which data we hold about you, have it corrected or deleted, and get a copy in a common format. You can download your data and delete your account yourself in Settings, Account. Under the GDPR you can also ask us to restrict processing. You can withdraw a consent at any time. This does not affect processing before the withdrawal.

You can object at any time to processing that we base on our legitimate interest.

Write to privacy@kubelab.ch. We may ask you to prove who you are. You can also complain to a supervisory authority: in Switzerland the Federal Data Protection and Information Commissioner (FDPIC), in the EU the authority of your country.
