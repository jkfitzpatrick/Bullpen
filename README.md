# The Bullpen — setup

Your partner directory and morning brief, as an app on your iPad's Home Screen. Everything (companies, contacts, files, stories) is stored on the iPad itself.

## 1. Put the app online (one time, free, ~15 minutes)

The app is just these files. They need a web address so Safari can install them. GitHub Pages is free:

1. Go to **github.com** and create a free account.
2. Click **New repository**. Name it `bullpen`. Choose **Private** if your plan allows Pages on private repos, otherwise **Public** (the code is public, but none of your data is in it; your data never leaves your iPad).
3. On the new repository page, click **uploading an existing file** and drag in everything from this folder: `index.html`, `app.js`, `sw.js`, `manifest.webmanifest`, `pdf-lib.min.js`, `limeowl-logo.jpg` and the three `.png` icons (all 9 files; leave out this README if you like). Click **Commit changes**.
4. Go to **Settings → Pages**. Under *Branch*, pick `main` and `/ (root)`, then **Save**.
5. After a minute, the page shows your address, like `https://yourname.github.io/bullpen/`.

(Netlify works too: drag this folder onto app.netlify.com/drop.)

## 2. Install it on your iPad

1. Open that address in **Safari** (not Chrome).
2. Tap **Share → Add to Home Screen → Add**.
3. Open **Bullpen** from the Home Screen. Always open it from the icon: the Home Screen app and Safari keep separate data.

On a PC: open the address in **Edge or Chrome** and click the **Install** icon in the address bar. Note: the PC copy has its own separate data. Use Export/Import backup to move data between devices.

## 3. Turn on Claude (optional, recommended)

Without a key, you can add companies by hand and PDF text is pre-filled for you. With a key, the app reads brochures and cards, runs your morning brief, and matches partners.

1. Go to **console.anthropic.com**, sign up, add a payment method.
2. **Set a monthly spend limit** under Billing / Limits (e.g. $40). This is your hard safety net.
3. Create an **API key** (Settings → API keys). Copy it.
4. In the Bullpen: **Settings → Claude API key**, paste, **Save settings**.

The key is stored only on your iPad. The app also keeps its own monthly cap (Settings).

Expected cost: about $3–8 to read ~100 vendors' materials once; the brief about $0.50–$2 per run depending on how many companies are due (every company is checked on the same schedule, every 3 days by default). Switch the brief to Haiku in Settings to cut that by most of it.

## 4. Daily use

- **Morning brief**: tap **Run my brief**. It searches news, government sources (SAM.gov, defense.gov, Federal Register, OSHA) and public LinkedIn pages for every company that's due plus your watch topics. Top 5 must-reads, then one-liners. Tap **Done** as you go.
- **Review changes**: when the news shows a record is out of date (new CTO, new product), the fix waits here for you to accept.
- **Add & scan**: pick PDFs and photos, say where you got them, add your notes, tap **Read it**, check the drafts, **Add to Bullpen**. Original files are kept on the company's profile.
- **Ask** (box at the top of every screen): “What’s new with Specular Theory? Show me their brochures and any contracts in the last 6 months.” It checks your records, searches the web, and shows the company’s files as buttons you tap to open.
- **Client briefs**: Settings → You: add your name, email and phone first. If you recorded the meeting, set the meeting date and tick **Client consented to this meeting being recorded**: a small line on the title page says the brief is based on that meeting, recorded with their consent. Then Client briefs → describe the need and/or add a requirements document (PDF, Word .docx, text, transcript or photo, e.g. your AI note taker's output) → Research & draft. With a document, the brief uses its exact specs and dates, asks only for what's missing, and leaves out internal remarks and budget figures. The document is kept with the brief. Check and edit the draft (untick any company you don't want, add the ones it found to your Bullpen), add your next steps if you like, then Create PDF and send it by email from the Share sheet. The PDF is a fillable form: the client picks an answer for each company, adds notes, answers your two questions and taps **Return to LimeOwl**, which opens their email with the filled PDF attached (works in the free Adobe Acrobat Reader; in other PDF apps they save it and reply with it attached). When it comes back, tap **Read a returned brief** and pick the PDF: their answers appear on the brief and are saved to each company's notes. Set a company's logo from its profile and it appears on briefs; otherwise a coloured initials tile is used. A last **Also considered** page lists companies looked at but not shortlisted, each with a courteous reason (edit them in the draft; unticking a candidate moves it there if you give a reason). The client can tick **Please reconsider** and say why; that comes back with the reply and is saved to the company's notes. No pricing ever appears on a brief.
- **Projects**: your company memory. Add each past project (client, dates, what it was, vendors involved) and its lessons learned, typed in or pulled from uploaded after-action reports and notes with **Pull lessons from these files** (check the ones marked new). Lessons tied to a vendor appear on its profile. Every client brief checks your lessons: relevant ones become a client-facing **Things to plan for** section (phrased as experience, never naming past clients or criticising vendors), and vendor-specific warnings appear in the draft as **For you only** notes that never go in the PDF. The Ask box uses them too.
- **Files**: every brochure, PDF and card photo, grouped by company and searchable.
- **Agencies**: add government agencies (program offices, commands, OSHA regions) the same way as companies; pick Type → Government agency. The brief watches them for solicitations, awards they make, budget and leadership changes.
- **Dossiers**: every new member gets a background dossier automatically while the app is open and online: overview, history, leadership, products or programs, contracts, customers, competitors, how they buy, and how LimeOwl fits. It's shown at a glance at the top of each profile, and the Ask box uses it. Refresh any time from the profile; they refresh themselves after 4 months. About $0.30–0.60 each; turn off in Settings.
- **Handwriting**: notes you've written on cards and brochures are read separately, shown on the draft (fix any [?] words) and saved as a note on the company.
- **Pictures**: dossier research also looks for the company's logo and official product images online. Ones that load are shown in a gallery and saved to the iPad where the website allows it. Remove any that are wrong; tick **OK for customers** on the ones you're happy to send. If none are found, the dossier still has its designed layout: initials tile, product cards with icons, timeline, contracts chart.
- **Email to a customer**: on any profile, tap it, optionally add the customer's name and a line from you, and it makes a one-page branded profile PDF and opens the Share sheet (choose Mail). LimeOwl is the preferred contact (strip under the header). A **Prefer to reach them directly?** box adds their website and contact page (clickable), a short blurb about their team, and up to three names with titles, sales and business development first; untick **Include ways to contact them directly** to leave it out. Personal emails and phone numbers and your notes are never included.
  - **Why they fit**: type what the customer needs (or pick a client brief to reuse its requirement), tap **Draft with Claude**, and edit the paragraph. It appears in a highlighted box near the top. Leave it blank to skip.
  - **LimeOwl's experience**: optional. Write work you've done with them that you'd tell any customer. It's saved with the company for next time and also shows on their dossier. Private opinions belong in notes, which never go out.
  - **Sources**: contracts (and milestones when a source is known) carry a green **Source** link, and a "Sources (tap to open)" line lists every page the profile draws on.
  - **Fits to one page**: the app tries tighter spacing and smaller photos (text never below 9 pt). If it still won't fit, it uses the roomy layout over two pages.

## 5. Back up weekly

**Settings → Export backup** → save to Files / iCloud Drive. iPadOS can clear a web app's storage if the iPad runs very low on space, and Safari data isn't reliably in iCloud backups. To restore or move to a new device: **Import backup**.

## What it can't do

- It can't run at 1 AM on its own or send push notifications: iPadOS doesn't let a web app run in the background, and push needs a server. You run the brief when you open the app.
- LinkedIn: only public pages and posts that search engines index. It can't log in to LinkedIn.

## Updating the app later

Replace the files in the GitHub repository, and change `VERSION` at the top of `sw.js` (e.g. `bullpen-v2`). The app picks up the update the next time it opens with a connection. Your data is untouched.

## Customer branding on client briefs
At the bottom of any client brief, under **Branding**, tick **Use the customer's branding instead of LimeOwl's**. This is off for every new brief. Add their logo (the app picks their colors from it, and you can adjust them), their organization name, and their point of contact (name, title, email, phone). The PDF then uses their logo and colors and shows their contact at the top and bottom of every page. The send button emails answers to that contact, or to you if no email is given. Every mention of LimeOwl comes out: "LimeOwl" becomes "our team" and "LimeOwl's" becomes "our". These details carry over to the next brief for the same client, but the box is never pre-ticked. Dossiers and company profiles always stay LimeOwl-branded.
- A capability area with no partner yet shows **Partner selection pending**, so it reads as an open action rather than a gap.
- Every brief, including customer-branded ones, ends with a small line on the last page: "Research and vendor analysis: LimeOwl Training Technologies, LLC", followed by links to the sources. The PDF's hidden file details also record LimeOwl as the producer.

## Booklets: several profiles in one PDF
In Directory, tap **Email a booklet** (or **Select**, then tap cards). In the booklet panel, type a few letters to find a company and tap it to add it; Return adds the top match. Reorder with the arrows and remove with ✕. Fill in the customer name, an optional cover line, and optionally what the customer needs (or pick a client brief). Then tap **Create booklet**. You get one PDF: a LimeOwl cover with a tappable contents list, then each company's profile (each fitted to one page where practical), with page numbers running through the booklet. If any picks have no dossier yet, the panel offers to build those first.
- **Customer branding on booklets:** tick **Use the customer's branding** in the booklet panel. It's off each time you open the panel. The cover and every profile then use their logo and colors and show their point of contact instead of yours. Your saved LimeOwl experience is left out. A small "Research: LimeOwl Training Technologies, LLC" line stays on the contents page, and in the PDF's file details. The customer's details are remembered for next time.

## Event tags on scans
In **Add & scan**, put the event in "Where did it come from?" (for example I/ITSEC 2026). It stays filled in, even after closing the app, until you change it, and it suggests events you've used before. Every file you scan is tagged with that event. So is each company, along with a short "What they advertised" line that Claude reads off the material. You can edit both on each draft before saving. The company also gets a dated note, for example "At I/ITSEC 2026, they advertised: …". **Files** has event chips to filter by, and the search covers event and advertised text. In Ask, "What did Skyline advertise at IITSEC 2026?" answers from those tags and shows the matching materials.
- **Batches:** set the event and, if you like, **Tags for this batch** once. Choose all the brochures at once, tap **Read it**, then **Save all**. Every company and file gets the event and the tags, and Claude's own tags are kept as well. Both fields stay filled in for the next batch.
- **Re-tagging files you already have:** in **Files**, search or filter, then tap **Tag the N files shown** to set an event and/or add tags to all of them at once. Their companies get the event and tags as well.

## Brochures & cards
Each company profile has a **Brochures & cards** carousel near the top: a first-page thumbnail of every brochure and every card photo. Tap one to show it full screen to a client. Files are attached to their company automatically:
- Scans saved through **Add & scan** attach to the company Claude reads off them.
- Files named after a company (for example "ACME Worldwide Enterprises - vendor materials.pdf") attach by name. Add them in **Files → Add brochures & cards**, and the same matching runs on import, each time the app opens, and as each dossier builds. Files that can't be matched are listed in Files under "Not matched to a company", with an "Attach to…" picker.
The PDF reader is built into the app, so thumbnails also work offline.
