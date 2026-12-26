/**
 * "I taste something but can't name it": two or three simple questions that
 * end in a handful of flavours to compare.
 *
 * A question's answer leads to another question or to flavours. The questions
 * ask what a thing reminds you of, never what it is called: somebody who knew
 * the word would have used the search box.
 *
 * The questions are the same for every drink; its wheel decides which answers
 * there are (`finderFor`).
 */
import { FINDER_FIELDS, inLanguage } from '@/lib/translateContent'
import { FLAVOUR_DRINKS, flavourIn, type FlavourDrink } from './index'

export interface FinderAnswer {
  label: string
  /** A few examples under the label. */
  hint?: string
  /** The next question, or the flavours to compare, likeliest first. */
  next: FinderQuestion | readonly string[]
}

export interface FinderQuestion {
  question: string
  help?: string
  answers: readonly FinderAnswer[]
}

export const isQuestion = (next: FinderAnswer['next']): next is FinderQuestion => !Array.isArray(next)

export const FINDER_CONTENT: FinderQuestion = {
  question: 'What is the first thing it makes you think of?',
  help: 'Take a small sip, breathe out through your nose, and go with your first idea.',
  answers: [
    {
      label: 'Something from the bathroom or the garage',
      hint: 'Soap, glue, medicine, metal, paint',
      next: {
        question: 'Which one is closest?',
        answers: [
          { label: 'Soap or perfume', next: ['soapy', 'flowers', 'rose', 'coriander', 'goaty', 'geranium'] },
          { label: 'Glue, paint or strong alcohol', next: ['nail-polish', 'hot-alcohol', 'petrol', 'green-apple'] },
          { label: 'Plasters, a swimming pool or medicine', next: ['plaster', 'medicine', 'iodine', 'clove', 'mint'] },
          { label: 'Metal or blood', next: ['metal'] },
          { label: 'A match, smoke or something burnt', next: ['struck-match', 'burnt-toast', 'campfire', 'peat', 'tar', 'skunk', 'meaty'] },
        ],
      },
    },
    {
      label: 'Something from the kitchen',
      hint: 'Butter, cheese, vegetables, vinegar, eggs',
      next: {
        question: 'What is it most like?',
        answers: [
          { label: 'Butter, popcorn or cream', next: ['butter', 'silky', 'sick', 'mouse'] },
          { label: 'Cheese, or something that has gone off', next: ['cheesy', 'goaty', 'sick', 'rotten-egg'] },
          { label: 'Vegetables, onion or eggs', next: ['sweetcorn', 'onion', 'rotten-egg', 'green-pepper', 'corn', 'grassy'] },
          {
            label: 'Sour, like yoghurt, lemon or vinegar',
            next: {
              question: 'Does it bite in your nose when you smell it?',
              answers: [
                { label: 'Yes, like vinegar', next: ['vinegar', 'nail-polish'] },
                { label: 'No, it is only sour in the mouth', next: ['sour-infection', 'tart', 'sharp-apple'] },
              ],
            },
          },
          { label: 'Salt, stock or the sea', next: ['salty', 'seaweed', 'meaty'] },
          { label: 'Spices', next: ['clove', 'pepper', 'coriander', 'baking-spice'] },
        ],
      },
    },
    {
      label: 'Fruit, flowers or plants',
      next: {
        question: 'Which kind?',
        answers: [
          {
            label: 'Apple or pear',
            next: {
              question: 'Is it sweet and ripe, or sharp and green?',
              answers: [
                { label: 'Sweet and ripe', next: ['ripe-apple', 'fresh-apple', 'baked-apple', 'pear', 'perry', 'bruised-apple'] },
                { label: 'Sharp and green', next: ['green-apple', 'sharp-apple', 'apple-skin', 'bruised-apple'] },
              ],
            },
          },
          { label: 'Banana or sweets', next: ['banana', 'bubblegum', 'nail-polish'] },
          { label: 'Orange, lemon or grapefruit', next: ['grapefruit', 'orange', 'lemon', 'coriander', 'tart'] },
          { label: 'Mango, peach or gooseberry', next: ['tropical', 'peach', 'gooseberry', 'blackcurrant-leaf'] },
          { label: 'Berries, cherries or plums', next: ['berries', 'red-fruit', 'strawberry', 'blackcurrant', 'plum', 'blackcurrant-leaf'] },
          { label: 'Raisins or dried fruit', next: ['raisin', 'sherry', 'treacle'] },
          { label: 'Grass, leaves, flowers or a forest', next: ['grassy', 'pine', 'flowers', 'herbs', 'elderflower', 'hay', 'hopped', 'mint', 'geranium', 'blackcurrant-leaf'] },
        ],
      },
    },
    {
      label: 'Bread, sweets, coffee or a drink',
      next: {
        question: 'Which one is closest?',
        answers: [
          { label: 'Bread, biscuits or cereal', next: ['fresh-bread', 'cracker', 'biscuit', 'porridge', 'rye', 'barley', 'corn', 'yeasty'] },
          { label: 'Toast or nuts', next: ['toast', 'nuts', 'burnt-toast'] },
          { label: 'Caramel, honey or vanilla', next: ['caramel', 'honey', 'treacle', 'vanilla', 'coconut', 'butter'] },
          { label: 'Chocolate or coffee', next: ['chocolate', 'coffee', 'burnt-toast'] },
          { label: 'Whisky, sherry or wood', next: ['spirits', 'sherry', 'oak', 'tobacco', 'warming'] },
        ],
      },
    },
    {
      label: 'An animal, leather, a cellar or something old',
      next: {
        question: 'Which one is closest?',
        answers: [
          { label: 'Paper or cardboard', next: ['cardboard', 'corked', 'sherry', 'honey'] },
          { label: 'A damp cellar or earth', next: ['musty', 'corked', 'earth', 'cardboard'] },
          { label: 'A stable, leather, a wet dog or a goat', next: ['farmyard', 'leather', 'feints', 'goaty', 'cheesy'] },
          { label: 'A mouse or hamster cage', next: ['mouse'] },
          { label: 'A skunk, a cat or cannabis', next: ['skunk', 'blackcurrant-leaf', 'pine'] },
        ],
      },
    },
    {
      label: 'It is more a feeling than a taste',
      hint: 'Dry, burning, thin, sticky, slimy',
      next: {
        question: 'What do you feel?',
        answers: [
          { label: 'My cheeks and teeth feel dry', next: ['dry-tea', 'grip', 'apple-skin', 'crisp', 'oak'] },
          { label: 'It burns or warms', next: ['hot-alcohol', 'warming', 'soapy'] },
          { label: 'It is slippery, oily or slimy', next: ['butter', 'ropy', 'soapy', 'oily', 'waxy', 'silky'] },
          { label: 'It is thin, flat or dull', next: ['thin', 'flat', 'chalky', 'stony'] },
          { label: 'It is thick or sticky', next: ['sticky-sweet', 'full', 'silky'] },
          { label: 'It is very fizzy', next: ['overfizzy'] },
          { label: 'It is bitter and does not stop', next: ['harsh-bitter', 'bitter', 'dry-tea', 'burnt-toast'] },
        ],
      },
    },
  ],
}

/** The questions in the chosen language. */
const TRANSLATED = inLanguage(FINDER_CONTENT, FINDER_FIELDS)

/**
 * The questions as far as they lead to a flavour of this drink. An answer that
 * leads nowhere is not offered, and a question with one answer is not asked.
 */
function prune(question: FinderQuestion, drink: FlavourDrink): FinderQuestion | null {
  const answers = question.answers.flatMap((answer): FinderAnswer[] => {
    if (!isQuestion(answer.next)) {
      const next = answer.next.filter((key) => flavourIn(key, drink))
      return next.length ? [{ ...answer, next }] : []
    }
    const next = prune(answer.next, drink)
    if (!next) return []
    return [{ ...answer, next: next.answers.length === 1 ? next.answers[0].next : next }]
  })
  return answers.length ? { ...question, answers } : null
}

const FINDERS = new Map(FLAVOUR_DRINKS.map((drink) => [drink, prune(TRANSLATED, drink)!]))

/** Where the questions start for a drink. */
export const finderFor = (drink: FlavourDrink): FinderQuestion => FINDERS.get(drink)!
