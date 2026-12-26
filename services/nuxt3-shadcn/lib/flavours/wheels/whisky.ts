/**
 * The flavour wheel of whisky: where its flavours come from, and what each one
 * means there. The advice is for somebody with a bought bottle.
 *
 * The order is the order round the circle: with the colours in `palette.ts`
 * neighbours can be told apart, which a test measures.
 */
import type { WheelSource } from '../types'

export const WHISKY_WHEEL: readonly WheelSource[] = [
  {
    key: 'grain',
    name: 'Grain',
    icon: 'lucide:wheat',
    about: 'Barley, corn, rye or wheat. The same malt a brewer uses, without the hops.',
    groups: [
      {
        key: 'barley',
        name: 'Barley',
        places: [
          { key: 'barley', verdict: 'welcome', note: 'Every malt whisky starts here. Easiest to find in a young one.' },
          { key: 'porridge', verdict: 'welcome', note: 'Young malt whisky and Irish pot still.' },
          { key: 'biscuit', verdict: 'welcome', note: 'Light Scottish malts.' },
        ],
      },
      {
        key: 'corn-and-rye',
        name: 'Corn and rye',
        places: [
          { key: 'corn', verdict: 'welcome', note: 'Bourbon: more than half of its grain is corn.' },
          { key: 'rye', verdict: 'welcome', note: 'Rye whiskey: dry, with spice.' },
        ],
      },
    ],
  },
  {
    key: 'smoke',
    name: 'Smoke',
    icon: 'lucide:flame',
    about: 'Only when the malt was dried over burning peat. Most whisky has none.',
    groups: [
      {
        key: 'fire',
        name: 'Fire',
        places: [
          { key: 'campfire', verdict: 'welcome', note: 'Smoked malt. In beer it comes from smoked malt too.' },
          { key: 'peat', verdict: 'welcome', note: 'The Scottish island Islay is famous for it.' },
          { key: 'tar', verdict: 'welcome', note: 'Heavily smoked whisky.' },
        ],
      },
      {
        key: 'sea',
        name: 'Sea',
        places: [
          { key: 'iodine', verdict: 'welcome', note: 'Peat again. Some whiskies are loved for exactly this. In beer, a smell of medicine is a fault.' },
          { key: 'seaweed', verdict: 'welcome', note: 'Smoky whisky from the coast.' },
          { key: 'salty', verdict: 'welcome', note: 'People often taste sea air in whisky from the coast. Nobody really knows why.' },
        ],
      },
    ],
  },
  {
    key: 'faults',
    name: 'Something is wrong',
    short: 'Faults',
    icon: 'lucide:triangle-alert',
    about: 'You will not find these often in a bottle from a shop.',
    groups: [
      {
        key: 'not-right',
        name: 'Not right',
        places: [
          { key: 'hot-alcohol', verdict: 'depends', note: 'Young whisky, or stronger than you are used to. Add a few drops of water and wait.' },
          { key: 'struck-match', verdict: 'depends', note: 'Sulphur, often from sherry barrels. Some people like it, and others cannot stand it.' },
          {
            key: 'soapy',
            verdict: 'fault',
            note: 'Mostly the glass: washing-up liquid was left in it.',
            safe: 'A trace from the glass does no harm. If it feels slippery, or stings more than alcohol does, do not drink it.',
            now: ['Rinse the glass with hot water, let it dry, and pour again.'],
          },
          {
            key: 'feints',
            verdict: 'fault',
            note: 'The end of the run from the still, which should stay out, got in.',
            safe: 'Safe to drink. Only the taste suffers.',
            now: ['Give it ten minutes in the glass. Some of it may go away.'],
          },
          {
            key: 'sick',
            verdict: 'fault',
            note: 'A trace left over from fermentation.',
            safe: 'Safe to drink. Only the taste suffers.',
            now: ['Add a few drops of water and wait. If it stays, open another bottle.'],
          },
          {
            key: 'corked',
            verdict: 'fault',
            note: 'A bad cork, or bad wood. It can happen to whisky too.',
            safe: 'Safe to drink. Only the taste suffers.',
            now: ['Take it back to the shop. Keep whisky standing up: strong alcohol spoils the cork.'],
          },
          {
            key: 'metal',
            verdict: 'fault',
            note: 'Rare, and never nice.',
            safe: 'A trace does no harm. If it stood in metal that is not made for drinks, do not drink it.',
            now: ['Try it from another glass. A hip flask can give this taste too.'],
          },
        ],
      },
    ],
  },
  {
    key: 'still',
    name: 'Yeast and still',
    icon: 'lucide:flask-conical',
    about: 'The fruit and flowers. Yeast makes them, the still picks them out.',
    groups: [
      {
        key: 'fruit',
        name: 'Fruit',
        places: [
          { key: 'ripe-apple', verdict: 'welcome', note: 'Light whisky, with a long fermentation behind it.' },
          { key: 'pear', verdict: 'welcome', note: 'Young malt whisky.' },
          { key: 'banana', verdict: 'welcome', note: 'Some bourbons and young malts.' },
          { key: 'lemon', verdict: 'welcome', note: 'Light whisky from the Lowlands.' },
          { key: 'orange', verdict: 'welcome', note: 'Orange peel, in many Highland malts.' },
          { key: 'tropical', verdict: 'welcome', note: 'Some very old whisky and Irish whiskey.' },
        ],
      },
      {
        key: 'light-and-heavy',
        name: 'Light and heavy',
        places: [
          { key: 'flowers', verdict: 'welcome', note: 'Speyside and Lowland malts.' },
          { key: 'grassy', verdict: 'welcome', note: 'Fresh and light malts. In beer it means old hops.' },
          { key: 'honey', verdict: 'welcome', note: 'Highland and Speyside malts.' },
          { key: 'waxy', verdict: 'welcome', note: 'A few distilleries are famous for it.' },
          { key: 'meaty', verdict: 'depends', note: 'Heavy, old-fashioned malts. A little gives depth.' },
        ],
      },
    ],
  },
  {
    key: 'cask',
    name: 'Cask',
    icon: 'lucide:barrel',
    about: 'Whisky must rest in wood for years, and much of its taste comes from there.',
    groups: [
      {
        key: 'the-wood',
        name: 'The wood',
        places: [
          { key: 'vanilla', verdict: 'welcome', note: 'New burnt oak: bourbon has the most.' },
          { key: 'caramel', verdict: 'welcome', note: 'The burnt inside of the barrel.' },
          { key: 'coconut', verdict: 'welcome', note: 'American oak.' },
          { key: 'oak', verdict: 'depends', note: 'Good, until it gets bitter and dry: then it was in the barrel for too long.' },
          { key: 'baking-spice', verdict: 'welcome', note: 'European oak, and rye.' },
          { key: 'toast', verdict: 'welcome', note: 'Barrels toasted over a fire.' },
        ],
      },
      {
        key: 'what-was-in-it-before',
        name: 'What was in it before',
        places: [
          { key: 'raisin', verdict: 'welcome', note: 'Sherry barrels.' },
          { key: 'sherry', verdict: 'welcome', note: 'Sherry barrels, and that is the plan here.' },
          { key: 'red-fruit', verdict: 'welcome', note: 'Port and red wine barrels.' },
          { key: 'chocolate', verdict: 'welcome', note: 'Dark sherry barrels.' },
          { key: 'nuts', verdict: 'welcome', note: 'Dry sherry barrels, and age.' },
        ],
      },
      {
        key: 'many-years',
        name: 'Many years',
        places: [
          { key: 'leather', verdict: 'welcome', note: 'Old whisky.' },
          { key: 'tobacco', verdict: 'welcome', note: 'Old whisky, and old sherry barrels.' },
        ],
      },
    ],
  },
  {
    key: 'mouthfeel',
    name: 'Mouthfeel',
    short: 'Feel',
    icon: 'lucide:glass-water',
    about: 'A few drops of water change it. Try both.',
    groups: [
      {
        key: 'feeling',
        name: 'Feeling',
        places: [
          { key: 'warming', verdict: 'welcome', note: 'A warm chest. That is how it should be.' },
          { key: 'oily', verdict: 'welcome', note: 'It stays in the mouth long after the sip.' },
          { key: 'silky', verdict: 'welcome', note: 'Older and softer whisky.' },
          { key: 'pepper', verdict: 'welcome', note: 'A prickle on the tongue, from rye, oak or strength.' },
          { key: 'crisp', verdict: 'welcome', note: 'A dry, short end.' },
          { key: 'thin', verdict: 'depends', note: 'Bottled weak, or too much water added.' },
        ],
      },
    ],
  },
]
