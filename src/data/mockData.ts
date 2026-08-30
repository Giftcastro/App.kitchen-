import {
  CompanyDomain,
  MenuCategory,
  MenuItem,
  UserProfile,
  DropoffFloor,
  OrderHistoryItem,
  CycleWeekConfig,
  CorporateAccount,
  CycleWeekPlan,
  DietaryTag,
} from '../types';

export const WHITELISTED_COMPANY_DOMAINS: CompanyDomain[] = [
  {
    id: 'comp_intellect',
    domain: 'intellectdesign.com',
    companyName: 'Intellect Design Arena',
    locationName: 'Intellect Design • Sandhurst Building 1',
    buildingName: '11 Alice Lane, Sandhurst, Building 1',
    deliveryFloor: 'Floor 3 (Reception Pantry)',
    distanceKm: 8.0,
    isActive: true,
  },
  {
    id: 'comp_intellect_za',
    domain: 'intellectdesign.co.za',
    companyName: 'Intellect Design Arena',
    locationName: 'Intellect Design • Sandhurst Building 1',
    buildingName: '11 Alice Lane, Sandhurst, Building 1',
    deliveryFloor: 'Floor 3 (Reception Pantry)',
    distanceKm: 8.0,
    isActive: true,
  },
];

export const INITIAL_CORPORATE_ACCOUNTS: CorporateAccount[] = [
  {
    id: 'corp_01',
    companyName: 'Intellect Design Arena',
    domains: ['intellectdesign.com', 'intellectdesign.co.za'],
    activeUsersCount: 142,
    locations: [
      '11 Alice Lane, Sandhurst, Building 1, Floor 3 (Reception Pantry)',
      '11 Alice Lane, Sandhurst, Building 1, Floor 4 (Engineering)',
      '11 Alice Lane, Sandhurst, Building 1, Floor 5 (Operations)',
    ],
    distanceKm: 8.0,
    createdAt: '2026-01-15T08:00:00Z',
  },
  {
    id: 'corp_02',
    companyName: 'Sandton Tech Hub',
    domains: ['sandtontech.co.za'],
    activeUsersCount: 88,
    locations: [
      '135 West Street, Sandown, Level 2 Pantry',
      '135 West Street, Sandown, Executive Boardroom Staging',
    ],
    distanceKm: 18.5,
    createdAt: '2026-03-10T08:00:00Z',
  },
];

export const DELIVERY_FEE_TIERS = [
  { minKm: 0, maxKm: 15.0, feeZar: 100.0, label: '0 – 15 km (R100)' },
  { minKm: 15.01, maxKm: 20.0, feeZar: 140.0, label: '15.01 – 20 km (R140)' },
  { minKm: 20.01, maxKm: 30.0, feeZar: 200.0, label: '20.01 – 30 km (R200)' },
  { minKm: 30.01, maxKm: 50.0, feeZar: 350.0, label: '30.01 – 50 km (R350)' },
];

export function getDeliveryFeeForDistance(distanceKm: number = 8.0): number {
  if (distanceKm <= 15.0) return 100.0;
  if (distanceKm <= 20.0) return 140.0;
  if (distanceKm <= 30.0) return 200.0;
  if (distanceKm <= 50.0) return 350.0;
  return 350.0;
}

export const INITIAL_CYCLE_WEEKS: CycleWeekConfig[] = [
  {
    weekNumber: 1,
    title: 'Heritage & Hearth Classics',
    description: 'BBQ Quarter Chicken, Durban Curries, and Shish Kebabs.',
    mealCount: 25,
    status: 'active_now',
  },
  {
    weekNumber: 2,
    title: 'Coastal Harvest & Slow Roasts',
    description: 'Thai Green Curries, Lasagne, and Overnight Slow-Cooked Brisket.',
    mealCount: 25,
    status: 'scheduled_next',
  },
  {
    weekNumber: 3,
    title: 'Cape Malay & Mediterranean Spice',
    description: 'Chicken Schnitzels, Beef Stew with Samp, and Palak Paneer.',
    mealCount: 25,
    status: 'inactive',
  },
  {
    weekNumber: 4,
    title: 'Artisan Hearth & Global Comfort',
    description: 'Chilli con Carne Wraps, Butter Chicken, and Beef Prego Rolls.',
    mealCount: 25,
    status: 'inactive',
  },
  {
    weekNumber: 5,
    title: 'Pan-Asian Fusion & Wok Bowls',
    description: 'Beef Goulash, Japanese Beef Curry, and Boerewors Rolls.',
    mealCount: 25,
    status: 'inactive',
  },
  {
    weekNumber: 6,
    title: 'Highveld Comfort & Braai Essence',
    description: 'Vietnamese Lemon Grass Noodles, Beef Bourguignon, and Cottage Pie.',
    mealCount: 25,
    status: 'inactive',
  },
  {
    weekNumber: 7,
    title: 'Mediterranean Sun & Tuscan Pastas',
    description: 'Beef Boerewors with Pap, Souvlaki Wraps, and Tandoori Chicken.',
    mealCount: 25,
    status: 'inactive',
  },
  {
    weekNumber: 8,
    title: "Executive Chef's Grand Showcase",
    description: 'Roast Chicken with Gravy, Beef Stew, and Chicken Schnitzel.',
    mealCount: 25,
    status: 'inactive',
  },
];

export const DROPOFF_FLOORS: DropoffFloor[] = [
  {
    id: 'fl_03',
    label: 'Floor 3 (Reception Pantry)',
    description: 'Main corporate pantry drop-off & heated staging shelf',
    isDefault: true,
  },
  {
    id: 'fl_04',
    label: 'Floor 4 (Product & Engineering)',
    description: 'Engineering break room & snack station',
  },
  {
    id: 'fl_05',
    label: 'Floor 5 (Operations & Sales)',
    description: 'West wing pantry counter',
  },
  {
    id: 'fl_06',
    label: 'Floor 6 (Executive Boardroom & Suites)',
    description: 'Executive pantry & meeting room staging',
  },
  {
    id: 'fl_ground',
    label: 'Ground Floor Concierge Desk',
    description: 'Building 1 main security & reception delivery hub',
  },
];

export const MOCK_USER_PROFILE: UserProfile = {
  id: 'usr_mock_001',
  email: 'alex.vanderberg@intellectdesign.com',
  fullName: 'Alex Van Der Berg',
  phoneNumber: '+27 82 555 0192',
  role: 'admin', // Default to Admin for comprehensive access & demo switching
  companyId: 'comp_intellect',
  companyName: 'Intellect Design Arena',
  locationName: 'Intellect Design • Sandhurst Building 1',
  buildingName: '11 Alice Lane, Sandhurst, Building 1',
  deliveryFloor: 'Floor 3 (Reception Pantry)',
  createdAt: '2026-08-01T08:00:00Z',
};

// ============================================================================
// 8-WEEK CYCLE MENU DATA
// ============================================================================
export const EIGHT_WEEK_CYCLE_DATA: CycleWeekPlan[] = [
  {
    week: 1,
    days: [
      {
        day: 'Monday',
        main_meal: 'Quarter Chicken basted in our home made BBQ sauce served with Middle Eastern Potato Wedges and Ginger infused Carrots and Broccoli',
        vegetarian_meal: 'Lentils, Baby Marrow and Cauliflower Fritters served with Mash Potato and Tomato Chantey',
        healthy_meal: 'Saucy BBQ Chicken Fillet Strips on Bulgur Wheat, Vegetables and Herb Salad',
        curry_of_the_day: 'Bombay Beef curry served with Basmati Rice served with Sambals',
        gourmet_sandwich: 'Roasted Beef Baguette topped with mustard, Gherkins and Rocket',
      },
      {
        day: 'Tuesday',
        main_meal: 'Beef Meatballs in a Rich Tomato, Basil and Garlic sauce served on a bed of Penne Pasta accompanied by a side of Sage Green Beans',
        vegetarian_meal: 'Penne Pasta tossed in a Rich Tomato, Basil and Garlic sauce. Topped with Danish Feta and Parmesan Crumb',
        healthy_meal: 'Beef Shish Kebab accompanied by Chimichurri sauce served with Savoury Brown Rice and Steamed Vegetables drizzled with a Ginger Garlic Dressing',
        curry_of_the_day: 'South India Chicken Curry served with Basmati Rice',
        gourmet_sandwich: 'Panini Filled with Deboned Grilled Chicken Thighs, Humus and Salad',
      },
      {
        day: 'Wednesday',
        main_meal: 'Oven Roasted Chicken served with Roast Potatoes and Cauliflower Cheese Sauce',
        vegetarian_meal: 'Creamy Cheese Seasonal Vegetable Bake',
        healthy_meal: 'Beef Wrap with Chickpeas, Lentils, Beetroot, Butternut and salad',
        curry_of_the_day: 'Lamb Rogan Josh served with Basmati Rice',
        gourmet_sandwich: 'Panini filled with Meatballs, Napolitana sauce and Mozzarella',
      },
      {
        day: 'Thursday',
        main_meal: 'Persian Beef Stew served with Pap and Spicy Spinach',
        vegetarian_meal: 'Persian Vegetable and Bean Stew served with Mash Potato',
        healthy_meal: 'Cajun chicken Salad with Quinoa and Roasted Vegetables',
        curry_of_the_day: 'Thai Red Chicken Curry and Vegetables served with Jasmin Rice',
        gourmet_sandwich: 'Amazing Vietnamese Chicken, Herbs and Vegetable Baguette',
      },
      {
        day: 'Friday',
        main_meal: 'Korean Chicken Burger served with Potato Wedges and Cucumber Salad',
        vegetarian_meal: 'Korean inspired Haloumi and Aubergine Burger served with Potato Wedges and Cucumber Salad',
        healthy_meal: 'Flame Grilled Korean Chicken Quarters served with Roasted Aubergine Wedges and Spiced Green Salad',
        curry_of_the_day: 'Massaman Mince Curry served with Jasmin Rice and topped with a Fried Egg',
        gourmet_sandwich: 'Beef Shwarma with all the trimmings',
      },
    ],
  },
  {
    week: 2,
    days: [
      {
        day: 'Monday',
        main_meal: 'Beef Lasagne served with a side Green Salad',
        vegetarian_meal: 'Stuffed Peppers served with Rice, Lentils and a Side Salad',
        healthy_meal: 'Cajun Chicken Poke Bowl (Green Beans / Cabbage / Cucumber / Corn and Humus) drizzled with a Harissa Dressing',
        curry_of_the_day: 'Durban Beef Curry served with Basmati Rice and Sambals',
        gourmet_sandwich: 'Smoked Chicken Baguette filled with Coleslaw and Avo (Seasonal)',
      },
      {
        day: 'Tuesday',
        main_meal: 'Thai Green Chicken Curry served with Jasmin Rice and Roasted Butternut & Baby Marrow',
        vegetarian_meal: 'Mushroom, Broccoli and Parmesan Risotto',
        healthy_meal: 'Grilled Chicken Thigh served with Broccoli',
        curry_of_the_day: 'South India Fish Curry served with Basmati Rice and Peas',
        gourmet_sandwich: 'Beef Fajita Wrap filled with Cheese and Salsa',
      },
      {
        day: 'Wednesday',
        main_meal: 'Overnight slow cooked Brisket layed on a bed of Pasta Rice and served with Seasonal Roast Vegetables',
        vegetarian_meal: 'Palak Paneer Curry served with Basmati Rice and Roti',
        healthy_meal: 'Baked Jacket Potato topped with Savoury Mince and served with Ginger infused Broccoli',
        curry_of_the_day: 'Madras Lamb Curry served with Basmati Rice',
        gourmet_sandwich: 'Panini filled with Meatballs, Napolitana sauce and Mozzarella',
      },
      {
        day: 'Thursday',
        main_meal: 'Chicken Drumstick served with Mash Potato, Homemade Gravy and Dill Baby Marrow',
        vegetarian_meal: 'Asian Tofu Chow Mein',
        healthy_meal: 'Asian Beef Chop Suey',
        curry_of_the_day: 'Tumeric Coconut Lime Chicken Curry served with Jasmin Rice',
        gourmet_sandwich: 'Lamb Shish Kebab Shawarma with all the trimmings',
      },
      {
        day: 'Friday',
        main_meal: 'Homemade Beef Pepper Steak Pie, Gravy and served with Coleslaw',
        vegetarian_meal: 'Seasonal Vegetable Pie served with Coleslaw',
        healthy_meal: 'Chicken Caesar Salad (Lettuce / Boiled Egg / Cucumber / Cherry Tomatoes / Macon / Croutons and Creamy Caesar Dressing)',
        curry_of_the_day: 'Mince Curry, Potato and Pea Curry served with Basmati Rice and Sambals',
        gourmet_sandwich: 'Beef Frankfurter Baguette with Coleslaw and Pickled Gherkins',
      },
    ],
  },
  {
    week: 3,
    days: [
      {
        day: 'Monday',
        main_meal: 'Chicken Pasta Bake served with a Side Salad',
        vegetarian_meal: 'Potato Dumplings with Mushroom and Pumpkin Sauce served with a Tomato and Olive Salad',
        healthy_meal: 'Beef, Roasted Vegetables and Couscous Salad',
        curry_of_the_day: 'Palak Paneer Curry served with Basmati Rice and Sambals',
        gourmet_sandwich: 'Panini filled with Grilled Chicken, Napolitana sauce, Mozzarella and Parmesan',
      },
      {
        day: 'Tuesday',
        main_meal: 'Chicken Schnitzel topped with Napoli Sauce served with Mash Potato and Side Green Salad',
        vegetarian_meal: 'Stuffed Butternut with Vegetable Ratatouille and topped with Feta Cheese',
        healthy_meal: 'Pulled Chicken and Vegetable Health Roll',
        curry_of_the_day: 'Tandoori Chicken served with Flatbread and Cabbage Salad',
        gourmet_sandwich: 'Cold Meat Salad and Greens filled Baguette',
      },
      {
        day: 'Wednesday',
        main_meal: 'Beef Stew served with Samp and Beans accompanied by a Beetroot Salad',
        vegetarian_meal: 'Vegetable Quiche and Greek Salad',
        healthy_meal: 'Grilled Deboned Chicken Thigh, Vegetable Fritters served with Spinach, Cabbage and Cherry Tomato Salad drizzled with a Creamy Dressing',
        curry_of_the_day: 'Slow Cooked Brisket Red Curry served with Jasmin Rice',
        gourmet_sandwich: 'Chicken Schnitzel, Humus and Salad filled Panini',
      },
      {
        day: 'Thursday',
        main_meal: 'Sticky Chicken Wings served with Roasted Sweet Potato and Asian slaw',
        vegetarian_meal: 'Melanzane and Roasted Sweet Potato',
        healthy_meal: 'Beef and Pumpkin Stir-Fry served on Courgette Pasta',
        curry_of_the_day: 'Butter Chicken Curry served with Basmati Rice',
        gourmet_sandwich: 'Chilli con carne Burrito',
      },
      {
        day: 'Friday',
        main_meal: 'Chinese Beef Short Rib served with Rice and Vegetables',
        vegetarian_meal: 'Vegetable Quesadilla served with Bean Salsa',
        healthy_meal: 'Beef Burger served on a Roasted Cauliflower Bun topped with a Tahini Dressing',
        curry_of_the_day: 'Roti with Bean and Potato Curry (2 x Roti per serving)',
        gourmet_sandwich: 'Spicy Potato, Chorizo and Cheese Wrap',
      },
    ],
  },
  {
    week: 4,
    days: [
      {
        day: 'Monday',
        main_meal: 'Mexican Chilli con carne, Cheese and Brown Rice Wrap with Salsa',
        vegetarian_meal: 'Roasted Seasonal Vegetable Wrap with Cream Cheese and Salsa',
        healthy_meal: 'Quarter Roast Chicken served with Vegetable Pasta Salad',
        curry_of_the_day: 'Potato and Peas Dry Curry with Spicy Paneer, Dhal and Roti',
        gourmet_sandwich: 'Macon & Egg Wrap with Gherkin Vegetables, Rocket and Aioli',
      },
      {
        day: 'Tuesday',
        main_meal: 'Rich Chicken Stew served with Mash and Seasonal Vegetables',
        vegetarian_meal: 'Butternut Masala served with Rice',
        healthy_meal: 'Poke Bowl (Boiled Egg, Humus, Aubergine, Tomato, Cucumber, Corn, Spinach and Signature Dressing)',
        curry_of_the_day: 'Fragrant Beef Vindaloo served with Basmati Rice',
        gourmet_sandwich: 'Roast Chicken, Chimichurri and Salad Panini',
      },
      {
        day: 'Wednesday',
        main_meal: 'Beef Chuck, Pap and Gravy',
        vegetarian_meal: 'Spinach and Feta Pie served with a Side Salad',
        healthy_meal: 'Meatball cooked in napolitana sauce and served on Brown Rice & Lentils (Served with a side salad)',
        curry_of_the_day: 'Lamb Korma served with Basmati Rice',
        gourmet_sandwich: 'Beef Chorizo Baguette filled with Aioli and Salad',
      },
      {
        day: 'Thursday',
        main_meal: 'Butter Chicken Curry served with Basmati Rice',
        vegetarian_meal: 'Chickpea and Vegetable Stew served with Couscous',
        healthy_meal: 'Portuguese Marinated Grilled Chicken Fillet served with a side of Potato Salad and Roasted Beetroot',
        curry_of_the_day: 'Thai Green Chicken Curry served with Jasmin Rice',
        gourmet_sandwich: 'Chicken Schnitzel Pita with Humus, Matbucha, Salad Greens and Tahini Drizzle',
      },
      {
        day: 'Friday',
        main_meal: 'Beef Prego roll filled with fried onions and served with a side of Potato Wedges',
        vegetarian_meal: 'Haloumi Prego roll filled with fried onions and served with a side of Potato Wedges',
        healthy_meal: 'Chicken and Roasted Vegetables Pasta Salad',
        curry_of_the_day: 'Chicken Biryani accompanied by a Yoghurt Sauce',
        gourmet_sandwich: 'Macon, Avo, Feta, Olive and Greens filled Panini',
      },
    ],
  },
  {
    week: 5,
    days: [
      {
        day: 'Monday',
        main_meal: 'Beef Goulash served with Mashed Potato and Pumpkin Salad',
        vegetarian_meal: 'Vegetable Tart served with a side Salad',
        healthy_meal: 'Chicken Strips and Pearl Couscous Salad',
        curry_of_the_day: 'Japanese Beef curry served with Short Grain Japanese Rice',
        gourmet_sandwich: 'Wafer thin Chicken Baguette topped with mustard, Gherkins and Rocket',
      },
      {
        day: 'Tuesday',
        main_meal: 'Sweet Chilli Chicken Schnitzel Wrap with Aioli and Greens served with Potato Salad',
        vegetarian_meal: 'Roasted Seasonal Vegetable Panini filled with Mozzarella, Cream Cheese, Cucumber, Tomato, Lettuce and Pesto',
        healthy_meal: 'Beef Chop Suey (Jasmine Rice)',
        curry_of_the_day: 'Durban Chicken Curry served with Basmati Rice - Chilli available under sides',
        gourmet_sandwich: 'Panini Filled with Deboned Grilled Chicken Thighs, Humus and Salad',
      },
      {
        day: 'Wednesday',
        main_meal: 'Chicken Thigh Curry served with Pap and Beetroot Salad',
        vegetarian_meal: 'Courgette Cheesy Pasta Bake served with a side salad',
        healthy_meal: 'Grilled Cajun Chicken, Herbs, Aioli and Vegetable Baguette',
        curry_of_the_day: 'Lamb Rogan Josh served with Basmati Rice',
        gourmet_sandwich: 'Panini filled with Meatballs, Napolitana sauce and Mozzarella',
      },
      {
        day: 'Thursday',
        main_meal: 'Beef Pastitsio and Salad',
        vegetarian_meal: 'Pea and Vegetable Fritters served with a side Salad and Tzatziki',
        healthy_meal: 'Quarter Chicken served with Baby Potatoes and a side Salad',
        curry_of_the_day: 'Sri Lankan Chicken Curry served with Jasmin Rice and Sambals',
        gourmet_sandwich: 'Creamy Cheese and Garlic Chicken Baguette',
      },
      {
        day: 'Friday',
        main_meal: 'Boerewors Roll with Fried Onion, Sauces and served with Potato Wedges',
        vegetarian_meal: 'Baked Potato with Vegetable Ratatouille topped with Cheese',
        healthy_meal: 'Roast Beef Salad with cabbage, Greens, Tomato and Peanut Dressing',
        curry_of_the_day: 'Thai Massaman Mince Curry served with Jasmin Rice and topped with a Fried Egg',
        gourmet_sandwich: 'Falafel Shawarma with all the trimmings',
      },
    ],
  },
  {
    week: 6,
    days: [
      {
        day: 'Monday',
        main_meal: 'Vietnamese Lemon Grass Chicken Rice Noodles with Herbs and Vegetable Salad',
        vegetarian_meal: 'Onion and Leek Cake served with Chunky Potato and a Rocket Herb Salad',
        healthy_meal: 'Beef Shawarma with all the trimmings. Served with Potato Wedges',
        curry_of_the_day: 'Durban Beef Curry served with Basmati Rice',
        gourmet_sandwich: 'Smoked Chicken Baguette filled with Coleslaw and Avo',
      },
      {
        day: 'Tuesday',
        main_meal: 'Beef Bourguignon (Beef, Mushroom, Baby Onion, Potato, Macon and Red Wine Stew)',
        vegetarian_meal: 'Butternut and Courgette Butter Curry served with Basmati Rice and sambals',
        healthy_meal: 'Roasted Chicken Thighs resting on a bed of couscous and served with Chickpeas, Pumpkin and Courgettes',
        curry_of_the_day: 'South India Fish Curry served with Basmati Rice',
        gourmet_sandwich: 'Pulled Chicken, Cheese and Salad Wrap',
      },
      {
        day: 'Wednesday',
        main_meal: 'Beef Cottage Pie served with a side Salad',
        vegetarian_meal: 'Ricotta, Grilled Vegetables, Sun-Dried Tomato and Olive Lasagne',
        healthy_meal: 'Brown Rice Chicken Salad with Cherry Tomato, Cucumber, Lettuce, Red Onion, Olives and drizzled with a vinaigrette',
        curry_of_the_day: 'Madras Lamb Curry served with Basmati Rice',
        gourmet_sandwich: 'Panini filled with Curried Mince, Chutney, Potato and Sambals',
      },
      {
        day: 'Thursday',
        main_meal: 'Mutton Curry served with Samp & Beans accompanied by a Spicy Tomato, Carrot & Onion Sambal',
        vegetarian_meal: 'Roasted Cauliflower served on a bed of Basmati Rice topped with a Tomato and Basil Sauce served with a Lentil Salad',
        healthy_meal: 'Chicken, Spinach, Pesto and Feta Wrap served with a Corn, Mushroom and Dill Salad',
        curry_of_the_day: 'Tumeric Coconut Lime Chicken Curry served with Jasmin Rice',
        gourmet_sandwich: 'Tuna Mayonnaise, Olive, Lettuce, Tomato and Cucumber Baguette',
      },
      {
        day: 'Friday',
        main_meal: 'Middle Eastern Spicy Chicken Quarter topped with a herb salsa sauce on rice and Roasted Vegetables',
        vegetarian_meal: 'Lentils and Potato Stew served with a side Salad',
        healthy_meal: 'Panini filled with Italian Pulled Beef, Pesto Mayo, Olive, Tomato and a Parsley Garlic Dressing',
        curry_of_the_day: 'Mince, Potato and Pea Curry served with Basmati Rice and Sambals',
        gourmet_sandwich: 'Chicken Shawarma with all the trimmings',
      },
    ],
  },
  {
    week: 7,
    days: [
      {
        day: 'Monday',
        main_meal: 'Beef Boerewors, Pap and Tomato Gravy',
        vegetarian_meal: 'Penne Arrabbiata served with Raw Carrot and Beetroot Salad',
        healthy_meal: 'Chicken, Broccoli and Green Bean Noodle Stir-Fry',
        curry_of_the_day: 'Palak Chicken Curry served with Basmati Rice and Sambals',
        gourmet_sandwich: 'Panini filled with Grilled Chicken, Napolitana sauce, Mozzarella and Parmesan',
      },
      {
        day: 'Tuesday',
        main_meal: 'South India Chicken Curry served with Basmati Rice and Sambals',
        vegetarian_meal: 'Vegetarian Poke Bowl with Corn, Chickpeas, Jasmin Rice, Cabbage, Cucumber, Lentils and Sweet Soy Dressing',
        healthy_meal: 'Sweet Potato, Butternut and Chicken Bake served with a side salad',
        curry_of_the_day: 'Tandoori Chicken served with Basmati Rice and Tomato Chutney',
        gourmet_sandwich: 'Cold Meat Salad and Greens filled Baguette',
      },
      {
        day: 'Wednesday',
        main_meal: 'Fried Fish and Wedges with a Creamy Lemon Garlic Sauce',
        vegetarian_meal: 'Panini Roll filled with Shakshuka, Feta and Olives',
        healthy_meal: 'Roast Lamb Souvlaki Wrap filled with Slow Roasted Marinated overnight Leg of Lamb, Tomato, Onion and Tzatziki',
        curry_of_the_day: 'Slow Cooked Brisket Red Curry served with Jasmin Rice',
        gourmet_sandwich: 'Chicken Schnitzel, Humus and Salad filled Panini',
      },
      {
        day: 'Thursday',
        main_meal: 'Beef Chuck served with Rice and Roasted Butternut',
        vegetarian_meal: 'White Bean Spinach Casserole served with Polenta Mash',
        healthy_meal: 'Egg Mayonnaise Thick Slice Sandwich topped with Gherkins, Spring Onion Cucumber. Served with a Side Greek Salad',
        curry_of_the_day: 'Butter Chicken Curry served with Basmati Rice',
        gourmet_sandwich: 'Chilli con carne Burrito',
      },
      {
        day: 'Friday',
        main_meal: 'Fried Chicken served with Pap and Tomato Onion Relish',
        vegetarian_meal: 'Haloumi Shawarma with all the trimmings and Coleslaw',
        healthy_meal: 'Crispy Chicken, Mexican Salad, Cheese and Aioli on Nachos',
        curry_of_the_day: 'Roti with Bean and Potato Curry (2 x Roti per serving)',
        gourmet_sandwich: 'Spicy Potato, Chorizo and Cheese Wrap',
      },
    ],
  },
  {
    week: 8,
    days: [
      {
        day: 'Monday',
        main_meal: 'Roast chicken served with Roast Potato, Seasonal vegetables and Gravy',
        vegetarian_meal: 'Vegetable Ratatouille served on Rice',
        healthy_meal: 'Tandoori Mango Atchar Deboned Chicken Thigh Flat Bread with Sambals',
        curry_of_the_day: 'Potato and Peas Dry Curry with Spicy Paneer, Dhal and Roti',
        gourmet_sandwich: 'Macon & Egg Wrap with Gherkin Vegetables and Aioli',
      },
      {
        day: 'Tuesday',
        main_meal: 'Rich Beef Stew served with Rice and Roast Pumpkin',
        vegetarian_meal: 'Potato, Peas and Herb Cakes with a village Greek Salad',
        healthy_meal: 'Chicken, White Bean and Spinach Casserole served with Polenta Mash',
        curry_of_the_day: 'Fragrant Beef Vindaloo served with Basmati Rice',
        gourmet_sandwich: 'Roast Chicken, Chimichurri and Salad Panini',
      },
      {
        day: 'Wednesday',
        main_meal: 'Chicken Schnitzel served with Mashed potatoes and a side Salad',
        vegetarian_meal: 'Cabbage and Potato Curry served with Rice and Sambals',
        healthy_meal: 'Chicken Kebab served with Sweet Potato Wedges and Coleslaw',
        curry_of_the_day: 'Lamb Korma served with Basmati Rice',
        gourmet_sandwich: 'Vietnamese Beef Baguette',
      },
      {
        day: 'Thursday',
        main_meal: 'Sweet Chilli Chicken Drumstick served on Egg Noodles and Vegetables',
        vegetarian_meal: 'Tempura Vegetables served with Jasmine Rice and a side Salad',
        healthy_meal: 'Chicken Fillet, Vegetables and herbs Quinoa Bowl',
        curry_of_the_day: 'Thai Green Chicken Curry served with Jasmin Rice',
        gourmet_sandwich: 'Macon, Avo, Feta, Olive and Greens filled Panini',
      },
      {
        day: 'Friday',
        main_meal: 'Creamy Tomato Chicken and Mushroom Pie served with a side Salad',
        vegetarian_meal: 'Vegetable Burger served with Potato Wedges',
        healthy_meal: 'Roast Beef Baguette filled with Roast Beef, Mayonnaise, Lettuce, Roasted Tomato and Onion. Served with a side Salad',
        curry_of_the_day: 'Chicken Biryani accompanied by a Yoghurt Sauce',
        gourmet_sandwich: 'Chicken Schnitzel Pita with Humus, Matbucha, Salad Greens and Tahini Drizzle',
      },
    ],
  },
];

// Helper to determine day name ('Monday' - 'Friday') from a YYYY-MM-DD string
export function getWeekdayNameFromDate(dateString: string): 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Weekend' {
  if (!dateString) return 'Monday';
  const parts = dateString.split('-');
  if (parts.length === 3) {
    const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    const dayIndex = d.getDay();
    const days: ('Weekend' | 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Weekend')[] = [
      'Weekend', // Sun
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Weekend', // Sat
    ];
    const res = days[dayIndex];
    return res === 'Weekend' ? 'Monday' : res;
  }
  return 'Monday';
}

// Helper to dynamically calculate the 1-8 cycle week based on base active week and target date offset
export function getCycleWeekForDate(baseWeekNumber: number = 1, targetDateString?: string): number {
  if (!targetDateString) return baseWeekNumber;
  try {
    const today = new Date();
    // Normalize to midnight
    const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const parts = targetDateString.split('-');
    if (parts.length !== 3) return baseWeekNumber;
    const targetMidnight = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));

    // Calculate day difference
    const diffTime = targetMidnight.getTime() - todayMidnight.getTime();
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

    // Today's day of week (0 = Sunday, 1 = Monday, ...)
    const todayDay = today.getDay();
    const daysSinceMonday = todayDay === 0 ? 6 : todayDay - 1;

    // Week offset from current Monday
    const weekOffset = Math.floor((diffDays + daysSinceMonday) / 7);

    // Compute cycle week in 1..8 range
    const effectiveWeek = (((baseWeekNumber - 1) + Math.max(0, weekOffset)) % 8) + 1;
    return effectiveWeek;
  } catch (e) {
    return baseWeekNumber;
  }
}

// Generate the 5 Chef's Choice dishes for a given week and date
export function getChefsChoiceDishesForDate(baseWeekNumber: number, dateString: string): MenuItem[] {
  const weekNumber = getCycleWeekForDate(baseWeekNumber, dateString);
  const weekData = EIGHT_WEEK_CYCLE_DATA.find((w) => w.week === weekNumber) || EIGHT_WEEK_CYCLE_DATA[0];
  const weekday = getWeekdayNameFromDate(dateString);
  const dayPlan = weekData.days.find((d) => d.day === weekday) || weekData.days[0];

  return [
    {
      id: `chef_${weekNumber}_${weekday}_main`,
      categoryId: 'cat_chefs_choice',
      name: 'Chef’s Main Meal of the Day',
      description: dayPlan.main_meal,
      ingredients: 'Chef’s daily prepared ingredients, fresh seasonings & garnishes',
      dietaryTags: ['Halaal'],
      price: 80.0,
      prices: { standard: 80.0 },
      categoryName: `Chef's Choice (Week ${weekNumber})`,
      menuType: 'chefs_choice',
      isAvailable: true,
    },
    {
      id: `chef_${weekNumber}_${weekday}_veg`,
      categoryId: 'cat_chefs_choice',
      name: 'Chef’s Vegetarian Meal of the Day',
      description: dayPlan.vegetarian_meal,
      ingredients: 'Farm-fresh vegetables, pulses, cheeses & herbs',
      dietaryTags: ['Vegetarian'],
      price: 80.0,
      prices: { standard: 80.0 },
      categoryName: "Chef's Choice",
      menuType: 'chefs_choice',
      isAvailable: true,
    },
    {
      id: `chef_${weekNumber}_${weekday}_healthy`,
      categoryId: 'cat_chefs_choice',
      name: 'Chef’s Health Meal of the Day',
      description: dayPlan.healthy_meal,
      ingredients: 'Lean proteins, whole grains, steamed greens & superfoods',
      dietaryTags: ['Low Carb', 'Gluten-Free'],
      price: 80.0,
      prices: { standard: 80.0 },
      categoryName: "Chef's Choice",
      menuType: 'chefs_choice',
      isAvailable: true,
    },
    {
      id: `chef_${weekNumber}_${weekday}_curry`,
      categoryId: 'cat_chefs_choice',
      name: 'Curry of the Day',
      description: dayPlan.curry_of_the_day,
      ingredients: 'Slow-simmered spices, aromatic curry gravy, steamed rice & traditional sambals',
      dietaryTags: ['Halaal'],
      price: 80.0,
      prices: { standard: 80.0 },
      categoryName: "Chef's Choice",
      menuType: 'chefs_choice',
      isAvailable: true,
    },
    {
      id: `chef_${weekNumber}_${weekday}_sandwich`,
      categoryId: 'cat_chefs_choice',
      name: 'Gourmet Sandwich of the Day',
      description: dayPlan.gourmet_sandwich,
      ingredients: 'Artisan freshly baked bread, premium fillings, gourmet relishes & crisp greens',
      dietaryTags: [],
      price: 80.0,
      prices: { standard: 80.0 },
      categoryName: "Chef's Choice",
      menuType: 'chefs_choice',
      isAvailable: true,
    },
  ];
}

// Common side add-ons used for wraps, hot dogs, sandwiches, burger bar, pork
const SIDES_ADD_ONS = [
  { name: 'Potato Wedges', price: 35.0 },
  { name: 'Sweet Potato Wedges', price: 35.0 },
  { name: 'Asian Slaw', price: 20.0 },
  { name: 'Coleslaw', price: 20.0 },
  { name: 'Village Greek Salad', price: 25.0 },
  { name: 'Green Salad', price: 20.0 },
  { name: 'Potato Salad', price: 25.0 },
];

// ============================================================================
// STANDARD CLASSIC MENU CATEGORIES
// ============================================================================
export const MENU_CATEGORIES: MenuCategory[] = [
  // 1. CIAO ITALY
  {
    id: 'cat_ciao_italy',
    name: 'CIAO ITALY',
    slug: 'ciao-italy',
    menuType: 'standard',
    heroImage: 'https://images.unsplash.com/photo-1551183053-bf91a1d81141?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 1,
    isActive: true,
    addOns: [
      { name: 'Extra Parmesan Cheese', price: 25.0 },
      { name: 'Extra Mozzarella', price: 25.0 },
      { name: 'Extra Bacon', price: 15.0 },
      { name: 'Extra Macon', price: 30.0 },
    ],
  },
  // 2. CHEFS MEAL OF THE DAY
  {
    id: 'cat_chefs_daily',
    name: 'CHEFS MEAL OF THE DAY',
    slug: 'chefs-meal-of-the-day',
    menuType: 'standard',
    heroImage: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 2,
    isActive: true,
    addOns: [],
  },
  // 3. STIR FRY
  {
    id: 'cat_stir_fry',
    name: 'STIR FRY',
    slug: 'stir-fry',
    menuType: 'standard',
    heroImage: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 3,
    isActive: true,
    addOns: [
      { name: 'Extra Chicken', price: 30.0 },
      { name: 'Extra Beef', price: 45.0 },
      { name: 'Extra Pork', price: 40.0 },
    ],
  },
  // 4. POKE BOWL
  {
    id: 'cat_poke_bowl',
    name: 'POKE BOWL',
    slug: 'poke-bowl',
    menuType: 'standard',
    heroImage: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 4,
    isActive: true,
    addOns: [
      { name: 'Grilled Chicken', price: 30.0 },
      { name: 'Grilled Halloumi', price: 30.0 },
      { name: 'Grilled Sirloin Steak 150g', price: 95.0 },
      { name: 'Danish Feta', price: 20.0 },
    ],
  },
  // 5. WRAPS
  {
    id: 'cat_wraps',
    name: 'WRAPS',
    slug: 'wraps',
    menuType: 'standard',
    heroImage: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 5,
    isActive: true,
    addOns: [
      ...SIDES_ADD_ONS,
      { name: 'Grilled Chicken', price: 30.0 },
      { name: 'Grilled Halloumi', price: 30.0 },
      { name: 'Beef', price: 45.0 },
    ],
  },
  // 6. HOT DOGS
  {
    id: 'cat_hot_dogs',
    name: 'HOT DOGS',
    slug: 'hot-dogs',
    menuType: 'standard',
    heroImage: 'https://images.unsplash.com/photo-1619740455993-9e612b1af08a?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 6,
    isActive: true,
    addOns: SIDES_ADD_ONS,
  },
  // 7. BURGER BAR
  {
    id: 'cat_burger_bar',
    name: 'BURGER BAR',
    slug: 'burger-bar',
    menuType: 'standard',
    heroImage: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 7,
    isActive: true,
    addOns: [
      { name: 'Cheese Sauce', price: 35.0 },
      { name: 'Cheesy Jalapeno Sauce', price: 35.0 },
      { name: 'Mushroom Sauce', price: 35.0 },
      ...SIDES_ADD_ONS,
      { name: 'Extra Beef Patty', price: 40.0 },
      { name: 'Extra Chicken Fillet', price: 35.0 },
      { name: 'Extra Halloumi', price: 45.0 },
      { name: 'Extra Cheese', price: 25.0 },
      { name: 'Extra Bacon', price: 15.0 },
      { name: 'Extra Macon', price: 30.0 },
    ],
  },
  // 8. SALAD BAR
  {
    id: 'cat_salad_bar',
    name: 'SALAD BAR',
    slug: 'salad-bar',
    menuType: 'standard',
    heroImage: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 8,
    isActive: true,
    addOns: [
      { name: 'Grilled Chicken', price: 30.0 },
      { name: 'Grilled Halloumi', price: 30.0 },
      { name: 'Grilled Sirloin Steak 150g', price: 95.0 },
      { name: 'Danish Feta', price: 20.0 },
    ],
  },
  // 9. SANDWICHES
  {
    id: 'cat_sandwiches',
    name: 'SANDWICHES',
    slug: 'sandwiches',
    menuType: 'standard',
    heroImage: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 9,
    isActive: true,
    addOns: SIDES_ADD_ONS,
  },
  // 10. FITNESS MEALS
  {
    id: 'cat_fitness_meals',
    name: 'FITNESS MEALS',
    slug: 'fitness-meals',
    menuType: 'standard',
    heroImage: 'https://images.unsplash.com/photo-1547496502-affa22d38842?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 10,
    isActive: true,
    addOns: [],
  },
  // 11. VEGAN MEALS
  {
    id: 'cat_vegan_meals',
    name: 'VEGAN MEALS',
    slug: 'vegan-meals',
    menuType: 'standard',
    heroImage: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 11,
    isActive: true,
    addOns: [],
  },
  // 12. SOUPS
  {
    id: 'cat_soups',
    name: 'SOUPS',
    slug: 'soups',
    menuType: 'standard',
    heroImage: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 12,
    isActive: true,
    addOns: [],
  },
  // 13. RAMEN BOWLS
  {
    id: 'cat_ramen_bowls',
    name: 'RAMEN BOWLS',
    slug: 'ramen-bowls',
    menuType: 'standard',
    heroImage: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 13,
    isActive: true,
    addOns: [],
  },
  // 14. PORK SPECIALITIES
  {
    id: 'cat_pork_specialities',
    name: 'PORK SPECIALITIES',
    slug: 'pork-specialities',
    menuType: 'standard',
    heroImage: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 14,
    isActive: true,
    addOns: SIDES_ADD_ONS,
  },
  // 15. CHEF'S SPECIALITIES
  {
    id: 'cat_chefs_specialities',
    name: "CHEF'S SPECIALITIES",
    slug: 'chefs-specialities',
    menuType: 'standard',
    heroImage: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 15,
    isActive: true,
    addOns: [],
  },
  // 16. FROM THE OCEAN
  {
    id: 'cat_from_the_ocean',
    name: 'FROM THE OCEAN',
    slug: 'from-the-ocean',
    menuType: 'standard',
    heroImage: 'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 16,
    isActive: true,
    addOns: [],
  },
  // Chef's Choice Tab Category
  {
    id: 'cat_chefs_choice',
    name: "Chef's Choice Daily Specials",
    slug: 'chefs-choice-daily',
    menuType: 'chefs_choice',
    heroImage: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80',
    displayOrder: 1,
    isActive: true,
    addOns: [],
  },
];

// Helper to build a standard MenuItem
function makeItem(
  id: string,
  categoryId: string,
  categoryName: string,
  name: string,
  standardPrice: number,
  largePrice?: number,
  dietaryTags: DietaryTag[] = [],
  description = '',
  ingredients = '',
  addOns?: { name: string; price: number }[]
): MenuItem {
  const cat = MENU_CATEGORIES.find((c) => c.id === categoryId);
  const effectiveAddOns = addOns !== undefined ? addOns : (cat?.addOns || []);
  const isVeg = name.includes('(V)') || dietaryTags.includes('Vegetarian') || dietaryTags.includes('Vegan');
  const tags: DietaryTag[] = isVeg && !dietaryTags.includes('Vegetarian') ? [...dietaryTags, 'Vegetarian'] : dietaryTags;

  return {
    id,
    categoryId,
    categoryName,
    name,
    description: description || `Freshly prepared ${name} crafted with premium ingredients by our central culinary kitchen.`,
    ingredients: ingredients || 'High-grade seasonal produce, aromatic culinary seasonings, cold-pressed olive oil & fresh herbs.',
    dietaryTags: tags,
    price: standardPrice,
    prices: largePrice ? { standard: standardPrice, large: largePrice } : { standard: standardPrice },
    addOns: effectiveAddOns,
    menuType: 'standard',
    isAvailable: true,
  };
}

// ============================================================================
// COMPLETE STANDARD CLASSIC MENU ITEMS (FROM JSON SPEC)
// ============================================================================
export const MENU_ITEMS: MenuItem[] = [
  // 1. CIAO ITALY (21 items)
  makeItem('item_ci_01', 'cat_ciao_italy', 'CIAO ITALY', 'Chicken Aglio e Olio Penne', 80.0, 140.0, ['Halaal'], 'Penne pasta tossed with tender chicken, olive oil, garlic, and fresh chilli.'),
  makeItem('item_ci_02', 'cat_ciao_italy', 'CIAO ITALY', 'Chicken Napolitana Penne', 80.0, 130.0, ['Halaal'], 'Classic Italian slow-cooked tomato and basil sauce with succulent chicken.'),
  makeItem('item_ci_03', 'cat_ciao_italy', 'CIAO ITALY', 'Chicken Alfredo Linguini Pasta', 80.0, 140.0, ['Halaal'], 'Rich and creamy parmesan Alfredo sauce with grilled chicken breast.'),
  makeItem('item_ci_04', 'cat_ciao_italy', 'CIAO ITALY', 'Chicken Pesto Penne', 80.0, 140.0, ['Halaal'], 'Fresh basil pesto tossed with grilled chicken strips and penne.'),
  makeItem('item_ci_05', 'cat_ciao_italy', 'CIAO ITALY', 'Spaghetti Meatballs', 80.0, 140.0, ['Halaal'], 'Tender beef meatballs slow simmered in garlic tomato marinara.'),
  makeItem('item_ci_06', 'cat_ciao_italy', 'CIAO ITALY', 'Spaghetti Bolognaise', 80.0, 140.0, ['Halaal'], 'Slow cooked minced beef ragu with Italian herbs over bronze-die spaghetti.'),
  makeItem('item_ci_07', 'cat_ciao_italy', 'CIAO ITALY', 'Beef Lasagne', 80.0, 140.0, ['Halaal'], 'Layered pasta sheets with rich bolognese, creamy bechamel, and melted mozzarella.'),
  makeItem('item_ci_08', 'cat_ciao_italy', 'CIAO ITALY', 'Macaroni, Cheese and Macon', 80.0, 120.0, ['Halaal'], 'Baked cheddar mac and cheese folded with crispy cured macon.'),
  makeItem('item_ci_09', 'cat_ciao_italy', 'CIAO ITALY', 'Creamy Lemon Prawn & Calamari Spaghetti', 145.0, 300.0, ['Halaal'], 'Seared ocean prawns and calamari tubes in a zesty lemon garlic cream.'),
  makeItem('item_ci_10', 'cat_ciao_italy', 'CIAO ITALY', 'Traditional Spaghetti Carbonara', 90.0, 170.0, [], 'Authentic egg yolk, pecorino cheese, and cured pork bacon carbonara.'),
  makeItem('item_ci_11', 'cat_ciao_italy', 'CIAO ITALY', 'Traditional Alfredo Linguini', 80.0, 140.0, ['Vegetarian'], 'Velvety parmesan butter reduction with cracked black pepper.'),
  makeItem('item_ci_12', 'cat_ciao_italy', 'CIAO ITALY', 'Mafia Gnocchi', 80.0, 140.0, ['Halaal'], 'Potato gnocchi in spicy napolitana with chicken, bacon strips, and cream.'),
  makeItem('item_ci_13', 'cat_ciao_italy', 'CIAO ITALY', 'Deboned Oxtail Risotto', 120.0, 200.0, ['Halaal'], 'Arborio rice slow cooked with rich red-wine deboned oxtail jus.'),
  makeItem('item_ci_14', 'cat_ciao_italy', 'CIAO ITALY', 'Porcini Mushroom Risotto (V)', 80.0, 120.0, ['Vegetarian'], 'Earthy wild porcini mushrooms, parmesan, and white wine arborio rice.'),
  makeItem('item_ci_15', 'cat_ciao_italy', 'CIAO ITALY', 'Spaghetti ala Courgette (V)', 80.0, 120.0, ['Vegetarian'], 'Shaved green baby marrow tossed with garlic, olive oil, and herbs.'),
  makeItem('item_ci_16', 'cat_ciao_italy', 'CIAO ITALY', 'Penne Arrabbiata (V)', 80.0, 120.0, ['Vegetarian'], 'Fiery spicy tomato and red chilli sauce with fresh Italian parsley.'),
  makeItem('item_ci_17', 'cat_ciao_italy', 'CIAO ITALY', 'Roasted Vegetable Penne (V)', 80.0, 130.0, ['Vegetarian'], 'Charred bell peppers, zucchini, butternut, and herb tomato sauce.'),
  makeItem('item_ci_18', 'cat_ciao_italy', 'CIAO ITALY', 'Creamy Spinach and Feta Penne (V)', 80.0, 130.0, ['Vegetarian'], 'Wilted garden spinach, Danish feta crumble, and garlic cream.'),
  makeItem('item_ci_19', 'cat_ciao_italy', 'CIAO ITALY', 'Butternut Napolitana Ravioli (V)', 80.0, 140.0, ['Vegetarian'], 'Handmade ravioli filled with roasted sweet butternut in napolitana.'),
  makeItem('item_ci_20', 'cat_ciao_italy', 'CIAO ITALY', 'Aubergine & Courgette Lasagne (V)', 80.0, 140.0, ['Vegetarian'], 'Roasted eggplant and zucchini layered with pasta and mozzarella.'),
  makeItem('item_ci_21', 'cat_ciao_italy', 'CIAO ITALY', 'Spaghetti Cacio e Pepe Carbonara (V)', 80.0, 140.0, ['Vegetarian'], 'Pecorino Romano cheese, toasted black pepper, and silky pasta emulsion.'),

  // 2. CHEFS MEAL OF THE DAY (5 items)
  makeItem('item_cd_01', 'cat_chefs_daily', 'CHEFS MEAL OF THE DAY', 'Curry of the Day', 80.0, undefined, ['Halaal'], 'Chef’s rotating daily curry specialty served with basmati rice and sambals.'),
  makeItem('item_cd_02', 'cat_chefs_daily', 'CHEFS MEAL OF THE DAY', 'Gourmet Sandwich', 80.0, undefined, [], 'Daily specialty sandwich on artisan bread with chef’s gourmet trimmings.'),
  makeItem('item_cd_03', 'cat_chefs_daily', 'CHEFS MEAL OF THE DAY', 'Main Meal', 80.0, undefined, ['Halaal'], 'Chef’s featured daily hot main course with starch and seasonal vegetables.'),
  makeItem('item_cd_04', 'cat_chefs_daily', 'CHEFS MEAL OF THE DAY', 'Health Meal', 80.0, undefined, ['Low Carb', 'Gluten-Free'], 'Balanced protein and nutritious greens crafted for daily wellness.'),
  makeItem('item_cd_05', 'cat_chefs_daily', 'CHEFS MEAL OF THE DAY', 'Vegetarian Meal', 80.0, undefined, ['Vegetarian'], 'Chef’s creative plant-forward vegetarian dish of the day.'),

  // 3. STIR FRY (8 items)
  makeItem('item_sf_01', 'cat_stir_fry', 'STIR FRY', 'Beef Stir-Fry (Noodles)', 80.0, 140.0, ['Halaal'], 'Wok-seared beef strips, crisp Asian vegetables, and egg noodles.'),
  makeItem('item_sf_02', 'cat_stir_fry', 'STIR FRY', 'Beef Stir-Fry (Rice)', 80.0, 140.0, ['Halaal'], 'Wok-seared beef strips with vegetables served on jasmine rice.'),
  makeItem('item_sf_03', 'cat_stir_fry', 'STIR FRY', 'Chicken Stir-Fry (Noodles)', 80.0, 130.0, ['Halaal'], 'Sliced chicken breast, julienne vegetables, and savoury soy noodles.'),
  makeItem('item_sf_04', 'cat_stir_fry', 'STIR FRY', 'Chicken Stir-Fry (Rice)', 80.0, 130.0, ['Halaal'], 'Sliced chicken breast and vegetables served over steamed rice.'),
  makeItem('item_sf_05', 'cat_stir_fry', 'STIR FRY', 'Pork Stir-Fry (Noodles)', 80.0, 130.0, [], 'Crispy pork strips and crunchy vegetables with egg noodles.'),
  makeItem('item_sf_06', 'cat_stir_fry', 'STIR FRY', 'Pork Stir-Fry (Rice)', 80.0, 130.0, [], 'Crispy pork strips and mixed vegetables over steamed rice.'),
  makeItem('item_sf_07', 'cat_stir_fry', 'STIR FRY', 'Vegetarian Stir-Fry (Noodles)', 80.0, 120.0, ['Vegetarian'], 'Bok choy, carrots, mushrooms, and bell peppers with noodles.'),
  makeItem('item_sf_08', 'cat_stir_fry', 'STIR FRY', 'Vegetarian Stir-Fry (Rice)', 80.0, 120.0, ['Vegetarian'], 'Seasonal stir-fried vegetables served over fragrant rice.'),

  // 4. POKE BOWL (5 items)
  makeItem('item_pb_01', 'cat_poke_bowl', 'POKE BOWL', 'Salmon Poke Bowl', 140.0, 280.0, ['Gluten-Free'], 'Fresh salmon, edamame, avocado, pickled ginger, cucumber, and sushi rice.'),
  makeItem('item_pb_02', 'cat_poke_bowl', 'POKE BOWL', 'Chicken Teriyaki Poke Bowl', 80.0, 160.0, ['Halaal'], 'Glazed teriyaki chicken, sesame greens, shredded carrot, and brown rice.'),
  makeItem('item_pb_03', 'cat_poke_bowl', 'POKE BOWL', 'Tinned Tuna Poke Bowl', 80.0, 130.0, ['Halaal'], 'Flaked tuna, sweet corn, cucumber ribbons, cabbage, and soy dressing.'),
  makeItem('item_pb_04', 'cat_poke_bowl', 'POKE BOWL', 'High Protein Poke Bowl', 80.0, 160.0, ['Halaal'], 'Double protein mix with boiled egg, chickpeas, spinach, and quinoa.'),
  makeItem('item_pb_05', 'cat_poke_bowl', 'POKE BOWL', 'Mediterranean Poke Bowl', 80.0, 130.0, ['Vegetarian'], 'Calamata olives, cucumber, cherry tomato, hummus, and feta.'),

  // 5. WRAPS (6 items)
  makeItem('item_wr_01', 'cat_wraps', 'WRAPS', 'Middle Eastern Wrap', 80.0, undefined, ['Vegetarian'], 'Hummus, falafel, shredded lettuce, tomato, and tahini drizzle.'),
  makeItem('item_wr_02', 'cat_wraps', 'WRAPS', 'Mexican Grilled Chicken Wrap', 80.0, undefined, ['Halaal'], 'Spiced grilled chicken, tomato salsa, corn, and cheddar cheese.'),
  makeItem('item_wr_03', 'cat_wraps', 'WRAPS', 'BBQ Beef Wrap', 80.0, undefined, ['Halaal'], 'Shredded BBQ beef with caramelized onions and crisp greens.'),
  makeItem('item_wr_04', 'cat_wraps', 'WRAPS', 'Salmon Wrap', 80.0, undefined, [], 'Smoked salmon ribbons, cream cheese, capers, and cucumber.'),
  makeItem('item_wr_05', 'cat_wraps', 'WRAPS', 'Halloumi Wrap', 80.0, undefined, ['Vegetarian'], 'Grilled halloumi cheese, sweet chilli mayo, and fresh greens.'),
  makeItem('item_wr_06', 'cat_wraps', 'WRAPS', 'Japanese BBQ Roast Pork Wrap', 80.0, undefined, [], 'Roast pork with Japanese BBQ glaze, slaw, and aioli.'),

  // 6. HOT DOGS (3 items)
  makeItem('item_hd_01', 'cat_hot_dogs', 'HOT DOGS', 'Mexican Beef Hot Dog', 80.0, undefined, ['Halaal'], 'Beef sausage topped with jalapeno salsa, melted cheese, and guacamole.'),
  makeItem('item_hd_02', 'cat_hot_dogs', 'HOT DOGS', 'Classic Beef Hot Dog', 80.0, undefined, ['Halaal'], 'Traditional beef sausage with caramelized onions and mustard relish.'),
  makeItem('item_hd_03', 'cat_hot_dogs', 'HOT DOGS', 'French Beef Hot Dog', 80.0, undefined, ['Halaal'], 'Beef sausage on a crusty baguette with melted gruyere and dijon.'),

  // 7. BURGER BAR (6 items)
  makeItem('item_bb_01', 'cat_burger_bar', 'BURGER BAR', 'Classic Burger - Beef', 80.0, undefined, ['Halaal'], '100% pure beef patty, fresh lettuce, tomato, gherkins, and burger sauce.'),
  makeItem('item_bb_02', 'cat_burger_bar', 'BURGER BAR', 'Classic Burger - Chicken', 80.0, undefined, ['Halaal'], 'Flame-grilled chicken fillet with lettuce, tomato, and mayo.'),
  makeItem('item_bb_03', 'cat_burger_bar', 'BURGER BAR', 'Classic Burger - Halloumi', 80.0, undefined, ['Vegetarian'], 'Grilled halloumi steak with sweet chilli relish and rocket.'),
  makeItem('item_bb_04', 'cat_burger_bar', 'BURGER BAR', 'Cheese Burger - Beef', 80.0, undefined, ['Halaal'], 'Beef patty layered with melted mature cheddar cheese.'),
  makeItem('item_bb_05', 'cat_burger_bar', 'BURGER BAR', 'Cheese Burger - Chicken', 80.0, undefined, ['Halaal'], 'Chicken breast fillet topped with melted cheddar cheese.'),
  makeItem('item_bb_06', 'cat_burger_bar', 'BURGER BAR', 'Cheese Burger - Halloumi', 80.0, undefined, ['Vegetarian'], 'Double cheese goodness with grilled halloumi and melted cheddar.'),

  // 8. SALAD BAR (8 items)
  makeItem('item_sb_01', 'cat_salad_bar', 'SALAD BAR', 'Tuna Salad', 80.0, 140.0, ['Halaal'], 'Flaked tuna, boiled egg, cherry tomatoes, olives, and greens.'),
  makeItem('item_sb_02', 'cat_salad_bar', 'SALAD BAR', 'Roasted Butternut Salad', 80.0, 120.0, ['Vegetarian', 'Gluten-Free'], 'Caramelized roasted butternut, pumpkin seeds, feta, and rocket.'),
  makeItem('item_sb_03', 'cat_salad_bar', 'SALAD BAR', 'Grilled Chicken Salad', 80.0, 130.0, ['Halaal'], 'Sliced grilled chicken breast on crunchy garden greens and herb dressing.'),
  makeItem('item_sb_04', 'cat_salad_bar', 'SALAD BAR', 'Grilled Haloumi Salad', 80.0, 130.0, ['Vegetarian'], 'Golden seared halloumi, cherry tomatoes, cucumber, and lemon vinaigrette.'),
  makeItem('item_sb_05', 'cat_salad_bar', 'SALAD BAR', 'Thai Beef Noodle Salad', 80.0, 140.0, ['Halaal'], 'Seared beef strips, rice noodles, fresh mint, coriander, and lime dressing.'),
  makeItem('item_sb_06', 'cat_salad_bar', 'SALAD BAR', 'Cajun Chicken & Brown Rice Salad', 80.0, 130.0, ['Halaal', 'Gluten-Free'], 'Spiced cajun chicken, brown rice, sweet peppers, and cilantro.'),
  makeItem('item_sb_07', 'cat_salad_bar', 'SALAD BAR', 'Roasted Vegetable and Couscous Salad', 80.0, 120.0, ['Vegetarian'], 'Mediterranean roasted vegetables tossed with fluffy herb couscous.'),
  makeItem('item_sb_08', 'cat_salad_bar', 'SALAD BAR', 'Chicken Greek Village Salad', 80.0, 120.0, ['Halaal'], 'Grilled chicken, kalamata olives, cucumber, tomatoes, and feta.'),

  // 9. SANDWICHES (15 items)
  makeItem('item_sw_01', 'cat_sandwiches', 'SANDWICHES', 'Grilled Chicken Sandwich', 80.0, undefined, ['Halaal']),
  makeItem('item_sw_02', 'cat_sandwiches', 'SANDWICHES', 'Egg Mayonnaise Sandwich', 80.0, undefined, ['Vegetarian']),
  makeItem('item_sw_03', 'cat_sandwiches', 'SANDWICHES', 'Roast Beef Sandwich', 80.0, undefined, ['Halaal']),
  makeItem('item_sw_04', 'cat_sandwiches', 'SANDWICHES', 'Napoli Sandwich', 80.0, undefined, ['Vegetarian']),
  makeItem('item_sw_05', 'cat_sandwiches', 'SANDWICHES', 'Water Thin Chicken Roll', 80.0, undefined, ['Halaal']),
  makeItem('item_sw_06', 'cat_sandwiches', 'SANDWICHES', 'Goat Cheese Sandwich', 80.0, undefined, ['Vegetarian']),
  makeItem('item_sw_07', 'cat_sandwiches', 'SANDWICHES', 'Middle Eastern Sandwich', 80.0, undefined, ['Vegetarian']),
  makeItem('item_sw_08', 'cat_sandwiches', 'SANDWICHES', 'Ham & Cheese Sandwich', 80.0, undefined, []),
  makeItem('item_sw_09', 'cat_sandwiches', 'SANDWICHES', 'Ham & Cheese Omelette Sandwich', 80.0, undefined, []),
  makeItem('item_sw_10', 'cat_sandwiches', 'SANDWICHES', 'Chicken Mayonnaise Sandwich', 80.0, undefined, ['Halaal']),
  makeItem('item_sw_11', 'cat_sandwiches', 'SANDWICHES', 'Macon, Egg, Cheese & Tomato Sandwich', 80.0, undefined, ['Halaal']),
  makeItem('item_sw_12', 'cat_sandwiches', 'SANDWICHES', 'Macon, Cheese & Tomato Sandwich', 80.0, undefined, ['Halaal']),
  makeItem('item_sw_13', 'cat_sandwiches', 'SANDWICHES', 'Cheese & Tomato Sandwich', 80.0, undefined, ['Vegetarian']),
  makeItem('item_sw_14', 'cat_sandwiches', 'SANDWICHES', 'Bacon, Egg, Cheese & Tomato Sandwich', 80.0, undefined, []),
  makeItem('item_sw_15', 'cat_sandwiches', 'SANDWICHES', 'Bacon, Cheese & Tomato Sandwich', 80.0, undefined, []),

  // 10. FITNESS MEALS (6 items)
  makeItem('item_fm_01', 'cat_fitness_meals', 'FITNESS MEALS', 'Grilled Chicken Fillet | Sweet Potato | Broccoli', 80.0, undefined, ['Halaal', 'Gluten-Free', 'Low Carb']),
  makeItem('item_fm_02', 'cat_fitness_meals', 'FITNESS MEALS', 'Grilled Chicken Fillet | Brown Rice | Broccoli', 80.0, undefined, ['Halaal', 'Gluten-Free']),
  makeItem('item_fm_03', 'cat_fitness_meals', 'FITNESS MEALS', 'Grilled Chicken Fillet | Seasonal Vegetables | Broccoli', 80.0, undefined, ['Halaal', 'Gluten-Free', 'Low Carb']),
  makeItem('item_fm_04', 'cat_fitness_meals', 'FITNESS MEALS', 'Grilled Beef Fillet | Sweet Potato | Broccoli', 130.0, undefined, ['Halaal', 'Gluten-Free', 'Low Carb']),
  makeItem('item_fm_05', 'cat_fitness_meals', 'FITNESS MEALS', 'Grilled Beef Fillet | Brown Rice | Broccoli', 130.0, undefined, ['Halaal', 'Gluten-Free']),
  makeItem('item_fm_06', 'cat_fitness_meals', 'FITNESS MEALS', 'Grilled Beef Fillet | Seasonal Vegetables | Broccoli', 130.0, undefined, ['Halaal', 'Gluten-Free', 'Low Carb']),

  // 11. VEGAN MEALS (13 items)
  makeItem('item_vm_01', 'cat_vegan_meals', 'VEGAN MEALS', 'SALAD - Roasted Butternut', 80.0, 120.0, ['Vegan', 'Vegetarian', 'Gluten-Free']),
  makeItem('item_vm_02', 'cat_vegan_meals', 'VEGAN MEALS', 'SALAD - Vegetable and Couscous Salad', 80.0, 120.0, ['Vegan', 'Vegetarian']),
  makeItem('item_vm_03', 'cat_vegan_meals', 'VEGAN MEALS', 'SALAD - Green Salad', 80.0, 120.0, ['Vegan', 'Vegetarian', 'Gluten-Free']),
  makeItem('item_vm_04', 'cat_vegan_meals', 'VEGAN MEALS', 'SALAD - Potato Salad tossed in a Vinaigrette dressing', 80.0, 120.0, ['Vegan', 'Vegetarian', 'Gluten-Free']),
  makeItem('item_vm_05', 'cat_vegan_meals', 'VEGAN MEALS', 'PASTA - Spaghetti ala Courgette', 80.0, 120.0, ['Vegan', 'Vegetarian']),
  makeItem('item_vm_06', 'cat_vegan_meals', 'VEGAN MEALS', 'PASTA - Penne Arrabiata', 80.0, 120.0, ['Vegan', 'Vegetarian']),
  makeItem('item_vm_07', 'cat_vegan_meals', 'VEGAN MEALS', 'PASTA - Roasted Vegetable Penne', 80.0, 130.0, ['Vegan', 'Vegetarian']),
  makeItem('item_vm_08', 'cat_vegan_meals', 'VEGAN MEALS', 'PASTA - Butternut Napolitana Ravioli', 80.0, 140.0, ['Vegan', 'Vegetarian']),
  makeItem('item_vm_09', 'cat_vegan_meals', 'VEGAN MEALS', 'PASTA - Aubergine and Courgette Lasagne', 80.0, 140.0, ['Vegan', 'Vegetarian']),
  makeItem('item_vm_10', 'cat_vegan_meals', 'VEGAN MEALS', 'STIR-FRY - Vegetarian Stir-Fry', 80.0, 120.0, ['Vegan', 'Vegetarian']),
  makeItem('item_vm_11', 'cat_vegan_meals', 'VEGAN MEALS', 'POKE BOWL - Mediterranean', 80.0, 130.0, ['Vegan', 'Vegetarian']),
  makeItem('item_vm_12', 'cat_vegan_meals', 'VEGAN MEALS', 'SANDWICH - Mediterranean', 80.0, undefined, ['Vegan', 'Vegetarian']),
  makeItem('item_vm_13', 'cat_vegan_meals', 'VEGAN MEALS', 'SANDWICH - Humus & Roasted Vegetable', 80.0, undefined, ['Vegan', 'Vegetarian']),

  // 12. SOUPS (3 items)
  makeItem('item_sp_01', 'cat_soups', 'SOUPS', 'Ginger & Honey Butternut Soup', 80.0, 120.0, ['Vegetarian', 'Gluten-Free']),
  makeItem('item_sp_02', 'cat_soups', 'SOUPS', 'Pea, Tomato & Lentil Soup', 80.0, 120.0, ['Vegan', 'Vegetarian', 'Gluten-Free']),
  makeItem('item_sp_03', 'cat_soups', 'SOUPS', 'Barley and Vegetable Soup', 80.0, 120.0, ['Vegan', 'Vegetarian']),

  // 13. RAMEN BOWLS (4 items)
  makeItem('item_rb_01', 'cat_ramen_bowls', 'RAMEN BOWLS', 'Pulled Chicken Ramen', 80.0, 160.0, ['Halaal']),
  makeItem('item_rb_02', 'cat_ramen_bowls', 'RAMEN BOWLS', 'Slow Cooked Brisket Ramen', 80.0, 160.0, ['Halaal']),
  makeItem('item_rb_03', 'cat_ramen_bowls', 'RAMEN BOWLS', 'Tofu and Vegetable Ramen', 80.0, 160.0, ['Vegetarian', 'Vegan']),
  makeItem('item_rb_04', 'cat_ramen_bowls', 'RAMEN BOWLS', 'Roasted Pork Belly Ramen', 80.0, 160.0, []),

  // 14. PORK SPECIALITIES (4 items)
  makeItem('item_ps_01', 'cat_pork_specialities', 'PORK SPECIALITIES', 'Slow Cooked Pork Belly', 120.0, 200.0, []),
  makeItem('item_ps_02', 'cat_pork_specialities', 'PORK SPECIALITIES', 'Pork Bangers & Mash', 80.0, 140.0, []),
  makeItem('item_ps_03', 'cat_pork_specialities', 'PORK SPECIALITIES', 'Sweet & Sour Pork', 80.0, 140.0, []),
  makeItem('item_ps_04', 'cat_pork_specialities', 'PORK SPECIALITIES', 'Flame Grilled Pork Rashers', 80.0, 140.0, []),

  // 15. CHEF'S SPECIALITIES (1 item)
  makeItem('item_cs_01', 'cat_chefs_specialities', "CHEF'S SPECIALITIES", 'Chef’s Speciality (Menu to follow)', 80.0, 160.0, ['Halaal'], 'Chef’s premium signature creation for the week.'),

  // 16. FROM THE OCEAN (1 item)
  makeItem('item_oc_01', 'cat_from_the_ocean', 'FROM THE OCEAN', 'Ocean Catch (Menu to follow)', 80.0, 160.0, ['Halaal'], 'Fresh ocean line-fish and seafood specialty.'),
];

// Sample Initial Order History
export const MOCK_ORDER_HISTORY: OrderHistoryItem[] = [
  {
    id: 'ord_active_today',
    orderNumber: 'ORD-2026-0826-KCO',
    targetDeliveryDate: '2026-08-26',
    deliveryDateFormatted: 'Wednesday, 26 Aug 2026',
    deliverySlot: '12:00 PM Sharp',
    deliveryFloor: 'Floor 3 (Reception Pantry)',
    companyLocation: 'Intellect Design Arena • 11 Alice Lane, Building 1',
    items: [
      {
        id: 'ci_active_01',
        menuItem: MENU_ITEMS[0],
        quantity: 2,
        size: 'standard',
        allergyNotes: 'Severe peanut allergy',
        targetDeliveryDate: '2026-08-26',
        unitPrice: 80.0,
        totalPrice: 160.0,
      },
    ],
    itemSubtotal: 160.0,
    deliveryFee: 0.0,
    vatAmount: 20.87,
    totalPaid: 160.0,
    paymentMethod: 'Instant EFT',
    paymentReference: 'PF-EFT-9941029',
    status: 'kitchen_prepping',
    stage: 2,
    createdAt: '2026-08-24T09:15:00Z',
    itnVerifiedAt: '2026-08-24T09:15:12Z',
    taxInvoiceNumber: 'INV-KC-2608-0826',
  },
];
