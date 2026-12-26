# The flavour wheels

**Library > Flavour Wheel** teaches somebody new to name a flavour, with a wheel
each for beer, cider, wine and whisky. The tastings of a batch and the
[Tasting Journal](tasting-journal.md) record the flavours that were found. This page is for
whoever changes the content, the drawing or the tastings.

## Where things are

| Part | Where |
|---|---|
| The beer wheel, with everything about its flavours | `services/nuxt3-shadcn/lib/flavours/data.ts` |
| The flavours that beer does not have | `lib/flavours/more.ts` |
| The wheels of cider, wine and whisky | `lib/flavours/wheels/` |
| The four drinks: name, icon, how to taste them | `lib/flavours/drinks.ts` |
| Its shape; a fault without causes and advice does not compile | `lib/flavours/types.ts` |
| Search and lookups | `lib/flavours/index.ts` |
| A flavour as it was tasted: key and strength | `lib/flavours/tasted.ts` |
| The questions of "I can't name it" | `lib/flavours/finder.ts` |
| Geometry and colours of the wheels | `lib/flavours/wheel.ts`, `lib/flavours/palette.ts` |
| The page and its components | `pages/library/flavours.vue`, `components/flavour/` |
| The keys the API accepts | `services/backend/Database/flavours.py` |

Nothing is fetched: the content is part of the app and works offline.

A batch and a recipe show the same wheel with the flavours to expect lit. Which
ones, and how strong, is in [expected flavours](expected-flavours.md).

## One flavour, four drinks

A flavour has one key, one name and one line about what it is like, in `data.ts`
or `more.ts`. What it *means* is different in every drink, so each wheel gives
it a place with a verdict and a note of its own: butter is a fault in beer,
depends on the amount in cider, and is welcome in wine. The card shows the drink
that is chosen, and under **The same flavour elsewhere** the others.

- The beer wheel is written in full: causes, safety, what to do now and next
  time. In the other wheels a place has a note, and a fault has `now` and `safe`.
- In **cider** a place without `now` uses the beer card's advice, and one without
  a note uses the flavour's `cider` text. HoppyBrew makes cider, so the advice is
  for the maker. In **wine** and **whisky** it is for somebody with a bought bottle.
- A place without `safe` uses the beer card's answer, with its warning.
- The order of the sources is the order round the circle. Neighbours must be
  easy to tell apart, also with red-green colour blindness; a test measures it.

A batch of cider shows its expected flavours on the cider wheel. One that the
wheel does not have is still in the list beside it.

## Adding a flavour

1. For beer, add it to `data.ts` with everything its type asks for. For another
   drink, add it to `more.ts` if it is new, and give it a place in that wheel. If
   its name does not fit its segment, give it a `short` name; a test says so.
2. Add its key to `FLAVOUR_KEYS` in `Database/flavours.py` and to
   `services/backend/tests/fixtures/flavour_keys_contract.json`. Tests on both
   sides fail until the three agree.

**A key is stored with tastings (`tastings.flavours`), so never rename or
remove one.** The name people see can change freely. A key the app does not know,
for example after going back to an older version, is still shown by its words,
and saving the tasting keeps it.

## The tastings of a batch

(What somebody drank elsewhere is in the same table, without a batch: see the
[Tasting Journal](tasting-journal.md).)

A batch has any number of dated tastings (the table `tastings`, since migration
0105): when, a rating from 1 to 100, notes, and flavours as
`[{"key": "soapy", "strength": 2}]`. The strength is 1 a hint, 2 clear, 3
strong, or null when it was not said.

| Part | Where |
|---|---|
| The only code that writes them | `services/backend/modules/tasting_service.py` |
| `GET`, `POST`, `PUT`, `DELETE /batches/{id}/tastings` | `api/endpoints/batch_tastings.py` |
| Reading them in a page: `useBatchTastings(() => batchId)` | `composables/useBatchTastings.ts` |
| The list and the sheet | `components/batch/BatchTastings.vue`, `BatchTasteSheet.vue` |

- **The latest** is the one with the latest date. One without a date counts as
  the oldest.
- **`batches.taste_notes`, `taste_rating` and `taste_flavours` are a copy of the
  latest tasting**, for older clients and for whatever reads only the batch. Do
  not write them yourself. A `PUT /batches/{id}` that sends them changes the
  latest tasting, or adds the first one.
- **A date can be unknown.** The tasting a batch had before migration 0105, and
  one imported from Brewfather, has no date, because none was stored. A day
  without a time is stored as midnight UTC.
- They are shared like the batch: everyone who may see the batch sees them.

## Writing the content

- Our own words, structure and drawing. Do not copy a published wheel, a fault
  list or a site's text.
- Short, plain English for somebody who has never brewed. A technical word is
  explained once, in `term`.
- Do not claim more than is known. Where the evidence is weak, the text says so.
- `safe` must be right before it is short. Cleaner in a drink, mould and bottles
  under too much pressure are warnings (`danger: true`).

## Sources of the advice

Facts were checked against these in December 2026.

| Subject | Source |
|---|---|
| Soap: fatty acids from old yeast and sludge | [BYO](https://byo.com/articles/oh-that-smell/), [BYO](https://byo.com/articles/beat-yeast-bite/), [ASBC](https://www.asbcnet.org/publications/journal/vol/Abstracts/38-04.htm) |
| Soap: too much or old coriander | [BYO](https://byo.com/articles/witbier-a-hazy-shade-of-summer/), [Craft Beer & Brewing](https://beerandbrewing.com/the-creative-potential-of-coriander) |
| Swallowed cleaner | [MedlinePlus](https://medlineplus.gov/ency/article/002779.htm) |
| Bottles under too much pressure | [Craft Beer & Brewing](https://beerandbrewing.com/safety-first-don-t-get-bottle-bombed) |
| Butter, and the warm rest | [BYO](https://byo.com/articles/diacetyl-rest/), [Escarpment Labs](https://escarpmentlabs.com/blogs/resources/the-forced-diacetyl-test) |
| Green apple | [BeerSmith](https://beersmith.com/blog/2016/07/13/acetaldehyde-in-home-brewed-beer-the-green-apple-off-flavor/) |
| Sweetcorn | [BeerSmith](https://beersmith.com/blog/2012/04/10/dimethyl-sulfides-dms-in-home-brewed-beer/) |
| Old tea bag | [BeerSmith](https://beersmith.com/blog/2015/10/25/astringency-from-grains-oversparging-and-hot-sparging-your-beer/) |
| Old cheese, baby sick | [Brewers Association](https://www.brewersassociation.org/educational-publications/how-to-manage-off-flavors-in-beer-isovaleric-acid/), [ASBC](https://www.asbcnet.org/publications/journal/vol/Abstracts/49-02.htm) |
| Skunk | [Oxford Companion to Beer](https://beerandbrewing.com/dictionary/eIXf22Zwnt/lightstruck/) |
| Plaster, and campden for chlorine | [BYO](https://byo.com/articles/easy-water-adjustments/), [How to Brew](https://howtobrew.com/section-1/chapter-4) |
| Cider faults, mouse cage | [BJCP](https://www.bjcp.org/education-training/education-resources/cider-faults/) |
| Geranium leaf | [WineMaker](https://winemakermag.com/article/less-common-winemaking-pitfalls) |
| Sulphite and asthma | [Cleveland Clinic](https://my.clevelandclinic.org/health/articles/sulfite-sensitivity) |
| Smells that come from the grape (rose, gooseberry, elderflower) | [Jancis Robinson](https://www.jancisrobinson.com/learn/vocabulary/aromas), [Wine Folly](https://winefolly.com/tutorial/33-bizarre-wine-flavors/) |
| Pepper in wine | [AWRI](https://www.awri.com.au/files/attachment/fact-sheet-pepper-flavour-in-wine), [Decanter](https://www.decanter.com/premium/rotundone-decoding-pepper-wine-406544/) |
| Petrol in riesling | [wineanorak](https://wineanorak.com/2020/08/29/introducing-tdn-a-compound-responsible-for-petrol-aromas-in-riesling-and-other-white-wines/), [Wine Spectator](https://www.winespectator.com/drvinny/show/id/What-Causes-Petrol-Note-in-Aged-Riesling-57107) |
| Butter in wine | [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC91089/), [WineMaker](https://winemakermag.com/wine-wizard/crafting-a-buttery-style-of-chardonny) |
| Oak: vanilla, clove, coconut | [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC6963919/), [UC Davis](https://waterhouse.ucdavis.edu/node/561) |
| Faults of wine, corked bottles | [AWRI](https://www.awri.com.au/industry_support/winemaking_resources/sensory_assessment/recognition-of-wine-faults-and-taints/), [WineMaker](https://winemakermag.com/article/when-wines-go-bad), [Texas A&M](https://aggie-horticulture.tamu.edu/wp-content/uploads/sites/13/2018/03/Wine-Faults.pdf) |
| Whisky: smoke, fruit and cask | [Cotswolds Distillery](https://www.cotswoldsdistillery.com/blogs/advice/peated-whisky-explained), [Master of Malt](https://www.masterofmalt.com/blog/post/the-source-of-whiskys-flavour/), [RSC](https://rsc.org/images/Whisky_tcm18-138981.pdf) |
| Whisky: sulphur | [Scotchwhisky.com](https://scotchwhisky.com/magazine/the-way-i-see-it/12069/all-that-s-wrong-with-sulphur-in-whisky/) |
| Whisky: a few drops of water | [Scientific Reports](https://www.nature.com/articles/s41598-017-06423-5) |

Sources disagree about beer with mould on it, so the card takes the careful
side: pour it away.
