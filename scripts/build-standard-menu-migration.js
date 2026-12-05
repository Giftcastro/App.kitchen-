#!/usr/bin/env node
/**
 * Builds supabase/migration_v22_standard_classics_menu.sql and
 * supabase/audit/v22_menu_preview.sql from the client's menu JSON.
 *
 *   node scripts/build-standard-menu-migration.js
 *
 * Every dish keeps its database id where one exists, so order history, reorder and saved
 * carts stay linked. Matching is by the ids below (from schema v1), then by name within the
 * category; anything else is added as a new dish. Dishes not in the JSON are switched off,
 * never deleted.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SOURCE = 'supabase/data/standard_classics_2026-11-19.json';
const menu = JSON.parse(fs.readFileSync(path.join(ROOT, SOURCE), 'utf8'));

// ---------------------------------------------------------------------------
// Categories: JSON name -> existing id (or a new id), shown name, hidden flag.
// "CHEFS MEAL OF THE DAY" is the Chef's Choice cycle (migration v21), not a Standard category.
// ---------------------------------------------------------------------------
const CATEGORIES = {
  'CIAO ITALY': { id: 'cat_ciao_italy' },
  'STIR FRY': { id: 'cat_stir_fry' },
  'POKE BOWL': { id: 'cat_poke_bowl' },
  WRAPS: { id: 'cat_wraps' },
  'HOT DOGS': { id: 'cat_hot_dogs', oldNames: ['HOT DOG SALOON'] },
  'BURGER BAR': { id: 'cat_burger_bar' },
  'SALAD BAR': { id: 'cat_salad_bar' },
  SANDWICHES: { id: 'cat_sandwiches' },
  'FITNESS MEALS': { id: 'cat_fitness_meals' },
  'VEGAN MEALS': { id: 'cat_vegan_meals' },
  SOUPS: { id: 'cat_soups', oldNames: ['HOMEMADE WINTER SOUPS'] },
  'RAMEN BOWLS': { id: 'cat_ramen_bowls' },
  'PORK SPECIALITIES': { id: 'cat_pork_specialities' },
  "CHEF'S SPECIALITIES": { id: 'cat_chefs_specialities' },
  // "Menu to follow": kept hidden, with no dishes, until the dishes are known.
  'FROM THE OCEAN': { id: 'cat_from_the_ocean', hidden: true, skipItems: true },
};
const SKIP_CATEGORIES = new Set(['CHEFS MEAL OF THE DAY']);

// ---------------------------------------------------------------------------
// Spelling fixes, applied to names, descriptions and ingredients.
// ---------------------------------------------------------------------------
const TEXT_FIXES = [
  [/\bParpardelle\b/g, 'Pappardelle'],
  [/\bHaloumi\b/g, 'Halloumi'],
  [/\bWater Thin\b/g, 'Wafer Thin'],
  [/\bArrabiata\b/g, 'Arrabbiata'],
  [/\bSundry Tomato\b/g, 'Sun-dried Tomato'],
  [/\bSundried Tomato\b/g, 'Sun-dried Tomato'],
  [/\bHumus\b/g, 'Hummus'],
  [/\bMarinaded\b/g, 'Marinated'],
  [/\bSavory\b/g, 'Savoury'],
  [/Brown Rice\|/g, 'Brown Rice |'],
];
const fix = (t) => TEXT_FIXES.reduce((s, [re, to]) => s.replace(re, to), t || '').trim();

// ---------------------------------------------------------------------------
// Dishes: "CATEGORY|JSON name" -> existing id (schema v1), or tags for a new dish.
//   inherit: a new dish takes the current tags of an existing one (same dish, other base).
//   tags:    tags for a new dish. Halaal is never assumed for a new dish: confirm it in Admin.
// ---------------------------------------------------------------------------
const DISHES = {
  'CIAO ITALY|Chicken Aglio e Olio Penne': { id: 'item_ci_01' },
  'CIAO ITALY|Chicken Napolitana Penne': { id: 'item_ci_05' },
  'CIAO ITALY|Chicken Alfredo Linguini Pasta': { id: 'item_ci_08' },
  'CIAO ITALY|Chicken Pesto Penne': { id: 'item_ci_13' },
  'CIAO ITALY|Spaghetti Meatballs': { id: 'item_ci_06' },
  'CIAO ITALY|Spaghetti Bolognaise': { id: 'item_ci_11' },
  'CIAO ITALY|Beef Lasagne': { id: 'item_ci_15' },
  'CIAO ITALY|Beef Tortellini Napolitana': { tags: [] },
  'CIAO ITALY|Beef Brisket Ragu with Parpardelle Pasta': { tags: [] },
  'CIAO ITALY|Macaroni, Cheese and Macon': { id: 'item_ci_16' },
  'CIAO ITALY|Creamy Lemon Prawn & Calamari Spaghetti': { id: 'item_ci_19' },
  'CIAO ITALY|Traditional Spaghetti Carbonara': { tags: [] },
  'CIAO ITALY|Traditional Alfredo Linguini': { tags: [] },
  'CIAO ITALY|Mafia Gnocchi': { id: 'item_ci_18' },
  'CIAO ITALY|Deboned Oxtail Risotto': { id: 'item_ci_09' },
  'CIAO ITALY|Porcini Mushroom Risotto (V)': { id: 'item_ci_10' },
  'CIAO ITALY|Spaghetti ala Courgette (V)': { id: 'item_ci_02' },
  'CIAO ITALY|Penne Arrabbiata (V)': { id: 'item_ci_03' },
  'CIAO ITALY|Roasted Vegetable Penne (V)': { id: 'item_ci_04' },
  'CIAO ITALY|Creamy Spinach and Feta Penne (V)': { id: 'item_ci_07' },
  'CIAO ITALY|Spinach & Ricotta Pasta Pockets with Sundried Tomato Sauce (V)': { tags: ['Vegetarian'] },
  'CIAO ITALY|Butternut Napolitana Ravioli (V)': { id: 'item_ci_14' },
  'CIAO ITALY|Aubergine & Courgette Lasagne (V)': { id: 'item_ci_17' },
  'CIAO ITALY|Spaghetti Cacio e Pepe Carbonara (V)': { id: 'item_ci_12' },

  'STIR FRY|Beef Stir-Fry (Noodles)': { id: 'item_sf_01' },
  'STIR FRY|Beef Stir-Fry (Rice)': { inherit: 'item_sf_01' },
  'STIR FRY|Chicken Stir-Fry (Noodles)': { id: 'item_sf_02' },
  'STIR FRY|Chicken Stir-Fry (Rice)': { inherit: 'item_sf_02' },
  'STIR FRY|Pork Stir-Fry (Noodles)': { tags: [] },
  'STIR FRY|Pork Stir-Fry (Rice)': { tags: [] },
  'STIR FRY|Vegetarian Stir-Fry (Noodles)': { id: 'item_sf_03' },
  'STIR FRY|Vegetarian Stir-Fry (Rice)': { inherit: 'item_sf_03' },

  'POKE BOWL|Salmon': { id: 'item_pb_01' },
  'POKE BOWL|Chicken Teriyaki': { id: 'item_pb_02' },
  'POKE BOWL|Tinned Tuna': { id: 'item_pb_03' },
  'POKE BOWL|High Protein': { id: 'item_pb_04' },
  'POKE BOWL|Mediterranean': { tags: ['Vegetarian'] },

  'WRAPS|Middle Eastern': { id: 'item_wr_01' },
  'WRAPS|Mexican Grilled Chicken': { id: 'item_wr_02' },
  'WRAPS|BBQ Beef': { id: 'item_wr_03' },
  'WRAPS|Salmon': { id: 'item_wr_04' },
  'WRAPS|Halloumi': { id: 'item_wr_05' },
  'WRAPS|Japanese BBQ Roast Pork': { tags: [] },
  'WRAPS|Sweet Chilli Chicken Wrap': { tags: [] },
  'WRAPS|Grilled Chicken Salad Wrap': { tags: [] },
  'WRAPS|Roasted Vegetable & Feta Wrap': { tags: ['Vegetarian'] },

  'HOT DOGS|Mexican Beef': { id: 'item_hd_01' },
  'HOT DOGS|Classic Beef': { id: 'item_hd_02' },
  'HOT DOGS|French Beef': { id: 'item_hd_03' },

  'BURGER BAR|Classic Burger - Beef': { id: 'item_bb_01' },
  'BURGER BAR|Classic Burger - Chicken': { tags: [] },
  'BURGER BAR|Classic Burger - Halloumi': { tags: ['Vegetarian'] },
  'BURGER BAR|Cheese Burger - Beef': { id: 'item_bb_02' },
  'BURGER BAR|Cheese Burger - Chicken': { tags: [] },
  'BURGER BAR|Cheese Burger - Halloumi': { tags: ['Vegetarian'] },

  'SALAD BAR|Tuna Salad': { id: 'item_sb_01' },
  'SALAD BAR|Roasted Butternut Salad': { id: 'item_sb_02' },
  'SALAD BAR|Grilled Chicken Salad': { id: 'item_sb_03' },
  'SALAD BAR|Grilled Haloumi Salad': { tags: ['Vegetarian'] },
  'SALAD BAR|Thai Beef Noodle Salad': { id: 'item_sb_04' },
  'SALAD BAR|Cajun Chicken & Brown Rice Salad': { id: 'item_sb_05' },
  'SALAD BAR|Roasted Vegetable and Couscous Salad': { id: 'item_sb_06' },
  'SALAD BAR|Chicken Greek Village Salad': { tags: [] },
  'SALAD BAR|Quinoa and Roasted Vegetable Salad': { tags: ['Vegetarian'] },
  'SALAD BAR|Fruit Salad': { tags: ['Vegetarian', 'Vegan', 'Gluten-Free'] },

  'SANDWICHES|Grilled Chicken': { id: 'item_sw_01' },
  'SANDWICHES|Egg Mayonnaise': { id: 'item_sw_02' },
  'SANDWICHES|Roast Beef': { id: 'item_sw_03' },
  'SANDWICHES|Napoli': { id: 'item_sw_04' },
  'SANDWICHES|Water Thin Chicken Roll': { id: 'item_sw_05' },
  'SANDWICHES|Goat Cheese': { id: 'item_sw_06' },
  'SANDWICHES|Middle Eastern': { id: 'item_sw_07' },
  'SANDWICHES|Ham & Cheese': { tags: [] },
  'SANDWICHES|Ham & Cheese Omelette': { tags: [] },
  'SANDWICHES|Chicken Mayonnaise': { id: 'item_sw_09' },
  'SANDWICHES|Macon, Egg, Cheese & Tomato': { id: 'item_sw_10' },
  'SANDWICHES|Macon, Cheese & Tomato': { id: 'item_sw_11' },
  'SANDWICHES|Cheese & Tomato': { id: 'item_sw_12' },
  'SANDWICHES|Bacon, Egg, Cheese & Tomato': { tags: [] },
  'SANDWICHES|Bacon, Cheese & Tomato': { tags: [] },

  'FITNESS MEALS|Grilled Chicken Fillet | Sweet Potato | Broccoli': { id: 'item_fm_01' },
  'FITNESS MEALS|Grilled Chicken Fillet | Brown Rice| Broccoli': { id: 'item_fm_02' },
  'FITNESS MEALS|Grilled Chicken Fillet | Seasonal Vegetables | Broccoli': { id: 'item_fm_03' },
  'FITNESS MEALS|Grilled Beef Fillet | Sweet Potato | Broccoli': { id: 'item_fm_04' },
  'FITNESS MEALS|Grilled Beef Fillet | Brown Rice| Broccoli': { id: 'item_fm_05' },
  'FITNESS MEALS|Grilled Beef Fillet | Seasonal Vegetables | Broccoli': { id: 'item_fm_06' },

  'VEGAN MEALS|SALAD - Roasted Butternut': { id: 'item_vm_01' },
  'VEGAN MEALS|SALAD - Vegetable and Couscous Salad': { id: 'item_vm_02' },
  'VEGAN MEALS|SALAD - Green Salad': { id: 'item_vm_03' },
  'VEGAN MEALS|SALAD - Potato Salad tossed in a Vinaigrette dressing': { id: 'item_vm_04' },
  'VEGAN MEALS|PASTA - Spaghetti ala Courgette': { id: 'item_vm_05' },
  'VEGAN MEALS|PASTA - Penne Arrabiata': { id: 'item_vm_06' },
  'VEGAN MEALS|PASTA - Roasted Vegetable Penne': { id: 'item_vm_07' },
  'VEGAN MEALS|PASTA - Butternut Napolitana Ravioli': { id: 'item_vm_08' },
  'VEGAN MEALS|PASTA - Aubergine and Courgette Lasagne': { id: 'item_vm_09' },
  'VEGAN MEALS|STIR-FRY - Vegetarian Stir-Fry': { id: 'item_vm_10' },
  'VEGAN MEALS|POKE BOWL - Mediterranean': { id: 'item_vm_11' },
  'VEGAN MEALS|SANDWICH - Mediterranean': { id: 'item_vm_12' },
  'VEGAN MEALS|SANDWICH - Humus & Roasted Vegetable': { id: 'item_vm_13' },

  'SOUPS|Ginger & Honey Butternut Soup': { id: 'item_sp_01' },
  'SOUPS|Pea, Tomato & Lentil Soup': { id: 'item_sp_02' },
  'SOUPS|Barley and Vegetable Soup': { id: 'item_sp_03' },

  'RAMEN BOWLS|Pulled Chicken': { id: 'item_rb_01' },
  'RAMEN BOWLS|Slow Cooked Brisket': { id: 'item_rb_02' },
  'RAMEN BOWLS|Tofu and Vegetable': { id: 'item_rb_03' },
  'RAMEN BOWLS|Roasted Pork Belly': { tags: [] },

  'PORK SPECIALITIES|Slow Cooked Pork Belly': { tags: [] },
  'PORK SPECIALITIES|Pork Bangers & Mash': { tags: [] },
  'PORK SPECIALITIES|Sweet & Sour Pork': { tags: [] },
  'PORK SPECIALITIES|Flame Grilled Pork Rashers': { tags: [] },

  "CHEF'S SPECIALITIES|Slow Cooked Beef Brisket Bourguignon": { tags: [] },
  "CHEF'S SPECIALITIES|Sweet Basil Chicken & Sweet Potato Mash": { tags: [] },
};

// ---------------------------------------------------------------------------
// Descriptions written for dishes that had none (or only a word or two). The ingredients,
// where given, are kept separately, so the two never repeat each other.
// ---------------------------------------------------------------------------
const LOW_GI = ' Served in a Low-GI wrap.';
const BREAD = ' Choose your bread (seeded, sourdough, panini, mini baguette, focaccia or pita) under special instructions.';
const DESCRIPTIONS = {
  'POKE BOWL|Salmon': 'A light, luxurious bowl of smoked salmon and cream cheese, finished with capers and fresh herbs.',
  'POKE BOWL|Chicken Teriyaki': 'Sticky teriyaki chicken over Japanese rice with crunchy vegetables, edamame and a boiled egg.',
  'POKE BOWL|Tinned Tuna': 'A fresh, protein-packed tuna bowl on Japanese rice with crisp vegetables and a creamy soy dressing.',
  'POKE BOWL|High Protein': 'Grilled chicken breast, egg and greens for a lean, filling bowl. Add beans or lentils under special instructions.',
  'POKE BOWL|Mediterranean': 'Hummus, chickpeas and roasted aubergine with tahini and pita, inspired by the Mediterranean.',

  'WRAPS|Middle Eastern': 'Chicken with hummus, tahini and lentils, lifted with fresh herbs.' + LOW_GI,
  'WRAPS|Mexican Grilled Chicken': 'Grilled chicken with spicy beans and a honey mustard aioli.' + LOW_GI,
  'WRAPS|BBQ Beef': 'Smoky BBQ beef strips with roasted sweet potato and garlic aioli. Add gherkins or coleslaw under special instructions.' + LOW_GI,
  'WRAPS|Salmon': 'Smoked salmon and cream cheese with capers and a herb salad.' + LOW_GI,
  'WRAPS|Halloumi': 'Grilled halloumi with roasted vegetables and spicy beans.' + LOW_GI,
  'WRAPS|Japanese BBQ Roast Pork': 'Japanese-style BBQ roast pork with Asian slaw and roasted sweet potato.' + LOW_GI,
  'WRAPS|Sweet Chilli Chicken Wrap': 'Sweet chilli chicken with crunchy coleslaw and fresh salad.' + LOW_GI,
  'WRAPS|Grilled Chicken Salad Wrap': 'Grilled chicken with cheddar and crisp salad greens.' + LOW_GI,
  'WRAPS|Roasted Vegetable & Feta Wrap': 'Roasted vegetables and peppers with feta and hummus.' + LOW_GI,

  'HOT DOGS|Mexican Beef': 'A beef chorizo hot dog with Mexican salsa, chimichurri and melted cheese.',
  'HOT DOGS|Classic Beef': 'The classic beef hot dog with fried onions, honey mustard aioli and tomato sauce.',
  'HOT DOGS|French Beef': 'A beef hot dog in a baguette with mustard, aioli and homemade pickled gherkins.',

  'BURGER BAR|Classic Burger - Beef': 'A 150g beef patty with our special aioli sauce and fresh toppings.',
  'BURGER BAR|Classic Burger - Chicken': 'A 150g grilled chicken fillet with our special aioli sauce and fresh toppings.',
  'BURGER BAR|Classic Burger - Halloumi': 'Grilled halloumi with our special aioli sauce and fresh toppings.',
  'BURGER BAR|Cheese Burger - Beef': 'A 150g beef patty under melted cheese, with our special aioli sauce.',
  'BURGER BAR|Cheese Burger - Chicken': 'A 150g grilled chicken fillet under melted cheese, with our special aioli sauce.',
  'BURGER BAR|Cheese Burger - Halloumi': 'Grilled halloumi under melted cheese, with our special aioli sauce.',

  'SALAD BAR|Tuna Salad': 'A Niçoise-style tuna salad with baby potatoes, green beans, olives and boiled egg.',
  'SALAD BAR|Roasted Butternut Salad': 'Roasted butternut and feta on rocket with toasted cashews and a maple dressing.',
  'SALAD BAR|Grilled Chicken Salad': 'Grilled chicken on a crunchy cabbage salad with feta, chickpeas and a creamy dressing.',
  'SALAD BAR|Grilled Haloumi Salad': 'Grilled halloumi on a crunchy cabbage salad with feta, chickpeas and a creamy dressing.',
  'SALAD BAR|Thai Beef Noodle Salad': 'Pan-fried marinated beef with rice noodles, fresh herbs and a sweet soy ginger dressing.',
  'SALAD BAR|Cajun Chicken & Brown Rice Salad': 'Cajun-spiced chicken with brown rice, white beans and a zesty parsley lemon dressing.',
  'SALAD BAR|Roasted Vegetable and Couscous Salad': 'Roasted seasonal vegetables on wholewheat couscous with Robiola cheese and an orange honey balsamic dressing.',
  'SALAD BAR|Chicken Greek Village Salad': 'Grilled chicken on a classic Greek village salad with crispy pita and a lemon and olive oil dressing.',
  'SALAD BAR|Quinoa and Roasted Vegetable Salad': 'White and black quinoa with roasted vegetables and peppers in a French dressing.',
  'SALAD BAR|Fruit Salad': 'Freshly cut seasonal fruit.',

  'SANDWICHES|Grilled Chicken': 'Grilled chicken with honey mustard aioli and crisp salad.' + BREAD,
  'SANDWICHES|Egg Mayonnaise': 'Creamy egg mayonnaise with gherkins and roasted peppers.' + BREAD,
  'SANDWICHES|Roast Beef': 'Roast beef with roasted garlic aioli, tomato jam and rocket.' + BREAD,
  'SANDWICHES|Napoli': 'Napoli salami with sweet provolone and marinated grilled vegetables.' + BREAD,
  'SANDWICHES|Water Thin Chicken Roll': 'Wafer-thin chicken roll with sun-dried tomato and salad. Add aioli or cheddar under special instructions.' + BREAD,
  'SANDWICHES|Goat Cheese': 'Goat cheese with tomato, cucumber and parsley pesto.' + BREAD,
  'SANDWICHES|Middle Eastern': 'Chicken with tahini butter, hummus and grilled vegetables.' + BREAD,
  'SANDWICHES|Ham & Cheese': 'Country ham and cheddar with mustard aioli.' + BREAD,
  'SANDWICHES|Ham & Cheese Omelette': 'A ham and cheese omelette with aioli and tomato.' + BREAD,
  'SANDWICHES|Chicken Mayonnaise': 'Classic creamy chicken mayonnaise.' + BREAD,
  'SANDWICHES|Macon, Egg, Cheese & Tomato': 'Macon, egg, cheese and tomato.' + BREAD,
  'SANDWICHES|Macon, Cheese & Tomato': 'Macon, cheese and tomato.' + BREAD,
  'SANDWICHES|Cheese & Tomato': 'Cheese and tomato, simply done.' + BREAD,
  'SANDWICHES|Bacon, Egg, Cheese & Tomato': 'Bacon, egg, cheese and tomato.' + BREAD,
  'SANDWICHES|Bacon, Cheese & Tomato': 'Bacon, cheese and tomato.' + BREAD,

  'FITNESS MEALS|Grilled Chicken Fillet | Sweet Potato | Broccoli': 'Lean grilled chicken fillet with sweet potato and steamed broccoli.',
  'FITNESS MEALS|Grilled Chicken Fillet | Brown Rice| Broccoli': 'Lean grilled chicken fillet with brown rice and steamed broccoli.',
  'FITNESS MEALS|Grilled Chicken Fillet | Seasonal Vegetables | Broccoli': 'Lean grilled chicken fillet with seasonal vegetables and steamed broccoli.',
  'FITNESS MEALS|Grilled Beef Fillet | Sweet Potato | Broccoli': 'Grilled beef fillet with sweet potato and steamed broccoli.',
  'FITNESS MEALS|Grilled Beef Fillet | Brown Rice| Broccoli': 'Grilled beef fillet with brown rice and steamed broccoli.',
  'FITNESS MEALS|Grilled Beef Fillet | Seasonal Vegetables | Broccoli': 'Grilled beef fillet with seasonal vegetables and steamed broccoli.',

  'VEGAN MEALS|SALAD - Roasted Butternut': 'Roasted butternut on rocket with sun-dried tomato, toasted cashews and a maple dressing.',
  'VEGAN MEALS|SALAD - Vegetable and Couscous Salad': 'Roasted seasonal vegetables on wholewheat couscous with an orange balsamic dressing.',
  'VEGAN MEALS|SALAD - Green Salad': 'A fresh, crisp green salad.',
  'VEGAN MEALS|POKE BOWL - Mediterranean': 'Hummus and chickpeas with fresh vegetables, tahini and pita.',
  'VEGAN MEALS|SANDWICH - Mediterranean': 'Tomato, basil, cucumber and roasted peppers.' + BREAD,
  'VEGAN MEALS|SANDWICH - Humus & Roasted Vegetable': 'Hummus with roasted vegetables and cherry tomato.' + BREAD,

  'SOUPS|Ginger & Honey Butternut Soup': 'Velvety butternut soup with a warming touch of ginger and honey.',
  'SOUPS|Pea, Tomato & Lentil Soup': 'A hearty soup of peas, tomato and lentils.',
  'SOUPS|Barley and Vegetable Soup': 'A wholesome barley and vegetable soup.',

  'RAMEN BOWLS|Pulled Chicken': 'Pulled chicken and noodles in a chicken broth, with chilli oil on the side.',
  'RAMEN BOWLS|Slow Cooked Brisket': 'Slow-cooked brisket and noodles in a rich marrow bone broth, with chilli oil on the side.',
  'RAMEN BOWLS|Tofu and Vegetable': 'Tofu, vegetables and noodles in a vegetable broth, with chilli oil on the side.',
  'RAMEN BOWLS|Roasted Pork Belly': 'Roasted pork belly and noodles in broth, with chilli oil on the side.',

  'PORK SPECIALITIES|Slow Cooked Pork Belly': 'Slow-cooked pork belly on sweet potato mash with a light Asian sauce.',
  'PORK SPECIALITIES|Pork Bangers & Mash': 'Three pork sausages on wholegrain mustard mash with onion gravy.',
  'PORK SPECIALITIES|Sweet & Sour Pork': 'Crispy sweet and sour pork with vegetables and jasmine rice.',
  'PORK SPECIALITIES|Flame Grilled Pork Rashers': 'Cajun-rubbed, flame-grilled pork rashers with roasted potato wedges.',

  "CHEF'S SPECIALITIES|Sweet Basil Chicken & Sweet Potato Mash": 'Chicken strips marinated in sweet basil, garlic, chilli and soy, on sweet potato mash.',
};

// Pork in a dish means it is never tagged Halaal. Macon (beef or mutton) and beef chorizo are not pork.
const PORK = /\b(pork|bacon|ham|salami|guanciale|prosciutto)\b/i;

// ---------------------------------------------------------------------------
const q = (s) => (s == null ? 'NULL' : `'${String(s).replace(/'/g, "''")}'`);
const arr = (a) => (a == null ? 'NULL' : `ARRAY[${a.map(q).join(', ')}]::TEXT[]`);
const num = (n) => (n == null ? 'NULL' : Number(n).toFixed(2));

const categoryRows = [];
const dishRows = [];
const problems = [];
let catOrder = 0;

for (const cat of menu.menu) {
  if (SKIP_CATEGORIES.has(cat.category)) continue;
  const cfg = CATEGORIES[cat.category];
  if (!cfg) {
    problems.push(`No category mapping for "${cat.category}"`);
    continue;
  }
  catOrder += 1;
  const addOns = (cat.extras || []).map((e) => ({ name: fix(e.name), price: Number(e.price) }));
  categoryRows.push({
    key: cat.category,
    id: cfg.id,
    name: cat.category,
    oldNames: cfg.oldNames || [],
    order: catOrder,
    hidden: !!cfg.hidden,
    addOns,
  });
  if (cfg.skipItems) continue;

  for (const item of cat.items) {
    const key = `${cat.category}|${item.name}`;
    const map = DISHES[key];
    if (!map) {
      problems.push(`No dish mapping for "${key}"`);
      continue;
    }
    const name = fix(item.name);
    const given = fix(item.description);
    const written = DESCRIPTIONS[key];
    // Client descriptions are kept unless one was written to replace a single-word one.
    const description = written && (!given || given.split(' ').length <= 4) ? written : given || written || '';
    if (!description) problems.push(`No description for "${key}"`);
    const ingredients = (item.ingredients || []).map(fix).join(', ');
    if (description && ingredients && description.toLowerCase() === ingredients.toLowerCase()) {
      problems.push(`Description repeats ingredients for "${key}"`);
    }
    const standard = item.prices.standard ?? item.prices.regular;
    const large = cat.has_sizes ? item.prices.large ?? null : null;

    const text = `${name} ${description} ${ingredients}`;
    const add = [];
    if (/\(V\)/.test(item.name) || /^VEGAN MEALS$/.test(cat.category)) add.push('Vegetarian');
    if (cat.category === 'VEGAN MEALS') add.push('Vegan');
    const remove = PORK.test(text) ? ['Halaal'] : [];
    if (remove.length && (map.tags || []).includes('Halaal')) problems.push(`Halaal set on pork dish "${key}"`);

    dishRows.push({
      key,
      catKey: cat.category,
      seedId: map.id || null,
      inherit: map.inherit || null,
      newTags: map.id || map.inherit ? null : map.tags || [],
      name,
      description,
      ingredients,
      standard,
      large,
      add,
      remove,
    });
  }
}

const unusedMappings = Object.keys(DISHES).filter((k) => !dishRows.some((d) => d.key === k));
unusedMappings.forEach((k) => problems.push(`Mapping not used: "${k}"`));
if (problems.length) {
  console.error('Cannot build the menu migration:\n - ' + problems.join('\n - '));
  process.exit(1);
}

// ---------------------------------------------------------------------------
// SQL shared by the migration and the preview: temp tables with the new menu, then matching.
// ---------------------------------------------------------------------------
const setupSql = `-- The new menu, as data.
CREATE TEMP TABLE v22_categories (
  key TEXT PRIMARY KEY, id TEXT NOT NULL, name TEXT NOT NULL, old_names TEXT[] NOT NULL,
  display_order INT NOT NULL, hidden BOOLEAN NOT NULL, add_ons JSONB NOT NULL, resolved_id TEXT
) ON COMMIT DROP;
INSERT INTO v22_categories (key, id, name, old_names, display_order, hidden, add_ons) VALUES
${categoryRows
  .map((c) => `  (${q(c.key)}, ${q(c.id)}, ${q(c.name)}, ${arr(c.oldNames)}, ${c.order}, ${c.hidden}, ${q(JSON.stringify(c.addOns))}::JSONB)`)
  .join(',\n')};

CREATE TEMP TABLE v22_dishes (
  key TEXT PRIMARY KEY, cat_key TEXT NOT NULL, seed_id TEXT, inherit_id TEXT, new_tags TEXT[],
  name TEXT NOT NULL, description TEXT NOT NULL, ingredients TEXT NOT NULL,
  price_regular NUMERIC(10,2) NOT NULL, price_large NUMERIC(10,2),
  add_tags TEXT[] NOT NULL, remove_tags TEXT[] NOT NULL, resolved_id TEXT, matched_by TEXT
) ON COMMIT DROP;
INSERT INTO v22_dishes (key, cat_key, seed_id, inherit_id, new_tags, name, description, ingredients, price_regular, price_large, add_tags, remove_tags) VALUES
${dishRows
  .map(
    (d) =>
      `  (${q(d.key)}, ${q(d.catKey)}, ${q(d.seedId)}, ${q(d.inherit)}, ${arr(d.newTags)}, ${q(d.name)}, ${q(d.description)}, ${q(d.ingredients)}, ${num(d.standard)}, ${num(d.large)}, ${arr(d.add)}, ${arr(d.remove)})`
  )
  .join(',\n')};

-- Categories: by id, else by name (current or former), else new.
UPDATE v22_categories c SET resolved_id = m.id
FROM public.menu_categories m WHERE m.id = c.id;
UPDATE v22_categories c SET resolved_id = (
  SELECT m.id FROM public.menu_categories m
  WHERE m.menu_type = 'standard'
    AND LOWER(REGEXP_REPLACE(m.name, '[^a-zA-Z0-9]', '', 'g')) IN (
      SELECT LOWER(REGEXP_REPLACE(n, '[^a-zA-Z0-9]', '', 'g')) FROM UNNEST(c.old_names || c.name) n)
  ORDER BY m.id LIMIT 1)
WHERE c.resolved_id IS NULL;

-- Dishes: by schema v1 id, else by name in the same category, else new.
UPDATE v22_dishes d SET resolved_id = m.id, matched_by = 'id'
FROM public.menu_items m WHERE m.id = d.seed_id;
UPDATE v22_dishes d SET resolved_id = (
  SELECT m.id FROM public.menu_items m, v22_categories c
  WHERE c.key = d.cat_key AND m.category_id = c.resolved_id AND m.menu_type = 'standard'
    AND LOWER(REGEXP_REPLACE(m.name, '[^a-zA-Z0-9]', '', 'g')) = LOWER(REGEXP_REPLACE(d.name, '[^a-zA-Z0-9]', '', 'g'))
    AND m.id NOT IN (SELECT resolved_id FROM v22_dishes WHERE resolved_id IS NOT NULL)
  ORDER BY m.id LIMIT 1), matched_by = 'name'
WHERE d.resolved_id IS NULL;
UPDATE v22_dishes SET matched_by = 'new' WHERE resolved_id IS NULL;
`;

const header = (title) => `-- ${title}
-- GENERATED by scripts/build-standard-menu-migration.js from ${SOURCE}. Do not edit by hand:
-- change the JSON or the script and run it again.
`;

const migration = `${header("YKC V22: the Standard Classics menu of 19 Nov 2026.")}--
-- Requires v21 (dietary tag list). Safe to run more than once. Run the whole file at once, as postgres.
-- Run supabase/audit/v22_menu_preview.sql first: it shows every change without making any.
--
-- What it does:
-- 1. Categories renamed and ordered as on the new menu; extras become each category's add-ons.
--    New: Pork Specialities, Chef's Specialities, From the Ocean (hidden until it has dishes).
--    Sides & Sauces is hidden: its items are now add-ons in each category.
-- 2. Every dish keeps its id where it exists, so order history, reorder and saved carts stay
--    linked. Names, descriptions, ingredients and prices follow the new menu; description and
--    ingredients are now different texts (they were identical before).
-- 3. New dishes are added. Dishes not on the new menu are switched off, not deleted.
-- 4. Dietary tags: existing tags kept; (V) dishes get Vegetarian, Vegan Meals get Vegan and
--    Vegetarian; Halaal is removed from any dish with pork, bacon, ham or salami. New dishes
--    are never tagged Halaal automatically: confirm them in Admin > Menu.
-- Orders already placed keep their own names and prices.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.dietary_tags') IS NULL THEN
    RAISE EXCEPTION 'Run migration_v21_modular_chefs_cycle.sql before this file';
  END IF;
END$$;

-- Tags used below must be in the list (v21 refuses unknown tags).
INSERT INTO public.dietary_tags (name, display_order)
SELECT t, 50 FROM UNNEST(ARRAY['Halaal', 'Vegetarian', 'Vegan', 'Gluten-Free']) t
WHERE NOT EXISTS (SELECT 1 FROM public.dietary_tags d WHERE LOWER(d.name) = LOWER(t));

${setupSql}
-- 1. Categories
UPDATE public.menu_categories m
SET name = c.name, display_order = c.display_order, is_active = NOT c.hidden, add_ons = c.add_ons, updated_at = NOW()
FROM v22_categories c WHERE m.id = c.resolved_id;

INSERT INTO public.menu_categories (id, name, slug, menu_type, display_order, is_active, add_ons)
SELECT c.id, c.name, LOWER(REGEXP_REPLACE(REGEXP_REPLACE(c.name, '''', '', 'g'), '[^a-zA-Z0-9]+', '-', 'g')),
       'standard', c.display_order, NOT c.hidden, c.add_ons
FROM v22_categories c WHERE c.resolved_id IS NULL
ON CONFLICT (id) DO NOTHING;
UPDATE v22_categories SET resolved_id = id WHERE resolved_id IS NULL;

-- Standard categories not on the new menu (Sides & Sauces) are hidden.
UPDATE public.menu_categories SET is_active = FALSE, updated_at = NOW()
WHERE menu_type = 'standard' AND is_active AND id NOT IN (SELECT resolved_id FROM v22_categories);

-- 2. Existing dishes
UPDATE public.menu_items m
SET category_id = c.resolved_id,
    name = d.name,
    description = d.description,
    ingredients = d.ingredients,
    price_regular = d.price_regular,
    price_large = d.price_large,
    menu_type = 'standard',
    is_available = TRUE,
    dietary_tags = (
      SELECT COALESCE(ARRAY_AGG(DISTINCT t ORDER BY t), '{}')
      FROM UNNEST(COALESCE(m.dietary_tags, '{}') || d.add_tags) t
      WHERE t <> ALL (d.remove_tags)
    ),
    updated_at = NOW()
FROM v22_dishes d, v22_categories c
WHERE m.id = d.resolved_id AND c.key = d.cat_key;

-- 3. New dishes
INSERT INTO public.menu_items (category_id, name, description, ingredients, price_regular, price_large, menu_type, is_available, dietary_tags)
SELECT c.resolved_id, d.name, d.description, d.ingredients, d.price_regular, d.price_large, 'standard', TRUE,
       (SELECT COALESCE(ARRAY_AGG(DISTINCT t ORDER BY t), '{}')
        FROM UNNEST(COALESCE(d.new_tags, (SELECT p.dietary_tags FROM public.menu_items p WHERE p.id = d.inherit_id), '{}') || d.add_tags) t
        WHERE t <> ALL (d.remove_tags))
FROM v22_dishes d JOIN v22_categories c ON c.key = d.cat_key
WHERE d.resolved_id IS NULL;

-- 4. Standard dishes not on the new menu are switched off.
UPDATE public.menu_items SET is_available = FALSE, updated_at = NOW()
WHERE menu_type = 'standard' AND is_available
  AND id NOT IN (SELECT resolved_id FROM v22_dishes WHERE resolved_id IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM v22_dishes d JOIN v22_categories c ON c.key = d.cat_key
                  WHERE d.resolved_id IS NULL AND menu_items.category_id = c.resolved_id
                    AND LOWER(menu_items.name) = LOWER(d.name));

INSERT INTO public.applied_migrations (version, notes)
VALUES ('v22_standard_classics_menu', 'Standard Classics menu of 19 Nov 2026: prices, names, descriptions, add-ons, new categories')
ON CONFLICT (version) DO NOTHING;

COMMIT;

-- Check afterwards:
--   SELECT c.display_order, c.name, c.is_active, COUNT(i.*) FILTER (WHERE i.is_available) AS on_menu
--   FROM public.menu_categories c LEFT JOIN public.menu_items i ON i.category_id = c.id
--   WHERE c.menu_type = 'standard' GROUP BY 1, 2, 3 ORDER BY 1;
--   SELECT name FROM public.menu_items WHERE menu_type = 'standard' AND description = ingredients AND description <> '';  -- expect none
`;

const preview = `${header('v22 menu preview. READ ONLY: shows what migration v22 will change. Nothing is saved.')}
BEGIN;
${setupSql}
-- A. Categories: matched (with old name) or new.
SELECT c.display_order, c.name AS new_name, m.name AS current_name,
       CASE WHEN c.resolved_id IS NULL THEN 'NEW' WHEN c.hidden THEN 'HIDDEN' ELSE 'UPDATE' END AS action,
       jsonb_array_length(c.add_ons) AS add_ons
FROM v22_categories c LEFT JOIN public.menu_categories m ON m.id = c.resolved_id ORDER BY 1;

-- B. Dishes kept (same id): name and price changes. matched_by 'name' means the schema v1 id
--    was not found and a same-named dish in the category was used instead: check these.
SELECT d.cat_key, m.id, d.matched_by, m.name AS current_name, d.name AS new_name,
       m.price_regular AS was, d.price_regular AS now, m.price_large AS was_large, d.price_large AS now_large
FROM v22_dishes d JOIN public.menu_items m ON m.id = d.resolved_id ORDER BY d.cat_key, d.name;

-- C. New dishes.
SELECT cat_key, name, price_regular, price_large FROM v22_dishes WHERE resolved_id IS NULL ORDER BY cat_key, name;

-- D. Dishes that will be switched off (not on the new menu).
SELECT c.name AS category, m.id, m.name, m.is_available AS on_menu_now
FROM public.menu_items m LEFT JOIN public.menu_categories c ON c.id = m.category_id
WHERE m.menu_type = 'standard' AND m.is_available
  AND m.id NOT IN (SELECT resolved_id FROM v22_dishes WHERE resolved_id IS NOT NULL)
ORDER BY 1, 3;

-- E. Halaal removed because the dish contains pork.
SELECT d.name, m.dietary_tags FROM v22_dishes d JOIN public.menu_items m ON m.id = d.resolved_id
WHERE 'Halaal' = ANY (d.remove_tags) AND 'Halaal' = ANY (m.dietary_tags);

ROLLBACK;
`;

fs.writeFileSync(path.join(ROOT, 'supabase/migration_v22_standard_classics_menu.sql'), migration);
fs.writeFileSync(path.join(ROOT, 'supabase/audit/v22_menu_preview.sql'), preview);
const newCount = dishRows.filter((d) => !d.seedId).length;
console.log(
  `Wrote v22: ${categoryRows.length} categories, ${dishRows.length} dishes (${dishRows.length - newCount} existing ids, ${newCount} new).`
);
