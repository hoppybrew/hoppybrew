/**
 * The flavour wheel of wine: where its flavours come from, and what each one
 * means there. The advice is for somebody with a bought bottle: HoppyBrew does
 * not make wine.
 *
 * The order is the order round the circle: with the colours in `palette.ts`
 * neighbours can be told apart, which a test measures.
 */
import type { WheelSource } from '../types'

export const WINE_WHEEL: readonly WheelSource[] = [
  {
    key: 'fruit',
    name: 'Fruit',
    icon: 'lucide:grape',
    about: 'The first thing you smell. Nobody added fruit: the grape and the yeast make these smells.',
    groups: [
      {
        key: 'white-wine',
        name: 'White wine',
        places: [
          { key: 'lemon', verdict: 'welcome', note: 'Cool places and early picking.' },
          { key: 'grapefruit', verdict: 'welcome', note: 'Sauvignon blanc and other fresh white wines.' },
          { key: 'gooseberry', verdict: 'welcome', note: 'The classic sign of sauvignon blanc.' },
          { key: 'fresh-apple', verdict: 'welcome', note: 'Young, simple white wine.' },
          { key: 'pear', verdict: 'welcome', note: 'Pinot gris and prosecco.' },
          { key: 'peach', verdict: 'welcome', note: 'Riesling, viognier and albariño.' },
          { key: 'tropical', verdict: 'welcome', note: 'Ripe grapes from warm places.' },
        ],
      },
      {
        key: 'red-wine',
        name: 'Red wine',
        places: [
          { key: 'strawberry', verdict: 'welcome', note: 'Pinot noir and rosé.' },
          { key: 'red-fruit', verdict: 'welcome', note: 'Light and medium reds.' },
          { key: 'blackcurrant', verdict: 'welcome', note: 'Cabernet sauvignon.' },
          { key: 'plum', verdict: 'welcome', note: 'Merlot, and reds from warm places.' },
          { key: 'berries', verdict: 'welcome', note: 'Syrah and malbec: blackberry and blueberry.' },
        ],
      },
    ],
  },
  {
    key: 'plants',
    name: 'Flowers and green',
    short: 'Plants',
    icon: 'lucide:leaf',
    about: 'From the grape itself, and from how ripe it was.',
    groups: [
      {
        key: 'flowers',
        name: 'Flowers',
        places: [
          { key: 'elderflower', verdict: 'welcome', note: 'Young white wine from cool places, such as sauvignon blanc.' },
          { key: 'rose', verdict: 'welcome', note: 'Gewürztraminer, muscat and nebbiolo.' },
        ],
      },
      {
        key: 'green-and-spicy',
        name: 'Green and spicy',
        places: [
          { key: 'grassy', verdict: 'welcome', note: 'Welcome here, unlike in beer: fresh sauvignon blanc.' },
          { key: 'green-pepper', verdict: 'depends', note: 'Cabernet and carmenère. A lot of it means the grapes were not ripe.' },
          { key: 'mint', verdict: 'welcome', note: 'Cabernet from some warm places.' },
          { key: 'herbs', verdict: 'welcome', note: 'Reds from around the Mediterranean.' },
          { key: 'pepper', verdict: 'welcome', note: 'Black pepper in syrah, white pepper in grüner veltliner.' },
        ],
      },
    ],
  },
  {
    key: 'winemaking',
    name: 'Winemaking',
    short: 'Cellar',
    icon: 'lucide:flask-conical',
    about: 'What yeast, bacteria and the winemaker add.',
    groups: [
      {
        key: 'yeast',
        name: 'Yeast',
        places: [
          { key: 'fresh-bread', verdict: 'welcome', note: 'Champagne and other wines that rested on their yeast.' },
          { key: 'biscuit', verdict: 'welcome', note: 'The same, after more years.' },
        ],
      },
      {
        key: 'softening',
        name: 'Softening',
        places: [
          { key: 'butter', verdict: 'welcome', note: 'Welcome here, and a fault in beer. Bacteria turned the sharp acid into a soft one, as in a rich chardonnay.' },
          {
            key: 'struck-match',
            verdict: 'depends',
            note: 'A hint is liked in some chardonnay. A lot is a fault.',
            now: ['Swirl the glass hard, or pour the wine into a jug, and wait ten minutes.'],
          },
        ],
      },
    ],
  },
  {
    key: 'faults',
    name: 'Something is wrong',
    short: 'Faults',
    icon: 'lucide:triangle-alert',
    about: 'Send the bottle back if you find these in a restaurant. That is normal.',
    groups: [
      {
        key: 'smells',
        name: 'Smells',
        places: [
          {
            key: 'corked',
            verdict: 'fault',
            note: 'A bad cork. It is one bottle, not the whole wine.',
            safe: 'Safe to drink. Only the taste suffers.',
            now: ['Air does not help. Ask for another bottle: every shop and restaurant knows this fault.'],
          },
          {
            key: 'rotten-egg',
            verdict: 'fault',
            note: 'The wine had no air for too long.',
            safe: 'Safe to drink. Only the taste suffers.',
            now: ['Swirl the glass, or pour the wine into a jug. Wait ten minutes and smell again.'],
          },
          {
            key: 'nail-polish',
            verdict: 'fault',
            note: 'The start of vinegar.',
            safe: 'Safe to drink. Only the taste suffers.',
            now: ['Give it air. If it is still strong after ten minutes, open another bottle.'],
          },
          {
            key: 'farmyard',
            verdict: 'depends',
            note: 'A wild yeast called Brett. A little is liked in some reds, and a lot covers everything.',
            safe: 'Safe to drink. Only the taste suffers.',
            now: ['It does not go away. If it is too much for you, open another bottle.'],
          },
          {
            key: 'mouse',
            verdict: 'fault',
            note: 'Bacteria, mostly in wine made without sulphite.',
            now: ['There is no cure. Open another bottle.'],
          },
          {
            key: 'geranium',
            verdict: 'fault',
            note: 'Bacteria that ate sorbate in a sweet wine.',
            now: ['There is no cure. Open another bottle.'],
          },
        ],
      },
      {
        key: 'air',
        name: 'Air',
        places: [
          {
            key: 'vinegar',
            verdict: 'fault',
            note: 'Open for too long, or made with too much air.',
            now: ['Use it in the kitchen, and open another bottle.'],
          },
          {
            key: 'bruised-apple',
            verdict: 'fault',
            note: 'Air reached a white wine. Sherry is made this way on purpose.',
            safe: 'Safe to drink. Only the taste suffers.',
            now: ['An open bottle lasts a few days in the fridge. After that it tastes like this.'],
          },
        ],
      },
    ],
  },
  {
    key: 'mouthfeel',
    name: 'Mouthfeel',
    short: 'Feel',
    icon: 'lucide:glass-water',
    about: 'What you feel. For many wines this says more than the smell.',
    groups: [
      {
        key: 'structure',
        name: 'Structure',
        places: [
          { key: 'crisp', verdict: 'welcome', note: 'Acid makes your mouth water. Count how long it does.' },
          { key: 'grip', verdict: 'welcome', note: 'From grape skins and oak. Young reds have the most.' },
          { key: 'warming', verdict: 'welcome', note: 'Alcohol: 14 percent and more.' },
          { key: 'sticky-sweet', verdict: 'depends', note: 'Good in a dessert wine that has acid beside it.' },
        ],
      },
      {
        key: 'body',
        name: 'Body',
        places: [
          { key: 'thin', verdict: 'depends', note: 'Like water. Fine in a light summer wine.' },
          { key: 'full', verdict: 'welcome', note: 'Like whole milk. Warm places and ripe grapes.' },
          { key: 'silky', verdict: 'welcome', note: 'Tannin that has become soft.' },
          { key: 'stony', verdict: 'welcome', note: 'Chablis and other lean white wines.' },
          { key: 'salty', verdict: 'welcome', note: 'Some wines from near the sea.' },
        ],
      },
    ],
  },
  {
    key: 'time',
    name: 'Barrel and time',
    icon: 'lucide:barrel',
    about: 'Oak and years. Not every wine should have them.',
    groups: [
      {
        key: 'barrel',
        name: 'Barrel',
        places: [
          { key: 'vanilla', verdict: 'welcome', note: 'New oak.' },
          { key: 'toast', verdict: 'welcome', note: 'The inside of the barrel was toasted over a fire.' },
          { key: 'clove', verdict: 'welcome', note: 'Oak again: the same smell that wheat beer gets from its yeast.' },
          { key: 'coconut', verdict: 'welcome', note: 'American oak.' },
          { key: 'coffee', verdict: 'welcome', note: 'Dark toasted barrels.' },
        ],
      },
      {
        key: 'years-in-the-bottle',
        name: 'Years in the bottle',
        places: [
          { key: 'leather', verdict: 'welcome', note: 'Older reds.' },
          { key: 'tobacco', verdict: 'welcome', note: 'Older cabernet and rioja.' },
          { key: 'earth', verdict: 'welcome', note: 'Old pinot noir: forest floor and mushrooms.' },
          { key: 'raisin', verdict: 'welcome', note: 'Old reds, and wine from dried grapes.' },
          { key: 'honey', verdict: 'welcome', note: 'Sweet and old white wine.' },
          { key: 'nuts', verdict: 'welcome', note: 'Old white wine, and wines kept with air on purpose.' },
          { key: 'petrol', verdict: 'depends', note: 'Riesling with some years, or from a sunny place. Loved by many, and strange the first time.' },
        ],
      },
    ],
  },
]
