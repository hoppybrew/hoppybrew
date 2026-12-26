/**
 * The drinks that have a flavour wheel of their own, and what each is called.
 *
 * HoppyBrew brews beer and cider (`lib/beverageTypes.ts`); wine and whisky are
 * only tasted: on the Flavour Wheel page and in the Tasting Journal. The
 * backend's list is `TASTED_DRINKS` in `Database/enums.py`.
 */
import { tx } from '@/lib/translate'

export const FLAVOUR_DRINKS = ['beer', 'cider', 'wine', 'whisky'] as const
export type FlavourDrink = (typeof FLAVOUR_DRINKS)[number]

export interface TastingStep {
  title: string
  text: string
}

export interface DrinkWords {
  name: string
  icon: string
  /** Who makes it, as a label of a box. */
  maker: string
  /** The headings of the steps to taste it, and of a note about it. */
  howTo: string
  inIt: string
  steps: readonly TastingStep[]
}

export const DRINKS: Readonly<Record<FlavourDrink, DrinkWords>> = {
  beer: {
    name: tx('Beer'),
    icon: 'lucide:beer',
    maker: tx('Brewery'),
    howTo: tx('How to taste beer'),
    inIt: tx('In beer'),
    steps: [
      { title: tx('Look'), text: tx('Clear or cloudy, pale or dark, and how the foam stands. The colour is a hint about the malt. Give it a few minutes: ice-cold beer hides its flavours.') },
      { title: tx('Smell first'), text: tx('Swirl the glass, then take short sniffs. The smell of hops is gone within minutes, so smell before you sip.') },
      { title: tx('Sip'), text: tx('Malt comes first and bitterness last. Let it reach every corner of your mouth.') },
      { title: tx('Wait'), text: tx('Swallow and count. Does the bitterness stop, or does it hang on? Does something odd arrive late?') },
    ],
  },
  cider: {
    name: tx('Cider'),
    icon: 'lucide:apple',
    maker: tx('Cider maker'),
    howTo: tx('How to taste cider'),
    inIt: tx('In cider'),
    steps: [
      { title: tx('Look'), text: tx('Clear or cloudy, pale straw or deep gold. Deep gold often means tannin or age.') },
      { title: tx('Smell first'), text: tx('Fresh apple, baked apple, or no apple at all? A dry cider smells less of apple than you expect.') },
      { title: tx('Sip'), text: tx('Ask three things: how sweet, how sharp, and how dry on the gums. They are most of a cider.') },
      { title: tx('Wait'), text: tx('Give it ten seconds after you swallow. The worst fault of cider, the mouse, always comes late.') },
    ],
  },
  wine: {
    name: tx('Wine##drink'),
    icon: 'lucide:wine',
    maker: tx('Winery'),
    howTo: tx('How to taste wine'),
    inIt: tx('In wine'),
    steps: [
      { title: tx('Look'), text: tx('Hold it over something white. With age, red wine turns brown and white wine turns gold.') },
      { title: tx('Smell twice'), text: tx('Once with the glass still, and once after a swirl. The second time there is much more.') },
      { title: tx('Sip'), text: tx('Let it roll round your mouth. Watering cheeks are the acid, dry gums are the tannin.') },
      { title: tx('Wait'), text: tx('Count how long the taste stays. Longer than ten seconds is a good sign.') },
    ],
  },
  whisky: {
    name: tx('Whisky'),
    icon: 'lucide:glass-water',
    maker: tx('Distillery'),
    howTo: tx('How to taste whisky'),
    inIt: tx('In whisky'),
    steps: [
      { title: tx('Look'), text: tx('The colour comes from the barrel, or from added caramel, so do not trust it too much.') },
      { title: tx('Smell gently'), text: tx('Keep your mouth a little open. Never take a deep sniff: the alcohol numbs your nose.') },
      { title: tx('Sip small'), text: tx('A few drops on the tongue, and wait until the burn is gone. The flavours come after it.') },
      { title: tx('Add water'), text: tx('A few drops, then smell again: it becomes another drink. Have a glass of water beside it too.') },
    ],
  },
}

export const isFlavourDrink = (value: unknown): value is FlavourDrink => FLAVOUR_DRINKS.includes(value as FlavourDrink)

/** The wheel for a stored type; beer for one that says nothing or something else. */
export const drinkOf = (value: unknown): FlavourDrink => (isFlavourDrink(value) ? value : 'beer')
