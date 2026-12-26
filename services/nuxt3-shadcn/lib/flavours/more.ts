/**
 * The flavours that beer does not have, for the wheels of cider, wine and
 * whisky (`wheels/`). A flavour that beer has too is in `data.ts`, and a wheel
 * only says what it means there.
 *
 * What a thing is like is here once. Whether it belongs, and why, is
 * different in every drink, so that is in the wheel.
 *
 * Own words, as in `data.ts`; the sources are in docs/flavour-wheel.md.
 */
import type { MoreFlavour } from './types'

export const MORE_FLAVOURS: readonly MoreFlavour[] = [
  {
    key: 'pear',
    name: 'Pear',
    like: 'A juicy, ripe pear.',
    synonyms: ['pears', 'pear drops'],
    confused: [{ key: 'ripe-apple', tell: 'Pear is softer and a little like sweets. Apple is fresher.' }],
  },
  {
    key: 'gooseberry',
    name: 'Gooseberry',
    like: 'Gooseberries or kiwi: green, sharp and fresh.',
    synonyms: ['gooseberries', 'kiwi'],
  },
  {
    key: 'strawberry',
    name: 'Strawberry',
    like: 'Ripe strawberries, or strawberry jam.',
    synonyms: ['strawberries', 'strawberry jam', 'wild strawberry'],
  },
  {
    key: 'blackcurrant',
    name: 'Blackcurrant',
    like: 'Blackcurrant juice or jam.',
    synonyms: ['cassis', 'black currant', 'blackcurrants'],
    confused: [{ key: 'berries', tell: 'Blackcurrant is sharper and a little green. Blackberry is sweeter.' }],
  },
  {
    key: 'plum',
    name: 'Fresh plum',
    like: 'A dark, ripe plum with its skin on.',
    synonyms: ['plum', 'plums', 'damson'],
    confused: [{ key: 'raisin', tell: 'This is a fresh plum. Raisin and dried plum are sweeter and heavier.' }],
  },
  {
    key: 'rose',
    name: 'Rose',
    like: 'Rose petals or rose water.',
    synonyms: ['roses', 'rose water', 'turkish delight'],
  },
  {
    key: 'elderflower',
    name: 'Elderflower',
    like: 'Elderflower cordial.',
    synonyms: ['elder', 'elderflower cordial'],
  },
  {
    key: 'green-pepper',
    name: 'Green pepper',
    like: 'A raw green bell pepper, just cut open.',
    synonyms: ['bell pepper', 'capsicum', 'paprika', 'pyrazine'],
    confused: [{ key: 'grassy', tell: 'Grass is lighter and fresh. Green pepper is a vegetable.' }],
  },
  {
    key: 'mint',
    name: 'Mint and eucalyptus',
    short: 'Mint',
    like: 'Fresh mint, or a cough sweet.',
    synonyms: ['mint', 'menthol', 'eucalyptus', 'peppermint'],
  },
  {
    key: 'tobacco',
    name: 'Tobacco',
    like: 'Dry pipe tobacco in its pouch, or a cigar box.',
    synonyms: ['cigar', 'cigar box', 'pipe tobacco'],
  },
  {
    key: 'leather',
    name: 'Leather',
    like: 'A new leather belt, or an old armchair.',
    synonyms: ['leathery', 'saddle', 'old books'],
    confused: [{ key: 'farmyard', tell: 'Leather is dry and clean. With a stable or a sticking plaster in it, it is wild yeast.' }],
  },
  {
    key: 'petrol',
    name: 'Petrol',
    like: 'A petrol station, but very faint. Some people love it.',
    synonyms: ['gasoline', 'kerosene', 'paraffin', 'diesel', 'tdn'],
    confused: [{ key: 'nail-polish', tell: 'Nail polish is sharp and stings the nose. Petrol is oily and soft.' }],
  },
  {
    key: 'corked',
    name: 'Corked',
    like: 'A damp cellar and wet newspaper, and the fruit is gone.',
    synonyms: ['cork taint', 'tca', 'wet newspaper', 'mouldy cork'],
    term: { word: 'Cork taint', meaning: 'A compound called TCA, mostly from a bad cork. Your nose finds a tiny amount of it.' },
    confused: [{ key: 'earth', tell: 'Forest floor smells alive and has fruit beside it. A corked drink smells flat and dead.' }],
  },
  {
    key: 'grip',
    name: 'Tannin',
    like: 'Strong black tea: your gums and tongue feel dry and a little rough.',
    synonyms: ['tannins', 'tannic', 'dry gums', 'puckering', 'black tea', 'astringent'],
    confused: [{ key: 'crisp', tell: 'Tannin dries your gums. Acid makes your mouth water.' }],
  },
  {
    key: 'barley',
    name: 'Malted barley',
    short: 'Barley',
    like: 'Breakfast cereal, or the smell of a bag of malt.',
    synonyms: ['barley', 'malty', 'malt', 'cereal', 'grain'],
  },
  {
    key: 'corn',
    name: 'Sweet corn bread',
    short: 'Corn',
    like: 'Corn bread or buttered popcorn, sweet and soft.',
    synonyms: ['corn', 'maize', 'cornbread', 'popcorn'],
  },
  {
    key: 'peat',
    name: 'Peat smoke',
    short: 'Peat',
    like: 'An earthy bonfire, or a fire that was put out with water.',
    synonyms: ['peaty', 'peated', 'bonfire', 'smoky', 'smoke'],
    confused: [{ key: 'campfire', tell: 'Campfire smoke is dry wood. Peat is wetter and earthy.' }],
  },
  {
    key: 'iodine',
    name: 'Iodine and bandages',
    short: 'Iodine',
    like: 'A first aid box: iodine, bandages, a hospital.',
    synonyms: ['medicinal', 'antiseptic', 'hospital', 'bandage', 'tcp'],
  },
  {
    key: 'seaweed',
    name: 'Seaweed',
    like: 'The beach at low tide.',
    synonyms: ['kelp', 'nori', 'beach', 'sea', 'oyster'],
  },
  {
    key: 'tar',
    name: 'Tar and rope',
    short: 'Tar',
    like: 'A harbour: tar, old rope and creosote.',
    synonyms: ['tarry', 'creosote', 'harbour', 'asphalt'],
  },
  {
    key: 'hay',
    name: 'Hay',
    like: 'Dry hay or straw in the sun.',
    synonyms: ['straw', 'dry grass', 'haystack'],
    confused: [{ key: 'grassy', tell: 'Hay is dry and warm. Cut grass is green and wet.' }],
  },
  {
    key: 'waxy',
    name: 'Candle wax',
    short: 'Wax',
    like: 'A candle that was just blown out, or the skin of an apple. It coats the mouth.',
    synonyms: ['wax', 'waxy', 'candle', 'beeswax', 'crayon'],
  },
  {
    key: 'oily',
    name: 'Oily',
    like: 'A drop of olive oil: it coats your mouth and stays.',
    synonyms: ['oil', 'viscous', 'mouth coating'],
  },
  {
    key: 'bruised-apple',
    name: 'Bruised apple',
    short: 'Bruised',
    like: 'An apple that was dropped and turned brown.',
    synonyms: ['brown apple', 'old apple', 'oxidised', 'acetaldehyde'],
    confused: [
      { key: 'baked-apple', tell: 'Baked apple is sweet and warm. Bruised apple is flat and tired.' },
      { key: 'vinegar', tell: 'Vinegar stings in your nose. Bruised apple does not.' },
    ],
  },
  {
    key: 'hopped',
    name: 'Hops',
    like: 'A handful of fresh hops: grass, flowers and citrus.',
    synonyms: ['hoppy', 'dry hopped', 'hop'],
  },
  {
    key: 'feints',
    name: 'Wet dog',
    like: 'Wet dog, old sweat, or a leather shoe that was left in a bag.',
    synonyms: ['sweaty', 'sweat', 'wet dog', 'tails', 'old shoe'],
    term: { word: 'Feints', meaning: 'The last part that comes out of a still. The distiller keeps most of it out of the whisky.' },
  },
]
