/**
 * The order the household walks its Publix. Aisles come from the store's
 * product pages on publix.com; the walking order and the positions along the
 * back wall come from the household. To change the route, move a stop.
 * Keywords are lowercase, without apostrophes; plurals in "s" or "es" match too.
 */
const ROUTE: { stop: string; keywords: string }[] = [
  { stop: 'Floral', keywords: 'flowers, bouquet' },
  {
    stop: 'Bakery',
    keywords:
      'bakery, birthday cake, cake, cupcake, donut, doughnut, baguette, french bread, sourdough, croissant, muffin, pie',
  },
  {
    stop: 'Deli',
    keywords:
      'deli, deli turkey, sliced turkey, deli ham, ham, lunch meat, deli meat, cold cut, salami, prosciutto, pepperoni, hummus, rotisserie chicken, fresh mozzarella, deli cheese',
  },
  {
    stop: 'Produce',
    keywords:
      'apple, apricot, artichoke, arugula, asparagus, avocado, banana, basil, bean sprout, beet, bell pepper, berry, berries, blackberry, blackberries, blueberry, blueberries, bok choy, broccoli, brocoli, broccolini, brussels, brussels sprout, brussel sprout, butternut squash, cabbage, cantaloupe, carrot, cauliflower, celery, chard, cherry, cherries, chive, cilantro, collard, collard green, corn, corn on the cob, cranberry, cranberries, cucumber, dill, eggplant, fennel, fruit, garlic, ginger, grape, grapefruit, green bean, green onion, green pepper, guacamole, herb, jalapeño, jalapeno, juice, kale, kiwi, kombucha, leek, lemon, lettuce, lime, mango, melon, mint, mushroom, nectarine, okra, onion, orange, orange pepper, oregano, parsley, parsnip, peach, pear, peppers, pineapple, plum, poblano, potato, pumpkin, radish, raspberry, raspberries, red pepper, romaine, rosemary, sage, salad, salad kit, scallion, serrano, shallot, shishito pepper, snap pea, snow pea, spinach, sprout, squash, strawberry, strawberries, sweet potato, thyme, tofu, tomato, turnip, turnip green, watermelon, yam, yellow pepper, zucchini, egglife, egglife wrap, power pasta, power pasta noodle',
  },
  {
    stop: 'Aisle 1',
    keywords:
      'gatorade, powerade, electrolyte, sports drink, core power, apple juice, cranberry juice, grape juice, juice box, juice boxes, juice pouch',
  },
  {
    stop: 'Aisle 2 cereal',
    keywords:
      'cereal, corn flakes, bran flakes, cheerio, oat, oatmeal, granola, granola bar',
  },
  {
    stop: 'Aisle 2 coffee',
    keywords: 'coffee, coffee bean, coffee filter, coffee pod, k cup, k-cup, espresso, tea, tea bag',
  },
  { stop: 'Aisle 2 syrup', keywords: 'syrup, honey, pancake mix, waffle mix' },
  {
    stop: 'Aisle 3 candy',
    keywords: 'm&m, candy, candies, chocolate, chocolate bar, gum, gummy, gummies, reeses, skittle',
  },
  { stop: 'Aisle 3 canned meat', keywords: 'tuna, sardine, anchovy, anchovies, spam' },
  {
    stop: 'Aisle 3 soup',
    keywords: 'broth, stock, bone broth, bouillon, soup, ramen',
  },
  {
    stop: 'Aisle 3 international',
    keywords:
      'soy sauce, tamari, coconut aminos, sriracha, chili garlic sauce, chili crisp, miso, miso paste, sesame oil, rice vinegar, rice wine vinegar, mirin, sake, fish sauce, oyster sauce, hoisin, hoisin sauce, teriyaki sauce, coconut milk, curry paste, rice noodle, water chestnut, green chile, green chili, salsa, enchilada sauce, taco sauce, taco shell, taco seasoning, tostada, refried bean, siete',
  },
  {
    stop: 'Aisle 3 dried fruit',
    keywords: 'trail mix, raisin, dried fruit, dried cranberries, dried mango, craisin',
  },
  {
    stop: 'Back wall by aisles 3 and 4',
    keywords: 'yogurt, greek yogurt, sour cream, cottage cheese',
  },
  {
    stop: 'Aisle 4 oil',
    keywords: 'oil, olive oil, cooking spray, baking spray, vinegar',
  },
  { stop: 'Aisle 4 dressing', keywords: 'dressing, salad dressing, vinaigrette' },
  {
    stop: 'Aisle 4 condiments',
    keywords:
      'ketchup, mustard, mayo, mayonnaise, hot sauce, bbq sauce, barbecue sauce, worcestershire, worcestershire sauce, steak sauce, tahini, bachan, bachans',
  },
  {
    stop: 'Aisle 4 baking',
    keywords:
      'flour, bread crumb, breadcrumb, panko, baking soda, baking powder, cornstarch, corn starch, cornmeal, yeast, cake mix, brownie mix, frosting',
  },
  {
    stop: 'Aisle 4 pickles',
    keywords: 'pickle, relish, olive, caper, banana pepper, pepperoncini',
  },
  { stop: 'Aisle 4 sugar', keywords: 'sugar, brown sugar, coconut sugar, stevia, sweetener' },
  {
    stop: 'Aisle 4 spices',
    keywords:
      'salt, pepper, black pepper, white pepper, cayenne, cayenne pepper, spice, seasoning, powder, flakes, cumin, paprika, cinnamon, nutmeg, turmeric, coriander, bay leaf, bay leaves, ground ginger, ground sage, sesame seed, extract, vanilla, vanilla extract, coconut, shredded coconut, sprinkle, chocolate chip, baking chocolate, melting chocolate, melting wafer, cocoa powder, pecan, walnut, almond, cashew, pine nut, nut',
  },
  {
    stop: 'Aisle 5 rice and beans',
    keywords:
      'rice, quinoa, couscous, farro, lentil, bean, black bean, black eyed pea, black-eyed pea, split pea',
  },
  {
    stop: 'Aisle 5 canned vegetables',
    keywords:
      'chickpea, chick pea, garbanzo, tomato paste, tomato sauce, crushed tomatoes, diced tomatoes, stewed tomatoes, whole peeled tomatoes',
  },
  {
    stop: 'Aisle 5 pasta',
    keywords:
      'pasta, spaghetti, penne, macaroni, noodle, egg noodle, orzo, lasagna, pasta sauce, marinara, alfredo, mac and cheese, mac & cheese, mac n cheese',
  },
  {
    stop: 'Back wall by aisles 5 and 6',
    keywords: 'egg, egg white, cold brew, iced coffee, creamer',
  },
  {
    stop: 'Aisle 6',
    keywords:
      'shampoo, conditioner, body wash, soap, hand soap, lotion, deodorant, toothpaste, toothbrush, toothbrushes, floss, mouthwash, razor, shaving cream, sunscreen',
  },
  {
    stop: 'Aisle 7',
    keywords:
      'protein shake, premier protein, protein powder, orgain, protein bar, vitamin, ibuprofen, advil, tylenol, medicine, allergy medicine, band aid, band-aid, bandaid, diaper, wipe, baby wipe, baby food, formula',
  },
  {
    stop: 'Back wall by aisles 7 and 8',
    keywords: 'milk, almond milk, oat milk, half and half, half & half, cream, heavy cream, whipping cream',
  },
  {
    stop: 'Aisle 8',
    keywords: 'cookie, oreo, cracker, goldfish, chip, tortilla chip, potato chips, pretzel, popcorn',
  },
  {
    stop: 'Aisle 9',
    keywords:
      'soda, olipop, poppi, coke, diet coke, coca cola, coca-cola, sprite, ginger ale, water, sparkling water, coconut water, la croix, lacroix, seltzer',
  },
  {
    stop: 'Aisle 10',
    keywords: 'dog food, cat food, dog treat, cat treat, cat litter, litter, battery, batteries, light bulb, lightbulb',
  },
  {
    stop: 'Aisle 11',
    keywords:
      'toilet paper, paper towel, paper plate, paper cup, tissue, napkin, trash bag, garbage bag, ziploc, ziploc bag, sandwich bag, foil, parchment, parchment paper, plastic wrap, saran wrap, charcoal',
  },
  {
    stop: 'Back wall by aisle 12',
    keywords: 'butter, cream cheese',
  },
  {
    stop: 'Aisle 12',
    keywords:
      'detergent, laundry, dryer sheet, fabric softener, bleach, dish soap, dishwasher pod, dishwasher tablet, sponge, bar keepers friend, cleaner, windex, clorox, clorox wipe, disinfecting wipe, lysol, swiffer',
  },
  {
    stop: 'Aisle 13',
    keywords:
      'bread, bagel, bun, hot dog bun, english muffin, pita, roll, tortilla, peanut butter, almond butter, jelly, jam',
  },
  {
    stop: 'Back wall by aisle 13',
    keywords: 'refrigerated cookies, cookie dough, biscuit, crescent roll, cinnamon roll',
  },
  {
    stop: 'Aisle 14 cheese',
    keywords: 'cheese, cheddar, mozzarella, parmesan, feta, monterey jack, cheese stick',
  },
  { stop: 'Aisle 14 packaged meat', keywords: 'bacon, sausage, hot dog, bratwurst, brat' },
  {
    stop: 'Aisle 14 frozen',
    keywords:
      'edamame, pea, veggie, vegetable, cauliflower rice, cauli rice, riced cauliflower, frozen dinner',
  },
  {
    stop: 'Aisle 15',
    keywords: 'ice cream, popsicle, sorbet, waffle, eggo, puff pastry, pie crust, breakfast sandwich, breakfast sandwiches',
  },
  {
    stop: 'Meat',
    keywords:
      'chicken, beef, pork, turkey, bison, lamb, steak, veal, meatball, burger, thigh, drumstick, pork chop, tenderloin, roast, pot roast, ground beef, ground turkey, ground chicken, rib',
  },
  {
    stop: 'Seafood',
    keywords:
      'salmon, fish, cod, snapper, tilapia, shrimp, scallop, crab, lobster, mahi, grouper, tuna steak, sushi',
  },
  {
    stop: 'Aisle 16',
    keywords:
      'chicken nugget, nugget, pizza, fish stick, french fries, fries, tater tot, beer, hard seltzer, white claw',
  },
  { stop: 'Wine', keywords: 'wine, prosecco, champagne' },
]

const FROZEN_FRUIT =
  /fruit|berr(y|ies)|cherr(y|ies)|mango|peach|pineapple|banana|acai/

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const KEYWORDS = ROUTE.flatMap(({ stop, keywords }, index) =>
  keywords.split(',').map((raw) => {
    const keyword = raw.trim()
    return {
      stop,
      index,
      keyword,
      // No lookbehind: iOS before 16.4 can't parse it.
      pattern: new RegExp(
        `(?:^|[^\\p{L}\\d])(${escape(keyword)}(?:e?s)?)(?![\\p{L}\\d])`,
        'gu',
      ),
    }
  }),
)

const indexOfStop = (stop: string) => ROUTE.findIndex((r) => r.stop === stop)

/** Position of an item on the route, or null when nothing matches. */
function routeIndex(name: string): number | null {
  const text = name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/\([^)]*\)/g, ' ')
  // "kale, chopped" and "tomatoes for sauce": the item comes first.
  const item = text.split(/,|\bfor\b/).find((part) => /\p{L}/u.test(part)) ?? text

  // The last word usually names the item (chicken broth, butter lettuce), so
  // the match ending latest wins, then the longest one (cream cheese > cheese).
  let best: { stop: string; index: number; end: number; length: number; keyword: string } | null =
    null
  for (const { stop, index, keyword, pattern } of KEYWORDS) {
    for (const match of item.matchAll(pattern)) {
      const length = match[1].length
      const end = match.index + match[0].length
      if (
        !best ||
        end > best.end ||
        (end === best.end &&
          (length > best.length ||
            (length === best.length && keyword.length > best.keyword.length)))
      ) {
        best = { stop, index, end, length, keyword }
      }
    }
  }

  const fresh = best?.stop === 'Produce'
  const meat = best?.stop === 'Meat' || best?.stop === 'Seafood'
  if (/\bfrozen\b/.test(item)) {
    if (FROZEN_FRUIT.test(item)) return indexOfStop('Aisle 15')
    if (meat) return indexOfStop('Aisle 16')
    if (fresh || !best) return indexOfStop('Aisle 14 frozen')
  }
  if (/\b(can|cans|canned)\b/.test(item)) {
    if (fresh || /\bbeans?\b/.test(item)) return indexOfStop('Aisle 5 canned vegetables')
    if (meat) return indexOfStop('Aisle 3 canned meat')
  }
  if (fresh && /\bdried\b/.test(item)) return indexOfStop('Aisle 4 spices')
  return best ? best.index : null
}

/** Name of the stop an item belongs to, or null when it isn't recognized. */
export function publixStop(name: string): string | null {
  const index = routeIndex(name)
  return index === null ? null : ROUTE[index].stop
}

/**
 * Items in walking order. Items at the same stop keep their current order, and
 * unrecognized ones go last.
 */
export function sortByPublixRoute<T extends { name: string }>(
  items: T[],
): { sorted: T[]; unplaced: T[] } {
  const placed: { item: T; index: number }[] = []
  const unplaced: T[] = []
  for (const item of items) {
    const index = routeIndex(item.name)
    if (index === null) unplaced.push(item)
    else placed.push({ item, index })
  }
  placed.sort((a, b) => a.index - b.index)
  return { sorted: [...placed.map((p) => p.item), ...unplaced], unplaced }
}
