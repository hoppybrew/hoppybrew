/**
 * The flavour wheel of cider: where its flavours come from, and what each one
 * means there. The advice is for somebody who made it; a place without its own
 * has the beer card's, and one without a note the flavour's `cider` text.
 *
 * The order is the order round the circle: with the colours in `palette.ts`
 * neighbours can be told apart, which a test measures.
 */
import type { WheelSource } from '../types'

export const CIDER_WHEEL: readonly WheelSource[] = [
  {
    key: 'apples',
    name: 'Apples and pears',
    short: 'Apples',
    icon: 'lucide:apple',
    about: 'The juice. The kind of apple decides more than anything else.',
    groups: [
      {
        key: 'juice',
        name: 'Juice',
        places: [
          { key: 'fresh-apple', verdict: 'welcome' },
          { key: 'sharp-apple', verdict: 'welcome' },
          { key: 'baked-apple', verdict: 'welcome', note: 'Strong, sweet and older ciders.' },
          { key: 'perry', verdict: 'welcome' },
        ],
      },
      {
        key: 'skin-and-orchard',
        name: 'Skin and orchard',
        places: [
          { key: 'apple-skin', verdict: 'welcome', note: 'Tannin from real cider apples. English and French ciders have a lot of it.' },
          { key: 'hay', verdict: 'welcome', note: 'Dry farmhouse cider, often together with a little leather.' },
          { key: 'flowers', verdict: 'welcome', note: 'Light ciders from eating apples.' },
        ],
      },
    ],
  },
  {
    key: 'added',
    name: 'Added',
    icon: 'lucide:cherry',
    about: 'What else went in: honey, fruit, spice or hops.',
    groups: [
      {
        key: 'fruit-and-honey',
        name: 'Fruit and honey',
        places: [
          { key: 'red-fruit', verdict: 'welcome', note: 'Fruit cider with cherries or raspberries.' },
          { key: 'berries', verdict: 'welcome', note: 'Fruit cider with dark berries.' },
          { key: 'orange', verdict: 'welcome', note: 'Orange peel, or some kinds of hops.' },
          { key: 'lemon', verdict: 'welcome', note: 'From hops, or from peel that was added.' },
          { key: 'tropical', verdict: 'welcome', note: 'Fruit cider with mango or pineapple, or cider with American hops.' },
          { key: 'honey', verdict: 'welcome', note: 'Added honey. That drink is called cyser.' },
        ],
      },
      {
        key: 'spice-and-hops',
        name: 'Spice and hops',
        places: [
          { key: 'baking-spice', verdict: 'welcome', note: 'Winter cider with cinnamon and ginger.' },
          { key: 'hopped', verdict: 'welcome', note: 'Dry-hopped cider: hops with hardly any bitterness, since they are never boiled.' },
        ],
      },
    ],
  },
  {
    key: 'yeast',
    name: 'Yeast',
    icon: 'lucide:flask-conical',
    about: 'Yeast turns the sugar of the juice into alcohol, and leaves flavours of its own.',
    groups: [
      {
        key: 'fruity',
        name: 'Fruity',
        places: [
          { key: 'ripe-apple', verdict: 'welcome', note: 'Yeast makes it, so even a dry cider can smell of ripe apple.' },
          {
            key: 'banana',
            verdict: 'depends',
            note: 'A little is fun. A lot covers the apple.',
            now: ['Give it a month or two. It gets weaker with time.'],
          },
          { key: 'peach', verdict: 'welcome', note: 'Some white wine yeasts bring it out.' },
        ],
      },
      {
        key: 'soft-and-wild',
        name: 'Soft and wild',
        places: [
          {
            key: 'butter',
            verdict: 'depends',
            note: 'A hint is normal after the acid was softened by bacteria. A lot is too much.',
            now: ['If it is too much, leave the cider on its yeast for two more weeks at room temperature.'],
          },
          {
            key: 'farmyard',
            verdict: 'depends',
            now: ['Keep the cider cold and drink it soon, because the taste grows.'],
          },
          {
            key: 'clove',
            verdict: 'depends',
            note: 'Traditional cider with wild yeast.',
            now: ['Nothing, if you like it. Drink it young: with wild yeast it can grow.'],
          },
          {
            key: 'yeasty',
            verdict: 'depends',
            note: 'A young or cloudy cider. Time clears it.',
            now: ['Put it in the fridge for a week, and pour it slowly.'],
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
    about: 'Tastes that should not be there. Each has a cause you can fix.',
    groups: [
      {
        key: 'smells',
        name: 'Smells',
        places: [
          { key: 'rotten-egg', verdict: 'fault' },
          { key: 'struck-match', verdict: 'fault' },
          { key: 'nail-polish', verdict: 'fault', note: 'Wild yeast, or a very warm fermentation.' },
          { key: 'mouse', verdict: 'fault' },
          { key: 'geranium', verdict: 'fault' },
        ],
      },
      {
        key: 'air-and-bacteria',
        name: 'Air and bacteria',
        places: [
          {
            key: 'bruised-apple',
            verdict: 'fault',
            note: 'Air reached the cider.',
            safe: 'Safe to drink. Only the taste suffers.',
            now: ['Keep the container full to the top, and drink this one first.'],
          },
          { key: 'vinegar', verdict: 'fault' },
          { key: 'ropy', verdict: 'fault' },
          {
            key: 'cardboard',
            verdict: 'fault',
            note: 'An old cider that met air.',
            now: ['Put it in the fridge and drink it soon.'],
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
    about: 'What you feel instead of taste.',
    groups: [
      {
        key: 'body-and-fizz',
        name: 'Body and fizz',
        places: [
          { key: 'crisp', verdict: 'welcome', note: 'A dry cider that asks for the next sip.' },
          { key: 'full', verdict: 'welcome', note: 'Tannin and a little sugar.' },
          {
            key: 'thin',
            verdict: 'depends',
            note: 'Eating apples alone often give a thin cider.',
            now: ['Mix it with a cider that has more tannin, or add a little sweetness.'],
          },
          {
            key: 'sticky-sweet',
            verdict: 'depends',
            note: 'Too sweet without enough acid beside it.',
            now: ['Measure the gravity before you bottle it, and keep the cider cold.'],
          },
          {
            key: 'flat',
            verdict: 'depends',
            note: 'Still cider is meant to be flat. A sparkling one is not.',
            now: ['Nothing, for a still cider. For a sparkling one, keep the bottles at 18 to 22 °C for two more weeks.'],
          },
          { key: 'overfizzy', verdict: 'depends', note: 'It kept fermenting in the bottle. Chill it, and open it with care.' },
        ],
      },
    ],
  },
  {
    key: 'wood',
    name: 'Wood and alcohol',
    short: 'Wood',
    icon: 'lucide:barrel',
    about: 'Barrels, time and strength.',
    groups: [
      {
        key: 'barrel',
        name: 'Barrel',
        places: [
          { key: 'oak', verdict: 'welcome', note: 'Cider from a barrel, or with oak chips.' },
          { key: 'vanilla', verdict: 'welcome', note: 'Young oak gives it.' },
          { key: 'spirits', verdict: 'welcome', note: 'A barrel that held whisky or rum before.' },
        ],
      },
      {
        key: 'strength',
        name: 'Strength',
        places: [
          { key: 'warming', verdict: 'welcome', note: 'Ice cider and other strong ciders.' },
          {
            key: 'sherry',
            verdict: 'depends',
            note: 'Welcome in old, strong cider. In a light one, air got in.',
            now: ['Keep air out, and drink it soon.'],
          },
        ],
      },
    ],
  },
]
