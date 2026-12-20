# Polyglot Procedural Hardware Dev Kit Program

Status: program design, December 19, 2026. Nothing in this document is a
product announcement, a price commitment, or a license offer. Hardware prices
are dated observations from the sources cited. License and royalty terms are
options for decision, not executed agreements.

Program owner: Aries Drake Hilton, co-owner and CTO, SunSiteVR LLC. The kit
carries SunSiteVR branding by his direction. Polyglot Procedural Engine is his
personal engine work; SunSiteVR LLC is the seller of record for the kit and
the operator of the SunSiteVR.com store under this program.

## Claims, Implications, Methods, Proofs

Claims:

1. Polyglot Procedural can ship inside a hardware dev kit shaped as a game
   console, with everything needed to build and ship games supplied in the box.
2. A developer who buys the kit can build a game on the kit, package it on the
   kit, and distribute it for sale through SunSiteVR.com under a written
   license, with SunSiteVR collecting a royalty on sales through the store and
   through other distribution channels.
3. The engine's zero asset dependence makes the kit practical: games are code
   and math, so packages are small, the OS image is reproducible, and the kit
   works offline.

Implications: the kit is the console, the engine is the toolchain, and
SunSiteVR.com is the store. One purchase puts a developer inside all three.
Revenue comes from three places that reinforce each other: kit hardware sales,
store royalty on games sold through SunSiteVR.com, and engine royalty on games
sold through other channels.

Methods: this document. Comparable hardware and licensing structures are
researched from primary sources where possible, cited inline, with estimates
labeled as estimates. Worked royalty math is shown in full.

Proofs so far: the engine runs today in the browser with Genre Blocks
drag-and-drop and runtime graph execution (v3.37.0), and Gambit Vanguard is
built and playable inside the engine as the reference game (v3.38.0). The kit
itself is unproven until the Phase 0 prototype gate in the roadmap passes on
real hardware. Every hardware and revenue figure below is labeled sourced or
estimated, and no figure is a forecast.

## Name sheet

Naming rule applied before building: article term, implemented mechanism,
shipped name.

| Term in direction | Implemented mechanism | Name used in this document |
| --- | --- | --- |
| Hardware dev kit designed as a game console | Single-board computer in a console enclosure, controller, preinstalled OS image, boots into Polyglot | SunSiteVR Polyglot Dev Kit |
| Entry and pro tiers | Two board options, same OS image family, same store pipeline | Dev Kit (entry), Dev Kit Pro |
| Build and ship in partnership | Written developer license, store distribution agreement, royalty accounting | Polyglot Developer License |
| Distribute for sale on SunSiteVR.com | Signed package upload, review, store listing, royalty split at checkout | SunSiteVR Store |
| Game package format | Deterministic signed bundle produced on the kit | .ppgame package |

Names are working names for his approval. Nothing is trademark-cleared yet.

## The three parts

1. **Engine software.** Polyglot Procedural Engine: zero asset files, every
   visual and sound generated in code at runtime, polyglot core (TypeScript,
   C++, Python, C#, Swift, Kotlin), Genre Blocks drag-and-drop with runtime
   graph execution, tactics system, sensor and biosignal ingestion, WebXR
   path. The kit runs the same engine build that ships on GitHub, pinned to a
   tested version per OS image release.
2. **Hardware kit.** SunSiteVR branded console-form-factor computer with
   controller, power, storage, cables, and a preinstalled OS image. Boots
   straight into Polyglot. No separate PC required to build or ship.
3. **Store.** SunSiteVR.com, which already has a store set up. Under this
   program it becomes the distribution channel for kit-built games, with the
   intent disclaimer in this document posted before any developer sales begin.

## Comparable hardware, researched December 19, 2026

Memory-driven price increases moved every comparable in 2026. Figures below
are current list observations, not launch prices.

| Platform | Current price | What it is | Fit for the kit |
| --- | --- | --- | --- |
| Raspberry Pi 5, 8GB | $175 board only [1][2] | Quad-core Arm, VideoCore VII GPU, Vulkan 1.2, dual 4Kp60 HDMI, GPIO, PCIe | Entry tier. GPIO and camera interfaces suit sensor and XR experiments. Board price more than doubled from its $80 launch price, so the kit margin must be planned at $175, not $80. |
| Raspberry Pi 5, 4GB | $110 board only [2] | Same board, less memory | Possible cost-down entry variant if the OS image proves out in 4GB. Not the default; engine plus browser plus build tools want 8GB. |
| NVIDIA Jetson Orin Nano Super Developer Kit | $399 kit [3][4] | 8GB, 67 TOPS AI, carrier board and power supply included, storage added by buyer | Pro tier. Real GPU compute and CUDA path for procedural generation, inverse rendering, and on-device AI. Launched at $249 in December 2024, raised to $399 in July 2026. |
| Intel N150 mini PC, Beelink EQ14 class | $389 complete [5] | 16GB RAM, 500GB SSD, dual 2.5GbE, Windows 11, case and power included | Fastest Phase 0 prototype: complete x86 machine, no assembly. Weak integrated GPU and no GPIO make it a poor shipping console, but an excellent first bench unit. |
| Steam Deck OLED 512GB | $789 [6] | Handheld console PC, SteamOS | Price ceiling reference. A dev kit priced far under a Steam Deck reads as a tool, not a toy. Valve raised the price from $549 in May 2026 citing memory and storage costs. |
| Meta Quest 3S 128GB | $349.99 [7] | Standalone XR headset, Snapdragon XR2 Gen 2, 8GB | XR target reference. The kit does not compete with the headset; it builds for it through the engine WebXR path. Meta raised the price from $299.99 in April 2026. |

Sources:

1. Raspberry Pi, price rise announcements, December 2025 through November
   2026, summarized with list prices at
   https://selfhostinghq.com/getting-started/raspberry-pi-cost/ and
   https://www.raspberrypi.com/news/1gb-raspberry-pi-5-now-available-at-45-and-memory-driven-price-rises/
2. Raspberry Pi 5 list prices after November 2, 2026: 4GB $110, 8GB $175,
   16GB $385. https://bitcritiq.com/raspberry-pi-5-price-increases/
3. NVIDIA Jetson FAQ price table, Orin Nano Super Developer Kit $399, checked
   November 2026.
   https://physicalailab.io/en/jetson-orin-nano-super-developer-kit-price-whats-in-the-box/
4. Arrow listing, same kit at $399.
   https://www.arrow.com/en/products/945-13766-0000-000/nvidia.html
5. Beelink store, EQ14 16GB/500GB at $389, checked December 2026.
   https://www.bee-link.com/products/beelink-eq14-n150?variant=46285631291634&sv1=affiliate&sv_campaign_id=1154409&source=aw&sscid=34449_1796566775_2ede53b9f7d4ceb524c53a4276773275&awc=34449_1796566775_2ede53b9f7d4ceb524c53a4276773275&sscid=34449_1796566775_2ede53b9f7d4ceb524c53a4276773275
6. Valve Steam Deck news, May 27, 2026: OLED 512GB $789, 1TB $949.
   https://store.steampowered.com/news/app/1675200/view/672869045073085559
7. Meta, Quest pricing update effective April 19, 2026: Quest 3S 128GB
   $349.99, 256GB $449.99, Quest 3 512GB $599.99.
   https://www.meta.com/blog/update-meta-quest-pricing/

## Hardware tiers and bill of materials

Estimates are labeled (est.) and are planning figures at single-unit retail,
not supplier quotes. Volume pricing is a Phase 2 task. Totals are arithmetic
from the lines shown.

### Entry: SunSiteVR Polyglot Dev Kit

Console form factor: board inside a SunSiteVR branded enclosure sized like a
small game console, front power button and status light, rear HDMI, USB,
Ethernet, and microSD recovery slot. One controller in the box. Keyboard and
mouse are bring-your-own USB or Bluetooth; Genre Blocks is usable with
controller plus on-screen keyboard, and full code editing expects a keyboard.

| Item | Price | Basis |
| --- | ---: | --- |
| Raspberry Pi 5, 8GB | $175 | List price, source 2 |
| 27W USB-C power supply | $12 | (est.) official-class supply |
| Active cooler and console enclosure | $25 | (est.) |
| 256GB NVMe SSD and PCIe adapter | $55 | (est.) |
| Wireless game controller | $35 | (est.) |
| HDMI and USB-C cables | $15 | (est.) |
| microSD recovery card with OS image | $12 | (est.) |
| Packaging, printed quick-start, labels | $15 | (est.) |
| **BOM total** | **$344** | Sum of lines above |

Indicative retail target: $449 (est.). That leaves $105 per unit over BOM for
assembly, testing, warranty reserve, payment fees, and margin, before shipping
and tax. The target sits between a Quest 3S at $349.99 and a Steam Deck OLED
at $789, which is the correct shelf for a build-and-ship console.

### Pro: SunSiteVR Polyglot Dev Kit Pro

Same enclosure language, larger thermal solution, Jetson compute for GPU
procedural work, inverse rendering, and on-device AI experiments.

| Item | Price | Basis |
| --- | ---: | --- |
| Jetson Orin Nano Super Developer Kit | $399 | List price, sources 3 and 4; includes carrier board and power supply |
| 512GB NVMe SSD | $70 | (est.) |
| Console enclosure and thermal kit | $45 | (est.) |
| Wireless game controller | $35 | (est.) |
| HDMI and USB-C cables | $15 | (est.) |
| microSD recovery card with OS image | $12 | (est.) |
| Packaging, printed quick-start, labels | $20 | (est.) |
| **BOM total** | **$596** | Sum of lines above |

Indicative retail target: $749 (est.), $153 over BOM on the same basis as the
entry tier.

### What is in the box, both tiers

Console unit with Polyglot OS image preinstalled, controller, power supply,
HDMI cable, recovery microSD, printed quick-start card with store developer
onboarding steps, and a developer license key card that binds the kit serial
to a SunSiteVR developer account. Everything needed to build and ship is in
the box except a display and, for code editing, a keyboard.

## OS image plan

One image family, two board targets, versioned together.

- **Base.** 64-bit Linux (Raspberry Pi OS class on entry, JetPack class on
  Pro), minimal desktop, kiosk-style Polyglot launcher as the home screen.
  Console behavior first: power on, pick Build, Play, or Store.
- **Engine preinstalled.** Pinned Polyglot Procedural release, Genre Blocks
  editor with runtime execution, integrated world demo, sensor and biosignal
  demos, and Gambit Vanguard as the reference game, playable and openable as
  a Genre Blocks graph so a new developer sees a complete shipped game built
  from the same blocks they have.
- **Build tools on device.** Node and TypeScript toolchain, the engine test
  suite, package builder, signing tool, and store upload client. A game can
  go from first block to submitted package without leaving the kit.
- **Offline-first.** Zero asset dependence means the engine, the editor, the
  reference game, and a developer's own projects all run with no network.
  Network is needed only for store submission, updates, and royalty account
  sync. Projects are local files the developer owns and can copy off the kit
  at any time. No lock-in of source material.
- **Deterministic image.** Image built from a scripted recipe in the repo,
  checksummed, recovery card restores factory state. Updates are signed
  image deltas with rollback to the previous slot.
- **Developer identity.** First boot generates the developer signing keypair
  on device (Ed25519; the engine already ships a tested pure-TypeScript
  Ed25519 implementation in src/own). Private key never leaves the kit unless
  the developer exports it deliberately. Public key registers to the
  SunSiteVR developer account at first store sign-in.

## Build-to-ship pipeline, kit to SunSiteVR.com

1. **Build.** Developer builds in Genre Blocks, in code, or both. Play runs
   the graph at runtime on the kit. The engine test harness runs the game's
   own tests on device.
2. **Package.** One command produces a .ppgame package: deterministic bundle
   of game code and graph, manifest (title, version, bundle id, engine
   version, content rating self-declaration, price), and a SHA-256 hash
   manifest. Zero asset dependence keeps packages small enough for slow
   connections; a Gambit Vanguard-class game is code, not gigabytes.
   The engine already has deterministic store manifests and readiness checks
   in src/publish; the .ppgame format extends that module.
3. **Sign.** Package signed with the developer Ed25519 key on the kit. Store
   verifies signature against the registered public key. Unsigned or
   mismatched packages are rejected automatically.
4. **Submit.** Upload from the kit or any browser to the SunSiteVR developer
   portal. Automated checks run first: signature, manifest validity, engine
   version compatibility, package size, malware scan of bundled code,
   headless boot test of the game in the engine runtime.
5. **Review and approval gate.** The kit is sold openly with no concept
   approval, and developers are not locked into building only for this
   store: they may sell through any channel under the EULA royalty terms.
   Because there is no exclusivity lock-in, SunSiteVR keeps a full approval
   gate on its own store, the same position Xbox and Sony hold on theirs.
   Human review against published store rules: it runs, it is what the
   listing says, rating declaration is honest, no stolen content, no
   undisclosed data collection. Target turnaround stated in the developer
   agreement. Rejection gives written reasons and a resubmission path, and
   a rejected or unsubmitted game may still ship through other channels
   under the EULA; the gate controls the SunSiteVR.com listing and
   certification mark, not the developer's right to sell elsewhere.
   Rejection from the store, for any reason, does not waive, reduce, or
   extinguish the engine royalty: if the developer sells the game elsewhere,
   including because SunSiteVR rejected it, SunSiteVR reserves the right to
   collect the full EULA royalty on those sales, with the same quarterly
   reporting and audit rights. Store approval and royalty obligation are
   independent terms of the EULA.
6. **List and sell.** Approved game lists on SunSiteVR.com with price set by
   the developer. Checkout through the existing store. Buyer receives the
   signed package and a license key; kit and browser both verify and run it.
7. **Royalty split at checkout.** The store split is taken at the moment of
   sale by the payment flow, not invoiced later. Developer share accrues to
   the developer balance and pays out on the schedule in the agreement, with
   a per-sale ledger the developer can audit.
8. **Other channels.** The same signed package can be sold through other
   distribution channels under the developer license. Engine royalty on those
   sales is reported quarterly by the developer with the same ledger format,
   modeled on the Unreal reporting pattern below.

## Licensing and royalty model

### How the comparables structure it

**Unreal Engine (Epic).** Free to use; game developers pay a 5% royalty on
lifetime gross product revenue above the first $1 million per product,
regardless of who collects the revenue. Sales through the Epic Games Store
are royalty-free because the store split applies instead. The rate drops to
3.5% under the Launch Everywhere with Epic program for qualifying launches.
Non-game commercial users above the revenue threshold pay seat licenses
instead, $1,850 per seat per year. Release notification before shipping,
royalty reports quarterly, payment 45 days after quarter close.
Source: https://www.unrealengine.com:443/license-5.8

**Unity.** No royalty. Seat subscription gated by revenue: Personal free
under $200K annual revenue or funding, Pro required above $200K at $210 per
month per seat, Enterprise required above $25M at custom pricing. Unity
announced a per-install runtime fee in 2023 and canceled it in September
2024, returning to the seat model.
Sources: https://unity.com/products and
https://unity.com/blog/unity-is-canceling-the-runtime-fee?_rsc=yPSSfn3GnU87bGsJ

**Store splits.** Steam keeps 30% up to $10M per game, 25% to $50M, 20%
above. Epic Games Store keeps 12%, and 0% of the first $1M net revenue per
product per year. itch.io lets the developer choose the share, 10% by
default, plus payment processing fees. Summarized from store terms at
https://manalens.dev/blog/how-much-does-steam-take

### Three editions, three licenses

Polyglot Procedural ships in three editions under three licenses, by
design, separated by age and purpose:

| Edition | Who | License | Commercial use |
|---|---|---|---|
| Apache edition | Anyone | Apache License 2.0, public repo | Positioned for non-commercial and research use; Apache itself permits commercial use royalty free, with no kit, store, certification, or support |
| Dev kit edition | Adults 18 and older | Separate EULA with the kit hardware | Commercial by design: royalty, audit, certification, store distribution, support |
| Ed Tech edition | Under 18, elementary through high school | Education license and data privacy agreement | No commercial publishing; student IP owned by the student |

- **Apache edition.** The public engine, published under Apache License
  2.0 and positioned for non-commercial and research usage. Apache as a
  license permits commercial use and grants already made under it are
  irrevocable, and the program does not claim otherwise. What Apache use
  does not include is the commercial instrument: no dev kit hardware or OS
  image, no SunSiteVR.com store distribution, no certification mark, no
  signing registry, no support or updates channel, no trademark rights.
- **Dev kit edition.** The edition bundled inside the SunSiteVR dev kit,
  governed by a separate EULA, not Apache. The EULA is the commercial
  instrument: kit OS image, console certification, SunSiteVR and Polyglot
  trademarks, support and updates, royalty terms, and distribution through
  SunSiteVR.com under the store agreement.
- **Ed Tech edition.** The education version under its own education
  license and data privacy agreement, built for district and department
  sign-off under FERPA, COPPA, PPRA, Section 508, and state student
  privacy law, with no royalty machinery and student IP owned by the
  student.

So yes: a developer who wants to go commercial through SunSiteVR switches
to the dev kit edition and accepts its EULA, and royalty attaches to
products built under that edition. A product genuinely built independently
under Apache alone owes no royalty. That honest boundary is what keeps the
EULA a chosen commercial agreement instead of a claim on the open source,
and it is stated plainly so no developer is surprised about which license
governs which edition. Future versions are placed under their proper licensing from release:
dev kit edition builds ship under the EULA, Ed Tech edition builds ship
under the education license, and Apache edition releases ship under Apache
2.0, each release tagged with its license in the repository, the package
manifest, and the download page so the governing terms are never ambiguous.
Code already released under Apache stays Apache; new kit-only and
education-only components, templates, tools, and content are licensed only
under their edition terms and are not contributed to the Apache edition
unless the Inventor directs it. The EULA and the education license need
legal review before first sale. Nothing in this document is legal advice.

### Dev kit EULA outline

The EULA, drafted for legal review, covers at minimum:

- license grant for the dev kit edition software on the kit hardware,
- royalty terms: store split on SunSiteVR.com sales with engine royalty
  included, engine royalty rate and threshold on other channels, applied
  to all product revenue as comprehensively defined in this document,
  including downloadable content, season and battle passes, in-game
  purchases, virtual currency, subscriptions, advertising, crowdfunding,
  bundles, and licensing revenue,
- reporting and audit: quarterly statements for other-channel sales,
  per-sale ledger for store sales,
- certification and trademark use: console certification mark, listing
  requirements, no implied endorsement beyond certification,
- developer ownership of their game, tools, and content; SunSiteVR claims
  no ownership of developer work,
- distribution rights: non-exclusive license to distribute listed products
  through SunSiteVR.com,
- updates, support scope, and end of support for a kit generation,
- termination: effect on listed products, accrued royalties, and sell-off
  period,
- warranty disclaimer, liability limits, governing law, and dispute route,
- no reverse engineering of the dev kit edition: no decompiling,
  disassembling, or circumventing the kit software, signing, certification,
  or royalty accounting mechanisms, except where applicable law expressly
  permits it despite a contractual restriction,
- anti-circumvention of royalty: the royalty obligation attaches to the
  product developed under the EULA, not to the channel it is sold through.
  Porting, exporting, rebuilding, or re-releasing a kit-developed product
  on another store or platform, including Steam or any other distribution
  channel, does not extinguish the obligation. "Other channels" means every
  third-party store and platform and every other route to revenue, without
  limitation: Steam, Epic Games Store, itch.io, GOG, console stores,
  mobile app stores, VR stores, direct sales from the developer's own site,
  subscriptions, bundles, crowdfunding rewards, and licensing the product
  to a publisher or another party. Steam is named in user-facing copy as
  the example developers recognize; the obligation is not limited to it. Other-channel sales are
  royalty-bearing at the EULA rate above the threshold, reported quarterly,
  whether or not the product is also listed on SunSiteVR.com. Using the
  Apache normal edition to re-create a kit-developed product for the purpose
  of avoiding the EULA royalty is a breach of the EULA; genuinely
  independent development outside the kit program, with no use of the dev
  kit edition, certification, or store, remains under Apache terms alone.
  Remedies include audit rights, back royalties with interest, and
  termination of certification and store listing for material breach.

### Royalty enforcement on other channels

Yes: posting to other stores under the EULA is consent to audit. The
developer accepts the reporting and audit terms at checkout, first boot,
and store submission, before any sale exists. Enforcement is layered, the
same structure Unreal uses, plus technical evidence the kit itself creates:

1. **Contractual consent.** The EULA grants SunSiteVR audit rights over
   sales records for every EULA product on every channel: quarterly
   statements in the store ledger format, records retained four years,
   audit by SunSiteVR or its accountant on notice, underpayment above 5%
   shifts audit cost to the developer with interest on back royalties.
   Refusing an audit is material breach.
2. **Product registry.** Every packaged game is signed on the kit with the
   developer Ed25519 key and registered with its bundle id, title, and
   SHA-256 hash manifest. SunSiteVR therefore holds a dated record of what
   was built under the EULA before it appears anywhere. A product matching
   a registered bundle on another store is identifiable as EULA product,
   not independent Apache work.
3. **Reporting portal.** Quarterly other-channel statements filed through
   the developer portal, per product, per channel, gross receipts and
   refunds, in the same ledger format as store sales. Filing is a condition
   of continued certification and store listing.
4. **Market monitoring.** Periodic checks of major storefronts against the
   product registry: title, bundle id where exposed, developer identity,
   certification mark use. Unreported listings trigger a reporting demand,
   not an accusation.
5. **Certification leverage.** Non-payment or non-reporting suspends the
   certification mark, store listing, kit support, and updates. Copies
   already sold are never taken down; the developer's own work is never
   seized. The leverage is the program, not the product.
6. **Remedies.** Back royalties with interest, audit cost shift above the
   5% threshold, termination of certification and store agreement for
   material breach, and ordinary contract enforcement in New Mexico courts
   under the EULA governing law. Small balances are collected by offset
   against store payouts where the developer also sells on SunSiteVR.com,
   as the store agreement states.

The honest limit, stated plainly: no system catches a developer determined
to hide small sales on an obscure channel. The structure makes honesty the
cheap path (5% only above $100,000, ledger tooling provided, store split
already includes royalty) and dishonesty expensive when found (interest,
audit costs, loss of certification and store). That is the same equilibrium
Unreal's royalty runs on.

### Options

**Option A, Unreal-style royalty only.** 5% of lifetime gross revenue per
product above a threshold, store sales royalty-free, store split separate.
Proven structure, simple to explain. Weakness at our scale: with a $1M
threshold, royalty income is zero until a breakout hit, and the store split
does all the work.

**Option B, Unity-style seats only.** Free under a revenue ceiling, paid
seats above it, no royalty. Predictable, but it taxes the developer before
success, needs seat enforcement on a console, and gives SunSiteVR no share of
a hit game built on the kit. Rejected as the primary model.

**Option C, hybrid, recommended.** Three legs, each doing one job:

1. **Kit sale.** Hardware margin funds the program before any game sells.
2. **Store split on SunSiteVR.com: developer 85%, SunSiteVR 15%.** Between
   Epic at 88/12 and itch.io default 90/10, far under Steam 70/30. The split
   includes the engine royalty for store sales; no double charge, following
   the Epic pattern.
3. **Engine royalty on other channels: 5% of lifetime gross revenue per
   product above $100,000.** Same rate as Unreal, lower threshold because
   the kit ecosystem starts smaller and the kit purchase already bought the
   developer into the partnership. Quarterly self-reporting with audit right,
   payment 45 days after quarter close, mirroring the Unreal cadence.
4. **Non-game commercial seat.** Tools and apps built with the engine for
   non-game commercial use above $200K annual revenue: seat license, price
   to be set under the Unity and Unreal seat references ($210 per month and
   $1,850 per year respectively). Games never pay seats.

### Royalty base: all product revenue, comprehensively defined

Following Xbox and Sony practice, the store split and the engine royalty
apply to all revenue a product generates, not only the base game sale.
"Product revenue" in the EULA means every amount received or receivable in
connection with an EULA product, on every channel, without limitation:

- base game, tool, or app sales, at any price point, including early
  access, founder editions, deluxe and ultimate editions, and re-releases,
- downloadable content of every kind: expansions, story and map packs,
  character, vehicle, weapon, and level packs, season passes, battle
  passes, and any paid update or add-on,
- in-game and in-app purchases of every kind: cosmetics, skins, emotes,
  characters, items, consumables, boosts, unlocks, loot boxes and other
  randomized purchases where lawful, and virtual currency in every form,
  including currency bought with real money and later spent in game,
  counted at purchase,
- subscriptions and memberships tied to the product, including premium
  tiers, VIP programs, and recurring content subscriptions,
- advertising revenue generated in or by the product, including rewarded
  ads and sponsorship placements inside the product,
- crowdfunding and preorder revenue for the product, including backer
  tiers, stretch-goal content, and founder packs,
- bundles and compilation sales, allocated to the product by its share of
  bundle value,
- licensing revenue: publisher advances and royalties, platform exclusivity
  payments, subscription-service inclusion fees (catalog and game-pass
  style deals), and porting or distribution deals for the product,
- merchandise and media revenue directly exploiting the product where sold
  through or bundled with the product or the store, as the EULA schedules,
- tips, donations, and pay-what-you-want amounts received through the
  product or its store listing,
- any successor monetization model, in whatever form, that generates
  revenue from the product, its content, or its player base.

The only exclusions are sales tax and value-added tax collected for
remittance, and amounts actually refunded or charged back. Neither
exclusion is self-certified. A refund, chargeback, or tax amount reduces
product revenue only when documented, and SunSiteVR may review the
documentation for fraud:

- **Refunds and chargebacks** are deductible only with the payment
  processor or store record showing the original transaction, the refund
  or chargeback, the amount, and that the money actually left the
  developer. Developer-issued credit, replacement keys, goodwill gestures,
  and unclaimed amounts are not refunds. Refunds to related parties,
  circular purchases, and refund-and-repurchase patterns are reviewable
  and disallowable.
- **Tax collected for remittance** is deductible only in the amount shown
  as tax on the transaction record and actually remitted, evidenced by
  store or processor tax reports or the developer's tax filings for the
  period. Tax the developer was not required to collect, tax included in
  a tax-inclusive price beyond the documented rate, and amounts retained
  rather than remitted are product revenue.
- **Access for review.** Under the EULA audit right, the developer grants
  SunSiteVR read-only access, or complete exports, of the records that
  prove revenue and deductions: store dashboards and settlement reports
  for every channel, payment processor reports, bank deposit records for
  product revenue accounts, and tax filings covering the product. Access
  is for royalty verification only, held confidential, and exercised by
  SunSiteVR or its accountant on notice.
- **Fraud consequences.** Fabricated refunds, inflated tax deductions,
  hidden channels, or falsified statements are material breach: back
  royalties with interest, audit cost shift, termination of certification
  and store listing, and referral where the conduct is unlawful. Honest
  errors corrected on discovery are settled by adjustment, not treated as
  fraud. The
$100,000 other-channel threshold is measured on total product revenue as
defined here, across all channels and all revenue types combined, so a
free base game monetized through battle passes and in-game purchases
crosses the threshold on that revenue exactly as a paid game does. Store
sales of downloadable content, passes, currency, and subscriptions through
SunSiteVR.com carry the same 85/15 split as the base game. Quarterly
reporting breaks revenue out by type and channel in the ledger format.

Developer keeps ownership of their game, code, and content in all options.
The license is a distribution and royalty agreement, not an assignment.
Non-payment consequence is loss of store listing and certification, not loss
of the developer's own work, and never a takedown of copies already sold.

### Worked math, Option C

Store sale, $19.99 game on SunSiteVR.com:

| Line | Amount |
| --- | ---: |
| Buyer pays | $19.99 |
| SunSiteVR store share, 15% | $3.00 |
| Developer share, 85%, before payment processing and tax | $16.99 |

Lifetime gross revenue per product, mixed channels. Store column assumes all
sales through SunSiteVR.com at the 15% split. Other-channel column assumes
all sales elsewhere at 5% above the $100,000 threshold, before that channel's
own store cut, which the developer also pays there.

| Lifetime gross | SunSiteVR store share (15%) | Engine royalty, other channels (5% over $100K) | Unreal comparison (5% over $1M) |
| ---: | ---: | ---: | ---: |
| $10,000 | $1,500 | $0 | $0 |
| $100,000 | $15,000 | $0 | $0 |
| $250,000 | $37,500 | $7,500 | $0 |
| $1,000,000 | $150,000 | $45,000 | $0 |
| $2,000,000 | $300,000 | $95,000 | $50,000 |

Arithmetic: other-channel royalty is 0.05 x max(0, gross - 100,000). At
$250,000 that is 0.05 x 150,000 = $7,500. At $1,000,000 it is 0.05 x 900,000
= $45,000. At $2,000,000 it is 0.05 x 1,900,000 = $95,000. Unreal at
$2,000,000 is 0.05 x 1,000,000 = $50,000. The lower threshold is worth
$45,000 more than the Unreal structure on a $2M product, and the developer
still keeps 95% of gross above the threshold before channel cuts.

Kit economics at indicative targets, before shipping, tax, and support cost:

| Tier | BOM | Retail target (est.) | Gross over BOM |
| --- | ---: | ---: | ---: |
| Dev Kit | $344 | $449 | $105 |
| Dev Kit Pro | $596 | $749 | $153 |

One hundred entry kits at target is $10,500 gross over BOM. The kit leg funds
operations; the store and royalty legs are where a hit game pays.

## Store disclaimer and intent copy for SunSiteVR.com

Prepared for approval. Not posted. Short form for the store footer or a
developer page banner:

> SunSiteVR is building a developer program around the Polyglot Procedural
> Engine. Our intent: developers build games, tools, and apps with Polyglot
> Procedural, including on the SunSiteVR Polyglot Dev Kit, and distribute
> them for sale through this store under a written developer license.
> SunSiteVR earns a royalty share on each sale through this store and an
> engine royalty on sales through other channels, as set out in that license.
> The royalty follows the product: selling a dev-kit-developed game on Steam
> or any other store instead of here does not remove the obligation to pay
> the engine royalty to SunSiteVR.
> Developers keep ownership of their work. Program details, pricing, and
> license terms will be published here before developer sales begin. Nothing
> on this page is an offer to sell a dev kit or a license until those terms
> are posted.

Long form for a developer program page:

> **Build on Polyglot. Ship through SunSiteVR.**
>
> Polyglot Procedural Engine generates every visual and sound in code at
> runtime. Zero asset files. The SunSiteVR Polyglot Dev Kit puts that engine
> inside a game console you develop on: build with drag-and-drop Genre
> Blocks or in code, play on the kit, package and sign on the kit, and
> submit to this store without a separate PC.
>
> When the program opens, licensed developers will distribute their finished
> games, tools, and apps for sale on SunSiteVR.com. SunSiteVR takes a royalty
> share of each sale through this store, and an engine royalty on sales of
> Polyglot-built products through other distribution channels, under the
> Polyglot Developer License. The dev kit edition is licensed under that
> EULA, not the Apache license that covers the normal edition. The royalty
> obligation follows the product, not the store: porting or selling a
> dev-kit-developed game on Steam or any other channel does not remove the
> obligation to report those sales and pay the engine royalty to SunSiteVR.
> Reverse engineering the dev kit edition to avoid certification or royalty
> accounting is prohibited by the EULA. Developers retain ownership of their games and
> content. The license, store rules, royalty rates, and payout schedule will
> be published in full before the first developer sale.
>
> Until those terms are posted, this page states intent only. It is not a
> license offer, not a pre-order, and not a guarantee of program launch
> date, kit price, or store acceptance of any product.

### Where the user sees and accepts it

Clarity is a design requirement, not fine print. The royalty and
no-reverse-engineering terms are stated to the developer at every step,
before money changes hands:

1. **Store page, before purchase.** The short-form disclaimer above sits on
   the dev kit product page and the developer program page, stating the
   royalty follows the product across channels.
2. **Checkout.** Buying the kit requires explicit acceptance of the dev kit
   EULA, with the royalty rate, threshold, other-channel obligation, and
   no-reverse-engineering clause summarized above the accept control and
   the full EULA linked. No pre-checked box.
3. **Kit first boot.** The kit presents the EULA and the plain-language
   summary before the launcher opens. Declining leaves the kit unactivated
   and returnable.
4. **Store submission.** Listing a product requires re-acceptance of the
   store agreement, including quarterly other-channel reporting.
5. **Packaging tool.** The sign-and-package step displays the royalty terms
   that attach to the product being signed.

The plain-language summary shown at each step:

> The normal Polyglot Procedural Engine is Apache licensed. The dev kit
> edition is not. It is licensed under the SunSiteVR dev kit EULA. Games
> you develop under that EULA owe SunSiteVR a royalty share on sales
> through SunSiteVR.com and an engine royalty on sales through any other
> channel, including Steam, above the threshold in the EULA. That covers
> all product revenue: the game, downloadable content, season and battle
> passes, in-game purchases, virtual currency, subscriptions, and every
> other way the product earns money. Moving your
> game to another store does not remove that obligation. Reverse
> engineering the dev kit edition is prohibited. You keep ownership of
> your game.

### Age requirement: dev kit is 18 and older

The dev kit is made for adults. Developer accounts, kit purchase,
activation, EULA acceptance, store submission, and payouts are 18 or older
only. There is no minor tier, no guardian co-acceptance, and no supervised
sub-profile in this program, by design and for the minor's own protection:
a child who builds a game at 13 under an adult's account watches that adult
hold the account, the registry entry, the payout identity, and the paper
trail, and spends the years until 18 unable to legitimately register and
defend their own IP in their own name while another human sits on the
record. SunSiteVR will not build that trap. A developer's first product
registers in their own name, under their own EULA acceptance, from day one.

**SunSiteVR.com account required to purchase the dev kit, age screening
tied to the account.** The dev kit is a developer product sold under a
license, not ordinary merchandise, so checkout for the kit requires a
SunSiteVR.com account verified 18 or older; the rest of the store may keep
guest checkout. The account requirement, the 18-or-older requirement, and
the reason are stated on the product page before the buy button, so it
reads as developer onboarding, the Xbox and Sony pattern, not as a surprise
wall. The EULA acceptance, age verification, kit serial number, signing
key registry, royalty ledger, and payout identity all bind to one adult
account of record from the first transaction. Gift purchase is supported
for an adult recipient: the buyer account purchases, the recipient adult
account activates, and the kit serial transfers to the activating account
at first boot with the EULA accepted there. Resale or transfer re-registers
the serial to the new adult account with fresh EULA acceptance; the prior
account's products and royalty obligations remain with the prior account.
A kit that cannot be activated because the holder is under 18 or declines
the EULA is returnable unactivated for a refund, stated at checkout and
first boot. Declining never bricks hardware beyond the unactivated state.

**Neutral age screen at account creation and activation, before EULA
acceptance.** Developer account creation and kit first boot begin with a
neutral age screen: date of birth entry with no default, no pre-filled
adult date, no encouragement to misstate age. Under-18 responses end the
flow with a plain statement of the 18-or-older requirement and information
about the future Ed Tech version. The screen runs before personal
information is collected beyond what age determination itself requires.
Age verification data is used only to determine age, retained no longer
than necessary, deleted promptly after, disclosed only to verification
providers bound in writing to confidentiality and security, with clear
notice and reasonable safeguards, following the FTC COPPA age-verification
policy conditions. The account stores the verification result and date,
not retained identity documents. Verification is proportionate:
attestation plus payment instrument and account records at purchase, with
government ID requested only when payout, tax, dispute, or fraud review
requires it, deleted after verification where law permits. Age is
rechecked at activation, first store submission, and first payout, so a
misstated age surfaces at payout tax identity matching before money moves.
An account found to belong to a minor is suspended from publishing and
payouts, products are held unlisted, and the kit is returnable; no royalty
obligation is enforced against a minor.

**Separate Ed Tech version for all ages, later, rebuilt per school phase.**
A distinct education technology version will be launched separately,
designed for learning from the start and rebuilt to match each group:
elementary, middle school, and high school, each phase with its own
interface, reading level, block vocabulary, project templates, and safety
structure, scaling with the student from phase to phase so skills compound
instead of restarting. It is MIT inspired in the Scratch and App Inventor
lineage: visual blocks first, immediate visible results, remixing as a
learning act, classrooms and clubs as the unit of adoption, and a path
from blocks to real code that the student can see and take. It carries
more controlled templates for the drag-and-drop system than the dev kit,
curated project starters with guardrails on scope, assets, and sharing,
plus education tools the dev kit does not need: lesson plans mapped to
standards, teacher dashboards, classroom rosters, assignment and rubric
tools, progress tracking, moderated galleries, school and guardian
structures, COPPA and state children's privacy compliance, no commercial
royalty publishing in a child's name, and IP protection that keeps a young
creator's work theirs until they can register it themselves at 18. The Ed
Tech version will carry games built from the dev kits, so adult developers
build the catalog and students learn and play inside a version made for
them. It is a separate product with separate terms, not a tier of this
program, and nothing in this document markets the dev kit to minors.

**The dev kit version is the opposite pole, on purpose.** It is for adults
and it is not made to be a toy. It is made to build tools and games that
generate actual revenue and launch to the world: government contracting,
enterprise, and small and indie business development. Its drag-and-drop
templates are production templates, genre systems wired to real engine
runtime, signing, certification, store submission, and royalty reporting,
with full code access underneath and no educational guardrails. Where Ed
Tech controls scope to teach, the dev kit removes ceilings to ship. The two
versions share the Polyglot Procedural engine core and the Genre Blocks
graph format, so a student who grows up in Ed Tech arrives at the dev kit
at 18 already fluent, and a dev kit game can be packaged into Ed Tech
without a rewrite. Shared core, separate products, separate terms.

**Ed Tech licensing: its own instrument, built for education sign-off.**
The Ed Tech version carries a separate education license and data privacy
agreement, not the dev kit EULA with the royalty clauses removed. There is
no Department of Education product certification to apply for; federal
sign-off in practice means the license satisfies the laws the Department
and the FTC enforce, so that a district, state agency, or federal program
office can sign it without rewriting it. The instrument is structured for
that signature:

- **FERPA school official terms.** SunSiteVR acts as a school official
  performing an institutional service the school would otherwise use
  employees for, under the school's direct control over education records,
  using personally identifiable information only for the authorized
  educational purpose, with no redisclosure except as FERPA permits.
  Student data remains the school's and student's; the license grants
  SunSiteVR no ownership and no use beyond delivering the service.
- **COPPA school consent terms.** For under-13 students, collection runs
  on school authorization for a school-authorized educational purpose and
  no other commercial purpose, with the COPPA notice provided to the
  school and available to parents, parental review and deletion honored,
  and separate consent before any third-party disclosure not integral to
  the service.
- **No commercial exploitation of student data.** No advertising, no sale,
  no behavioral profiling, no marketing to students, no training of
  commercial models on student work or data, no retention beyond the
  educational purpose. Student creations belong to the student; the
  license takes only the rights needed to display work inside the
  classroom and moderated gallery the school enables.
- **PPRA, state student privacy, and procurement.** Protection of Pupil
  Rights Amendment limits on surveys and marketing, state student-privacy
  statutes where the school sits, and a data privacy agreement aligned to
  the SDPC national template districts already sign: purpose limits,
  subprocessor list, security program, breach notification, data return
  and certified deletion at exit, audit rights for the school.
- **Accessibility as a license term.** Section 508 and WCAG conformance,
  screen-reader and keyboard operation, captions, plain-language and
  translated family notices, and email-only communication, warranted in
  the agreement rather than promised in marketing, because districts must
  answer for accessibility to their own students.
- **Pricing and term fit for public money.** Per-student or site licensing
  with published pricing, multi-year and grant-funded terms, no automatic
  renewal traps, no clickwrap binding the district, signature by an
  authorized official, and termination with data export in open formats so
  a school can leave without losing student work.

Built that way, the Ed Tech license is the kind a department of education,
district, or federal program can sign off on: student data protected by
contract, student IP owned by the student, and no commercial royalty
machinery anywhere near a child.

**Civil rights and accessibility.** The program does not discriminate on
the basis of race, color, religion, sex, national origin, disability, or
any other protected characteristic, in kit sales to adults, developer
accounts, store review, certification, or royalty terms. The 18-or-older
requirement is a legal-capacity requirement applied uniformly to every
account, the same basis on which Sony requires a legal entity and Xbox
requires an adult partner; it is not a proxy for any protected
characteristic, and age data is never used for advertising, profiling, or
sale. Store review criteria are published, content and conduct based, and
applied uniformly, with written rejection reasons and a resubmission and
appeal path. The store, portal, kit launcher, and EULA are provided in
accessible formats: screen-reader compatible text, plain-language summary,
large-print and high-contrast options, keyboard and controller navigation,
captions for video, and email-only communication as a disability
accommodation with no telephone requirement. State age-verification and
children's privacy laws vary and change; the flow is reviewed against
current federal and state requirements by counsel before launch and at
each material change. Nothing here is legal advice.

## Roadmap with proof gates

Each phase ends at a gate that must pass on evidence, not on schedule.

**Phase 0, bench prototype.** One entry board and one mini PC on the bench.
OS image recipe builds reproducibly; kit boots to the Polyglot launcher;
Genre Blocks editor and Gambit Vanguard run on the board at playable frame
rate; a game packages, signs, and verifies on device.
Gate: video of the full loop on real hardware, boot to build to package,
plus image checksum and frame-rate measurements recorded.

**Phase 1, pipeline prototype.** .ppgame format implemented in src/publish,
developer key registration, upload endpoint, automated checks, review queue,
store listing in a staging storefront, royalty split computed in a test
checkout with a full per-sale ledger.
Gate: an end-to-end test sale of Gambit Vanguard through staging, split
arithmetic verified against the worked math in this document.

**Phase 2, pilot kits.** Small batch, ten units class, enclosure and
packaging at pilot quality, developer agreement legally reviewed, disclaimer
posted on SunSiteVR.com, pilot developers under signed license.
Gate: pilot developers ship at least one game each through the real store;
support load and hardware failure rate measured.

**Phase 3, public kit sales.** Store listing for the kit, warranty and
returns process, volume component pricing, Pro tier if Phase 2 demand shows
it.
Gate: unit economics verified at volume quotes, not estimates; every BOM
estimate in this document replaced by a supplier quote before pricing is
announced.

**Phase 4, other-channel royalty.** Quarterly reporting portal, audit
process, certification mark program for games shipped elsewhere.
Gate: first quarterly report cycle completed with a real developer.

## Inventor agreement: Master Service Agreement term sheet

The program runs under a Master Service Agreement between Aries Drake
Hilton as Inventor and SunSiteVR LLC as seller of record. Term sheet:
MSA-TERM-SHEET.md in this repository, drafted December 19, 2026 for legal
review. Nothing is signed yet.

Core terms: the Inventor retains ownership of Polyglot Procedural Engine
and licenses commercialization of the dev kit program to the Company. The
Inventor receives at least 20% of program Profit, a floor not a ceiling,
across every revenue line: kit hardware, the Company store royalty share,
other-channel engine royalty, non-game seats and services, and government
contracts using the engine, kit, or derivatives, regular users and
government alike. Profit is defined precisely in the term sheet as gross
receipts minus an exhaustive list of direct costs, with no undefined
overhead loading. Quarterly statements, payment 45 days after quarter
close, Inventor audit rights, a royalty tail on products and contracts
created during the term, no assignment or change of control without
consent and written assumption, email-only communication, New Mexico governing
law. Worked examples for a kit sale, a store sale, an other-channel
royalty, and a hypothetical government contract are in the term sheet.

## Open decisions for Aries

1. Working names: SunSiteVR Polyglot Dev Kit and Dev Kit Pro, or another
   name. Trademark search before printing enclosures.
2. Royalty option: hybrid Option C as recommended, or pure Unreal-style
   Option A. Threshold $100,000 as modeled, or another figure.
3. Store split 85/15 as modeled, or match Epic 88/12 for headline parity.
4. Entry board: Pi 5 8GB at $175 list, or hold for memory prices to fall
   and prototype on the mini PC first.
5. Disclaimer copy approval for SunSiteVR.com, short form, long form, or
   both, and where it posts.

## Credit

Program direction: Aries Drake Hilton, co-owner and CTO of SunSiteVR LLC,
inventor of the SSVR Aqua Drone, developer of Polyglot Procedural Engine and
Gambit Vanguard. Research and drafting prepared December 19, 2026.

## Website changes to prepare launch

Audited December 19, 2026: sunsitevr.com presents XR services by industry
with NAICS codes and a booking flow; store.sunsitevr.com is a live app
catalog with publisher, price, and age labels including 18+ and 21+ items
and a kids wing, but no visible terms, privacy, developer, account, or
checkout surface in the catalog text. The catalog is the asset; the launch
adds the commercial and legal layer around it without rebuilding it.

**sunsitevr.com (company site)**
- Add a Dev Kit section: what the kit is, who it is for (adults 18 and
  older, indie, enterprise, government), the three editions and their
  licenses in plain language, and a link to the store product page.
- Add an Ed Tech section, marked coming later: elementary, middle, and
  high school phases, education license summary, district contact route.
- Add a Developers page: EULA summary, royalty terms, approval gate,
  audit and reporting, certification, support, email-only contact.
- Publish legal pages: Terms of Service, Privacy Policy, Dev Kit EULA,
  Store Distribution Agreement, Ed Tech Education License and Data Privacy
  Agreement, Accessibility Statement, Refund and Return Policy, each
  versioned and dated.
- Keep government contracting presentation consistent: NAICS, capabilities
  statement link, email-only accommodation stated.

**store.sunsitevr.com (store)**
- Developer account system: registration with neutral age screen tied to
  the account, 18-or-older verification for dev kit purchase and
  publishing, account dashboard, kit serial registration, signing key
  registry, product registry.
- Dev kit product page and checkout: account required, EULA summary and
  explicit acceptance before payment, plain-language royalty disclosure,
  price, shipping, tax, return path for unactivated kits, gift purchase.
- Paid checkout generally: payment processing, tax collection, receipts,
  refunds and chargebacks documented for royalty accounting, per-sale
  ledger splitting developer and SunSiteVR shares.
- Developer submission portal: upload signed bundles, automated checks,
  human review queue with published criteria, written rejection and
  resubmission, listing management, DLC and in-game purchase catalog.
- Royalty reporting portal: quarterly statements, other-channel reporting,
  audit document upload, payout identity and tax forms, payout history.
- Age and content ratings on every listing, enforced at account level:
  18+ and 21+ items gated, kids wing separated, Ed Tech catalog separated
  when it launches. Current 18+ and 21+ labels become enforced gates, not
  labels.
- Publisher pages with verified identity, support contact, and product
  history; ratings and reviews with moderation.
- Trust surfaces: terms, privacy, accessibility, security, and status
  links in the footer of every page; the current footer carries company
  name, email, phone, and main site only.
- Accessibility pass: screen reader, keyboard, contrast, captions,
  plain-language summaries, email-only support route with no phone
  requirement.

**Sequencing.** Legal pages and the Developers page first, since they cost
nothing and make every later claim checkable. Account system and age
screen second, because checkout, submission, and royalty all bind to it.
Checkout and ledger third. Submission and reporting portals fourth, before
the first third-party developer is invited. Ed Tech surfaces last, with
that launch.

## Everything required to ship kits to buyers

A kit is shippable when a stranger can pay, receive a box, activate it,
build, submit, sell, and get paid, with every legal and operational step
behind that chain already working. The full list, in dependency order:

**Jurisdiction.** SunSiteVR LLC is registered in New Mexico, so the
company's home-state authority is New Mexico: New Mexico governing law in
the EULA, store agreement, and master service agreement, New Mexico courts,
New Mexico attorney review, and the New Mexico Attorney General's consumer
protection division as the home-state regulator for the company's consumer
practices. Selling kits and games into other states still subjects those
sales to each buyer's state consumer protection and tax law, and federal
law applies throughout. Texas enters only through the Inventor's personal
residence and his personal complaints, not as the company's regulator.
Rollout follows that order: launch in New Mexico first, where the company
is based and its EULA, tax collection, and consumer terms are reviewed
against New Mexico law, then branch out state by state, checking each new
state's consumer protection, automatic renewal, privacy, age verification,
and tax requirements before selling there, with state-specific EULA
addenda where a state's law requires different terms. One national
standard built to satisfy the strictest state, plus addenda, instead of
fifty separate agreements. No attorney general approves or pre-clears a
EULA; attorneys general enforce their state consumer protection laws
against companies whose terms or conduct violate them, which is why the
terms are written to be enforceable and fair in every state entered.

**Decisions and legal, before money moves**
- Lock the open decisions: kit name, royalty option and threshold, store
  split, entry board, disclaimer approval.
- New Mexico attorney review of the EULA, store agreement, privacy policy,
  terms, refund policy, and the Inventor and SunSiteVR LLC master service
  agreement; related-party approval by the other member or members.
- Trademark filings for the kit name, Polyglot Procedural, and the
  certification mark; domain and store page secured.
- Business readiness: sales tax registration and collection where kits
  ship, payment processor account approved for hardware plus digital
  goods, payout rails for developers, bookkeeping separating kit, store,
  royalty, and government lines for the MSA profit calculation.
- Product liability and business insurance quoted for hardware sold to the
  public.

**Hardware**
- Final board selection with supply secured at volume pricing, not retail
  singles; second-source plan for the board, storage, controller, and
  power supply so one shortage cannot stop shipments.
- Enclosure design finalized: console form factor, cooling, ports,
  branding, serial number label, regulatory labels.
- Regulatory compliance: FCC Part 15 for the assembled device where
  applicable, using pre-certified radio modules to stay inside their
  grants; safety listing path for the power supply, using certified
  supplies; battery rules if any battery ships; Prop 65 and state labeling
  review; accessibility of hardware controls.
- Bill of materials locked with invoiced costs, assembly and test
  procedure written, burn-in and QA checklist per unit, failure and
  dead-on-arrival rate measured on the bench batch.
- Packaging: retail box, inserts with plain-language terms summary and
  activation instructions, recovery card, cables, controller, warranty
  card, return label process.

**Software on the kit**
- OS image that boots straight into Polyglot Procedural: Genre Blocks,
  code editor, Gambit Vanguard as the openable reference game, offline
  first, updates delivered through the account.
- Activation flow: account sign-in, neutral age screen result honored,
  EULA explicit acceptance, kit serial bound to account, Ed25519 signing
  key generated on device and registered.
- Signing and packaging toolchain proven end to end: build, sign .ppgame
  bundle, automated checks, submit, review, list, sell, split, report.
- Security: secure update signing, account recovery that does not depend
  on a phone number, vulnerability disclosure route, data deletion and
  factory reset that wipes keys and personal data for resale or return.
- Support tooling: diagnostics bundle the owner can send by email,
  remote log collection with consent, replacement and repair workflow.

**Store and money**
- Account system with age screening, dev kit checkout with EULA acceptance
  before payment, gift purchase, tax calculation, receipts.
- Per-sale ledger splitting developer and SunSiteVR shares, documented
  refunds and chargebacks, quarterly royalty reporting and audit portal,
  payout identity and tax forms, payout schedule.
- Review operation staffed: published criteria, turnaround target,
  rejection and appeal handling, content ratings enforcement.

**Fulfillment and operations**
- Inventory: initial batch sized to preorder demand, storage, pick and
  pack, shipping carrier accounts, tracking emails, international shipping
  decision with duties and export compliance, or US-only at launch stated
  plainly.
- Returns and warranty: unactivated return window, warranty term, repair
  or replace policy, spare parts and spare units, refund timing.
- Support: email-only support route with response target, help pages,
  activation troubleshooting, accessibility accommodation in support.
- Launch sequence: Phase 0 bench prototype proven on video, closed beta
  batch to friendly developers, fix cycle, preorder page with honest ship
  window, first production batch, then public sale. No preorder money
  taken before the bench prototype boots the real OS image.

**Proof gates before first sale**
- Bench prototype boots the OS image into Polyglot and Gambit, on video.
- One complete dry run with a test developer account: buy, activate,
  build, sign, submit, approve, list, buy the game, split the sale,
  generate the royalty statement, pay out.
- Legal review complete, insurance bound, tax collection tested,
  support and returns staffed.
