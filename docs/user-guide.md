# 0GDrive user guide

0GDrive is a personal drive — folders, uploads, previews, sharing, trash — that keeps your files on **0G Storage**, a decentralized storage network, instead of a company's servers. Your wallet is your key to the drive, and your **0G Storage account** (signed in with an emailed code) keeps your files and pays for their space: there is no 0GDrive account, no password database and no 0GDrive server holding your files. Everything is **encrypted in your browser before it leaves your device**.

This guide explains how to use each feature and what happens underneath. For the design reasoning see `docs/decisions.md`; for the code, `core/src` (storage, encryption, keys) and `web/src/` (the app).

0GDrive runs on **0G Storage V2** (release v0.2.0, December 2026). That release replaced the testnet: drives made before it (and before V2) don't open in this version; a drive starts separate and empty.

## Getting started

1. **Have a wallet.** 0GDrive works with an Ethereum-style browser wallet extension such as MetaMask, Rabby, Phantom, OKX Wallet or Coinbase Wallet (a Ledger or Trezor works through one of these), or with a wallet app on your phone through **WalletConnect**: choose WalletConnect and scan the QR code with the app (MetaMask, Trust, Binance, Bitget…). Each approval then pops up on your phone.
2. **Get started** on the welcome screen (or **Connect wallet**). With more than one choice (several extensions, or an extension and WalletConnect), **Choose a wallet** opens inline in the start card (the last one you used is at the top). Your drive belongs to the account, not to the wallet app: the same account opens it in any of them. The app then switches the wallet to the 0G network it runs on (currently the **0G Galileo Testnet**, chain ID 16602); approve the switch if asked.

   Once connected, the app reconnects by itself next time, without a prompt, as long as the wallet still allows this site. During setup, **Switch wallet** at the bottom of the card lets you pick another wallet; once your drive is open, **Settings** → **Account and funds** offers **Copy wallet address**, **Switch wallet or account** (pick another wallet app, or another account in yours) and **Disconnect** (this device stops reconnecting until you connect again). Switching accounts inside your wallet works too: the app starts over in the new account.
3. **Sign in to 0G Storage.** Enter your email and choose **Email me a code**, type the **Verification code** from the email, then choose **Continue** (**Back** lets you change the email, and **Send a new code** resends it). Your files are kept by your account at 0G — the same account in every 0G app — which pays for the space they take. Your wallet needs no 0G: nothing in the drive sends a transaction.

   Your account needs funds before the drive can be created. Until it has them, the setup screen asks you to add funds, shows **Copy account ID** and **Add funds by card**, and **Create my drive** waits. **Add funds by card** takes an amount in dollars ($0.50 to $10,000) and opens Stripe's card page in a new tab: pay there, come back, and the drive sees the payment by itself (Stripe returns you to 0G's console page; you can close that tab). On the testnet you can also copy your account ID and send it to your 0G contact, who funds it. Once the account has funds, **Create my drive** comes back.
4. **Create your drive.** Choose **Create my drive**. A random *drive key* is generated in your browser, its storage key is registered with your 0G Storage account, then your wallet asks for:
   - **2 signatures of the same message** — the recovery signature. The app checks that your wallet signs it the same way both times: on a new device, that signature is what unlocks your drive.
   - **1 signature linking your wallet to your drive**, so the app can tell your drive from anyone else's.

   Recovery is on from the start; there is nothing else to set up. If setup stops halfway (a closed wallet window, or an account not funded yet), the screen offers **Finish setup**: it uses the same drive key.

   **If your wallet gives a different signature each time** (some smart-contract, passkey, MPC and social-login wallets), the app says so after the first two signatures and shows **Set up with a recovery password**: type a password twice (at least 12 characters), then approve 1 wallet signature. Such a drive opens on another device only with that password or the key file — the app offers **Export key file** as soon as setup ends. A smart-contract wallet that isn't deployed yet is refused before the drive is saved: make one transaction from it first, or use another wallet.

If your account already has this wallet's drive, the screen says **Open your drive** — choose **Open my drive** and sign once (or choose **Use password instead**, or **Import a key file**). One account holds one drive: if it has another wallet's drive, the screen says so — choose **Connect the other wallet**, or sign in with a different email.

## What it costs, and what asks your wallet

Your drive has its own **storage key**, derived from your drive key and registered with your 0G Storage account. It signs every upload and change itself, in your browser, and the account pays for the space. So after setup, **using the drive asks your wallet for nothing**: no prompt per upload, folder or rename.

| Action | Wallet prompts |
|---|---|
| Create your drive | 3 signatures, no transaction (after an email sign-in) |
| Upload files, new folder, rename, move, trash, restore, delete forever, empty trash, organize moves | nothing |
| Set or change the recovery password | nothing |
| Restore your drive on a new device | an email sign-in, then 1 signature (or the password, or the key file), no transaction |
| Create a share link | nothing |
| Browse, preview, download, search | nothing |

**Your 0G Storage account** shows in **Settings** under **Account and funds**: **Account** shows **Active** when it can store files, or **Stopped** with the reason when it can't (such as out of funds), along with **Copy account ID**; **Balance** shows what's left, what's owed, how long it lasts at current usage, and **Add funds** to pay by card (the same as before setup; it asks you to sign in with your email first when you haven't this visit, and only the drive's own account email is accepted). The balance appears after you sign in with your email once: the drive then registers a read-only key on your account, derived from your drive key, that can read the account (its balance and spend) and nothing else, and reads the balance with it from then on, every minute, signed in or not. You can revoke that key at 0G; the next sign-in registers a new one. The account pays in USD: on testnet $0.0137 per TB-hour for each of the 5 copies kept (about $0.25 per GB a month), and an upload needs a balance covering a week of everything the account would then hold. When the balance will last under a week, a **Low balance** pill and notice appear; while the account is stopped, an **Uploads paused** pill and notice say why, with **Add funds** when funds are the way back (a spent budget says when it resets instead). Clicking **×** hides a notice for this visit, and clicking its pill in the top bar opens it again. Uploads are refused before anything is sent; an upload refused on the way fails with the reason in words. Keep it funded: an account whose balance stays negative for 2 hours (testnet) may have its files erased. **Delete forever** (from **Trash**) deletes the file from 0G Storage and stops its cost; replaced versions of your folder listings are deleted the same way.

## On a phone

Phone browsers have no wallet built in. Two ways in:

- **Connect your wallet app** (WalletConnect): you stay in Safari or Chrome. Pick your wallet app (**MetaMask**, **Trust Wallet**, **Binance Wallet**, **Bitget Wallet**, or use **Copy the connection link** to paste into another one); it opens and asks you to connect; come back to the page. Later approvals (opening your drive, say) work the same way: a bar says "Approve in …" with a button that opens the wallet app. To come back after approving, tap **◀ Safari** / **◀ Chrome** at the top left of the screen (iPhone) or use the app switcher; your page is where you left it.
- **Open 0G Drive in a wallet app's own browser**: **MetaMask**, **Trust Wallet**, **OKX Wallet** or **Coinbase Wallet** (or use **Copy this link** and open it in another wallet's browser).

With the second way, the wallet app's browser is separate from your phone's browser: your drive opens there as on a new device (connect, then open it with your wallet or recovery password). Some wallet apps lock or close their browser when you switch apps; you'll then reconnect when you come back.

## Uploading files

- Drop files anywhere on **My drive** or a folder, or choose **New** at the top of the sidebar and then **Upload files** to pick files. On a phone, use the floating **Upload** button at the bottom right instead. Uploads start immediately on drop or pick and go into the folder you are viewing.
- **No wallet prompt.** Each file is encrypted on your device and sent to 0G Storage, two at a time; then the folder's listing is saved, so the whole drop appears at once.
- The **Uploads** drawer shows each file's state: *queued → preparing… → hashing and encrypting… / storing segments… (with %) → saving to your drive… → uploaded*. A connection that drops mid-file is resumed from where it stopped.
- If your 0G Storage account is stopped (out of funds, say), uploads are paused and **Upload files** in **New** is dimmed. Choosing it brings back the notice that explains why, in every view. On a phone, the floating **Upload** button is dimmed and the notice or the line above your files explains why. A file refused during its upload fails with the reason in words and an **Add funds** link when applicable.
- You can keep dropping or picking files while an upload runs; they queue and go up next.
- **A name that's already in the folder** (ignoring upper/lower case, including files still uploading there, or the same name twice in one drop): you're asked first, with an editable name field for each such file, filled in with “name (1).ext”. **Keep both** uploads them under the names in the fields (edit any of them; a name already used there, or given to two files, is refused); **Replace** moves the existing file to **Trash** (you can restore it) in the same change; **Skip** uploads only the other files; **Cancel** uploads nothing. Two files in a folder never share a name.
- If some files fail, the others are still added; each failed one shows its reason in the **Uploads** drawer and in **Activity**. Keep your local copy and try again.

Every file gets its own random key; the file is encrypted with it before upload, and that key is stored (locked under your drive key) in the folder's listing.

## Folders, trash, activity and sync

- **New folder** creates a folder in the current folder (no wallet prompt). On a computer, choose **New** at the top of the sidebar: it holds **New folder** and **Upload files**. On a phone, use the floating **New folder** button at the bottom right. The sidebar shows **My drive** and the folder tree; click a folder to open it, the arrow to expand it. The arrow at the end of the **My drive** row hides or shows the whole tree (on a computer). Double-click a folder or **My drive** to expand it, or to collapse it when it is expanded. A folder that holds only one subfolder and no files shares a row with it (“Spark / consensus”); click a name in the row to open that folder. A longer row shows two names — the folder you have open, if it's in the row, and the last — with **…** for the rest (“… / transformer / inference”); click **…** to unfold the row into a row per folder. Past four levels the tree stops indenting further and shows a thin bar for each level deeper instead, so names keep their room. A folder's rename, move and trash buttons appear at the end of its row while you point at it (on a phone, on a line under the open folder's row), so names keep their room. In a shared row they act on the folder you have open, or the last one in the row.
- **Deep paths**: the breadcrumb bar above the files names every folder up to **My drive** and stays on one row. On a narrower window, a path of four or more levels shows **…** and the last two folders. On a phone, a path of three or more levels shows **…** and the folder you have open. Click **…** (**Show the whole path**) for a menu of the hidden folders, and choose one to open it. A long folder name is cut short in the bar: point at it to see the whole name.
- **Subfolders show above the files** of the folder you're in, in the list (with how many folders and files each holds) and as tiles in grid view; double-click one on desktop (or tap on a phone) to open it (single-clicking a folder does not select it). Each has rename, move and trash actions.
- **Rename** (in a file's action menu) changes its name, with no wallet prompt. The file itself isn't re-uploaded: names live only in your folder's encrypted listing. A name already used in the folder (ignoring upper/lower case), an empty name or one containing “/” is refused. Changing the extension doesn't change how 0GDrive opens the file. With on-device AI on, the file's search data is updated for the new name. Share links you already sent keep showing the old name, and still work.
- **Rename a folder** from its action menu or the folder tree on the left (on a phone, open the navigation menu). However much is inside, nothing is re-uploaded, and its files and subfolders stay where they are. A name another folder beside it already has (ignoring upper/lower case), an empty name or one containing “/” is refused. If you have the folder open, you stay in it under its new name.
- **Move files or folders** by dragging files, selections, or folders onto folder rows, breadcrumbs, or the sidebar folder tree, or with **Move to…** from a file's or folder's action menu, the folder tree, or the selection bar when several files are selected. Choose a destination folder and select **Move here**, or create a destination folder inline with **New folder in “…”**, enter its name, and choose **Add** (the folder is created together with the move when you choose **Move here**). Nothing is re-uploaded; a moved folder keeps everything inside it. A name already used where you're moving to (ignoring upper/lower case) is refused, and a folder can't go into itself. If you have the moved folder open, you stay in it at its new place.
- **Select files** with their checkboxes; **Select all** (the box at the top of the list, or above the tiles in grid view) picks every file in the folder, and clicking it again clears them. A dash in it means only some are selected.
- **Move to trash** (from a file's or folder's action menu, the folder tree, or the selection bar after selecting several files).
- **Trash** (sidebar): **Restore** puts a file (or selected files) back where it was. If its folder has a file of the same name by then, the restored one is named “name (1).ext” and **Activity** says so. **Delete forever** permanently deletes the file (or selected files) from 0G Storage after you confirm, stops its rent, and makes share links to it stop working. **Empty trash** deletes everything in **Trash**.
- **Files stay in trash for 30 days**, then they're deleted forever (each shows its days left). Until then a file in trash keeps its rent. Anyone who downloaded the encrypted file before, or holds a link with its key, may still have a copy.
- **Leftovers are cleaned up.** About once a day, after your drive opens, the app looks for files that this browser stored for your drive and that nothing in your drive uses any more (a deletion that failed on the network, an upload that never finished) and deletes them, so they stop costing rent. Files from the last day are left alone (another device may still be finishing an upload). It never deletes anything else in your 0G Storage account: other drives' and other apps' files are left as they are.
- **A change is all or nothing.** Each change (an upload's listing, a rename, a move…) becomes visible in one step, when its new drive *root* is saved; until then nothing has changed. If the page closes before that, the change simply didn't happen: do it again. Two devices changing the drive at the same moment are merged.
- **Activity and sync** (sidebar → **Activity**): lists recent uploads, moves, renames, deletions, and shared links under a heading for each day, newest first. **Failures only** appears when any action has failed so you can filter to errors. Changes from your other devices show up by themselves: while the drive is open and its tab visible, it checks 0G Storage every 30 seconds (and as soon as you come back to the tab) and updates the view in place, keeping the folder you have open (followed if it was renamed). It waits while something is running or a dialog is open. Choose **Check now** in **Activity** to check right away.
- **Type** (in the toolbar next to **List view** / **Grid view** on **My drive**, folders, search results, and **Trash**) filters the visible files by file type — **Documents**, **Images**, **Videos**, **Audio**, **Archives**, or **Other**. Pick one or more types; click **×** on the active pill or choose **All types** to clear the filter.
- **List view** / **Grid view** toggle switches the file view; photos, videos and SVG images show thumbnails, and PDFs their first page (with a “PDF” badge in the grid). Other files show an icon for their type (PDF, document, spreadsheet, presentation, text, code, archive, audio, video, ebook, design, font, app); in the grid it also shows the extension, e.g. “PPTX”.

## Preview and download

Double-click a file on desktop (or tap on a phone) to preview it (single-clicking a file on desktop selects it; images, PDFs, text and code up to 2 MB, audio, video; files up to 100 MB), or use **Download** from the file's actions or preview bar. Files are downloaded from storage nodes and decrypted in your browser. In Chrome on iPhone a download opens the share sheet (**Save to Files**, Photos, …); if it doesn't open by itself, tap **Save** on the note that the file is ready. Since 0G Storage v0.4.0 (December 2026) your files are private to your 0G Storage account: every read, previews and thumbnails included, comes from 0G's **hot storage** nodes on a ticket your drive's key signs (no wallet prompt), and is paid by your account, $0.05 per GB downloaded on testnet. When the account can't pay (out of funds, stopped), files can't be opened until it can. Big uploads are cached on a hot node right away, so their first preview is fast too. An HTML file opens as the page it shows (**Source** shows its text): safely — its scripts don’t run, links don’t open and nothing is loaded from the internet. A Markdown file (`.md`) opens formatted — headings, lists, tables, code — under the same rules (images from the internet show as their description); **Source** shows its text. PDFs open as scrollable canvas pages with a page counter on desktop as well as phones and tablets; for zoom or search, download the file. Previewed files are kept on this device **still encrypted**, so the next preview is instant. Thumbnails made by the browser are kept on this device (unencrypted, never uploaded) for speed; clearing the site's data removes them.

## Sharing

Choose **Share** on a file (or in its preview), choose how long the link works under **Expires** (**1 day**, **3 days** or **7 days**; 7 is 0G's most), then **Create link** and **Copy link and close**: anyone with the link can download and decrypt that one file until then. The file's key and a signed permission to read it ride in the part of the URL after `#`, which browsers never send to a server. Treat the link like the file itself. Works for anyone, no wallet needed. Your 0G Storage account pays for each download through the link.

Creating a link stores nothing and needs no approval. A sent link can't be withdrawn on its own (the recipient may already have the file); it ends on its date, and **Delete forever** makes it stop working sooner. Links made before 0G Storage v0.4.0 (17 December 2026) carry no permission and no longer open: make a new one.

Sharing to a wallet address (a link only that wallet can open) is off for now: since Storage v0.2.0, the app can't look up someone else's drive from their address.

## Settings: account and funds

Open **Settings** from the sidebar. The **Account and funds** section shows:

- **Account**: your 0G Storage account's standing — **Active**, **Stopped** with the reason (such as out of funds or spending limit reached), or **Not set up** while the drive's key isn't registered — and **Copy account ID**.
- **Balance**: your remaining balance, how long it lasts at current usage, and **Add funds** to pay by card through 0G Pay and Stripe (once you've signed in by email; see above).
- **Wallet**: your connected wallet address (with copy), wallet 0G balance, and **Switch wallet or account**.
- **Session**: **This browser** and **Disconnect**. In read-only mode (opened with a recovery password), this section instead shows **Close this drive** and **Delete everything…**.

The standing and your wallet's balance are read again every 30 seconds while the page is open. **Settings** also holds **Appearance** (**Theme**: **Dark** or **Light**, and **Language**) and **Network** (**0G Galileo Testnet (16602) · Storage V2** and **Get testnet 0G**).

## Security: recovery, password, key file

The **Security and recovery** section in **Settings** shows:

| Row | Meaning | Action |
|---|---|---|
| **Recovery** | Your drive key, locked to your wallet's recovery signature and kept with your drive on 0G Storage. On a new device: connect wallet → sign in by email → **Open my drive** → sign once. **Password only** for a drive set up with a recovery password instead. | — (on from setup) |
| **Password** | A second lock on the drive key, for when you lose the wallet: opens this drive in read-only mode (deleting allowed), after signing in with your email. | **Set** / **Change** (no wallet prompt) |
| **Key file** | A copy of your drive key to keep offline. | **Export** |

The locked copies of your drive key live in your drive's **card**: a small public record at the start of your drive's root file, with your wallet address, your drive's storage key, your wallet's linking signature and your share key. It's readable by any key of your 0G Storage account, so a new device signed in to it can find and unlock your drive; without your wallet's signature, the password or the key file, it's only encrypted bytes.

### Recovery password

In **Settings** under **Security and recovery**, **Set** opens a dialog: type the password twice, at least 12 characters. Use several unrelated words — the locked copy is public, so anyone can try guessing offline, and **nobody can reset it for you**. Setting a new password replaces the old one (the old one stops working). It's saved with your drive, with no wallet prompt. **Set** shows as **Change** after it's saved.

### Lost your wallet?

On the start screen (no wallet connected), choose **Lost access to your wallet?**. Sign in to 0G Storage with your email, then enter your **Wallet address** and **Recovery password**, and choose **Open drive**. The drive opens **read-only**: you can browse, preview, download and share files, and delete them (**Move to trash**, then **Delete forever** in **Trash**, or **Empty trash**), but not upload, move, rename or tag (that needs the wallet). Files in trash are still paid for until they're deleted forever: the 30-day clean-up only runs on the drive's own device. A **Read-only** pill and notice appear at the top (with **Connect wallet** to return to the start screen). In **Settings** under **Account and funds**, **Delete everything…** deletes every file your account stores, the drive included, and closes it; it says how many files and how much space first, and wants **DELETE** typed. The drive key is kept in memory only — nothing is saved on that device; **Close this drive** in **Settings** closes it. Export the key file from **Settings** under **Security and recovery** if you want a copy. This works only if a password was set before the wallet was lost.

**No password?** Your account keeps paying for the files until they're deleted, wallet or not, but it can't charge more than you've added: top-ups are one-off card payments. To stop the cost, open **Lost access to your wallet?**, sign in with your email, and choose **delete all files in this account** (no wallet or password needed). Without the drive key the files can't be read, so this can't save anything: it only deletes. Left alone, the files use up the balance, the account stops, and 0G may erase them (after 2 hours on testnet).

### Key file

In **Settings** under **Security and recovery**, **Export** downloads your drive key. Anyone with this file can read your whole drive — store it offline. To use it on another device, choose **Import a key file** on the sign-in, create, or restore screen, paste the key or select **Choose key file**, and choose **Import key**.

### What if…

- *I lose my wallet, no password, no key file* — the drive cannot be opened. There is no reset: 0GDrive has no server that knows your keys.
- *Someone gets my key file / drive key* — they can read every file uploaded so far, permanently (the encrypted data is public and immutable).
- *I clear my browser data* — connect the wallet, sign in by email and choose **Open my drive** (one signature), or choose **Use password instead** or **Import a key file**.
- *I lose access to my email* — a device that still has your drive key keeps working. A new device needs the email sign-in to find the drive, or the key file.
- *My storage account runs out* — uploads are paused until it's funded again; fund it promptly, as an account whose balance stays negative may have its files erased (after 2 hours on testnet).

## Search and organize (on-device AI)

Open **Settings** → **Search and on-device AI** → **Smart search and organize**. When on, AI models run **inside your browser** — no file content or query leaves your device. They download once (~250 MB; the text model comes from 0G Storage) when your drive opens; the photo part is only loaded into memory the first time you upload or search photos.

**On phones it starts off.** The models need about 600 MB of memory, and some phones and wallet apps' browsers close the page or fail to load them when it runs short. You can still turn it on; the app asks first. Search by file name works either way.

- **Search your drive — English and Chinese**: use the search box in the top bar (or the search button on phones). Finds files by meaning, e.g. "猫" finds a cat photo named IMG_0001.jpg, "lease contract" finds a PDF named in Chinese. Names with accents (café, José) work too; text in other languages (Japanese, Korean, Russian…) is matched by file name and exact words only. Matches names, text excerpts and photo content.
- What a file is about is what's indexed: for a paper its title and abstract, not its authors and affiliations; for other text, its content without greetings, signatures, attendee lists or license headers (the file's opening is still shown in results, and searching an author's name still finds their papers). The whole file is read too: up to 10 short passages spread across it (a PDF's first 30 pages, a text file's first 256 KB; references, tables and equations left out), so a long report or paper is found by what's inside it and grouped with files on the same subject, not just by its opening. Files indexed before this was so are indexed again in the background, the same way files without an index are.
- New uploads are indexed automatically. Files without an index (uploaded with smart search off, before the models were ready, or from another device) are found and indexed **in the background**, anywhere in the drive, one at a time while you're not uploading or previewing. **Settings** → **Search and on-device AI** shows "N files to index for search" while it works; search on this device uses them straight away.
- Those entries are saved in your drive (for your other devices) with **your next change** — an upload, rename, move or new folder. To save them right away, use **Save** next to "N indexed on this device" in **Settings** under **Search and on-device AI** (no wallet prompt).
- "N indexed by name only": files whose content couldn't be read (or has no text, like a scanned PDF); search matches their names.
- **Suggest organization** (in **My drive**) proposes moving files to better-matching folders; the moves you pick are made in one change, with no wallet prompt.
- When off, search matches file names only.

## Tags

Sidebar → **Tags** shows your files across every folder in a table grouped by tag: your own tags first, then auto tags, then **No tag** for untagged files. A file can have several tags: a paper can appear under **Research papers** and a tag of yours.

- **Your tags** — choose **New tag** in the toolbar and give it a name, e.g. *Blockchain*: files that fit the name get it (smart search on). To tag files by hand, select one or more files and choose **Add tag** in the selection bar: a search-first picker opens (**Find or create a tag**) where you can toggle existing tags (including auto tags) or select **Create tag “…”** to make and apply a new one. Rename or delete your tags from each tag's heading (**Rename** and **Delete**); deleting a tag leaves its files where they are.
- **Auto tags** — Finance, Work, Research papers, Contracts & legal, Travel, Health, Study, Recipes, and for photos Screenshots, People, Pets & animals, Food, Nature & places. Found by the on-device AI from what search already knows about each file (with smart search on); a file gets at most two, and one it isn't sure about gets none rather than a wrong one. A file known by its name alone (too big to read, or no text in it) needs a clear name.
- **No tag** — lists files that do not currently have a tag.
- **Suggest tags** (in the toolbar next to **New tag**, with smart search on) looks for groups of files close in meaning that no tag holds yet — e.g. your papers on LLM agents — and shows each with its files and a name it guessed from their words. Names are rough ("Model agents · llm agents") and come from what the files are about, not who wrote them: author lists (words that read like a person's name), greetings and signatures, license headers, emails, IDs and dates are left out; when no word clearly fits, the box is empty. Edit one, then **Keep** it to make it one of your tags, on those files, or **Dismiss** it. Nothing is saved until you keep one. It groups files whose text was read (not photos, not files known by name alone), 3 or more at a time. A tag you kept from a suggestion **grows**: a new file whose nearest files mostly have it gets it by itself (removed by hand, it stays off). After you upload, new or grown groups show as **N new** next to **Tags** in the sidebar and on **Suggest tags**.

Each file row in a tag group shows the folder it's in (click the folder name to open it), its size, and its upload date. If a file doesn't belong under a tag, open its action menu and choose **Remove the … tag** to take the tag off, and it stays off.

What you make by hand — your tags and the files tagged or untagged — is saved in your drive, encrypted like the rest (no wallet prompt), so your other devices see it. The grouping itself is worked out on each device and never stored.

## Assistant (this help panel)

The assistant answers questions about 0GDrive and 0G. It runs in a separate, isolated part of the page: it **cannot see your files, file names, keys, or wallet address** — only on/off facts such as "recovery is on" or "no recovery password" — and it never asks for passwords or keys. It uses your own 0G Private Computer API key (create one at https://pc.0g.ai → Dashboard → API Keys → Create), stored only in the assistant's part of this browser (on iPhones and in Safari, asked again if you haven't used the assistant for a week); you pay 0G directly per question — usually 0.05–0.25 0G (a few US cents), shown under each answer. Questions go to the GLM-5.3 model running in a secure enclave (TEE) via the 0G Router. Open it with **Ask** in the top bar (on phones, through **Ask the assistant** in the navigation menu). It can point at controls on the page: the control pulses. Answers link to their sources; check them, answers can be wrong.

## How it works underneath

- **0G Storage V2** stores files through a relayer (`https://galileo-storage-v2-relayer.0g.ai` on testnet): each upload is signed by your drive's storage key (an EIP-712 statement, in your browser), sent in parts, and identified by its *data hash*. The key is registered with your account at the **0G account service** (signed in by an emailed code, through the drive's own relay, `/_account`, as that service doesn't answer web pages directly); the account owns the files and pays for them. Deleting a file stops its cost.
- **Drive structure** lives in small encrypted *listing* files: one for the folder list, one per folder with its file records (name, size, data hash, the file's locked key, search entry), one for trash. A **root** file names the current version of every listing; each change uploads the new listings, then a new root, and the replaced ones are deleted one change later.
- **Finding your drive** needs no 0GDrive server. On a new device: the email sign-in registers a short-lived *session key* (an hour) with your account, which lists the account's files; the newest file starting with the root marker whose **card** is signed by your wallet is your drive's root, and the card holds the locked drive key. Unlock it (signature, password or key file), and the rest of the root decrypts. A device that already has your drive key lists the account with its storage key directly, with no sign-in.
- **Encryption**: per-file AES-256 keys; file keys locked under your drive key; the drive key locked under a key derived from a fixed wallet signature (HKDF) and optionally your password (PBKDF2, 600k rounds). The storage key is derived from the drive key, and the share key from the wallet signature; neither leads back to the key it came from.
- **Network**: 0G Galileo testnet (chain 16602, RPC https://evmrpc-testnet.0g.ai); storage on 0G Storage V2 (v0.2.0) through its testnet relayer; accounts at https://galileo-account-server.0g.ai.

## Troubleshooting

- **"Looking for your drive" for long** — the app lists your 0G Storage account; slow or failed. If it says **Could not reach 0G Storage**, use **Try again**. Never create a new drive while this is unknown.
- **No sign-in email** — check spam; choose **Back** to enter a different email address, or **Send a new code** to resend. A wrong or expired code says so; too many tries asks you to wait a few minutes.
- **"Your 0G Storage account has run out of funds"** (the notice above the drive), **"Not enough funds in your 0G Storage account"**, or **Settings** → **Account and funds** says **Stopped · Out of funds** — choose **Add funds** (on the notice, or in **Settings** under **Account and funds**) to pay by card, or on testnet send your account ID (**Copy account ID**) to your 0G contact; once funded, upload again (or **Finish setup**).
- **"This account belongs to another wallet"** — one account holds one drive: choose **Connect the other wallet**, or sign in with a different email.
- **"Smart search models failed to load (…)"** — the reason is in brackets (also in **Activity** and **Settings** → **Search and on-device AI**). *Not enough memory on this device* is common on phones and in wallet apps' browsers: smart search needs about 600 MB of memory there; search keeps matching file names. *Couldn't download the models* — check the connection and retry from the search box.
- **A change didn't happen** — the page closed before it was saved; do it again.
- **A file disappeared after refresh** — another device may have changed the drive; the view updates by itself within about 30 seconds, or open **Activity** and choose **Check now**.
- **"The drive key on this device belongs to a different drive"** — open this wallet's drive using the prompt below it.
- **Phone: stuck at "Reconnecting…" / "Connecting…", or "WalletConnect could not start a connection"** — what WalletConnect saved in this browser can get stuck. Tap **Start a new connection** (it clears only that, not your drive), then connect your wallet app again. Adding `?debug=wc` to the address shows WalletConnect's log on the page, for a screenshot when reporting a problem.
- **A link says it's from the previous storage network, or the file isn't found** — it was made before V2, or before Storage v0.2.0 replaced the testnet; that file is gone.
- **A link says it was made before 0G Storage made files private, or that it expired** — ask the sender for a new link.
- **"… files in your 0G Storage account couldn't be read just now"** — the drive couldn't read your account's files, so it can't tell whether your drive is there; it offers nothing until it can. Try again in a minute.
