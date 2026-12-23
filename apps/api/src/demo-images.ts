/**
 * Pictures for the demo menu, from Wikimedia Commons under free licences. The seed downloads each
 * one and stores it like an upload. Credits stay here, as the licences ask.
 */
export interface DemoImage {
  url: string;
  /** The file page, with the full licence and author. */
  source: string;
  author: string;
  license: string;
}

export const DEMO_IMAGES: Partial<Record<string, DemoImage>> = {
  espresso: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/Karl_chor_2015-03-13_%28Unsplash%29.jpg/1280px-Karl_chor_2015-03-13_%28Unsplash%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Karl_chor_2015-03-13_(Unsplash).jpg',
    author: 'karl chor karlchor',
    license: 'CC0',
  },
  americano: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e5/Flickr_-_cyclonebill_-_Kaffe_%282%29.jpg/1280px-Flickr_-_cyclonebill_-_Kaffe_%282%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Flickr_-_cyclonebill_-_Kaffe_(2).jpg',
    author: 'cyclonebill',
    license: 'CC BY-SA 2.0',
  },
  cappuccino: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/1/1a/Cappuccino_Cup_%2843817942%29.jpeg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled',
    source: 'https://commons.wikimedia.org/wiki/File:Cappuccino_Cup_(43817942).jpeg',
    author: 'Theerawat Sangprakarn',
    license: 'CC BY 3.0',
  },
  latte: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/80/Athena_Lam_2016_%28Unsplash%29.jpg/1280px-Athena_Lam_2016_%28Unsplash%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Athena_Lam_2016_(Unsplash).jpg',
    author: 'Athena Lam thecupandtheroad',
    license: 'CC0',
  },
  flatwhite: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/08/Flat_white.jpg/1280px-Flat_white.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Flat_white.jpg',
    author: 'Ashley Van Haeften',
    license: 'CC BY 2.0',
  },
  icedlatte: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d8/Blue_Bottle%2C_Kyoto_Style_Ice_Coffee_%285909775445%29.jpg/1280px-Blue_Bottle%2C_Kyoto_Style_Ice_Coffee_%285909775445%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source:
      'https://commons.wikimedia.org/wiki/File:Blue_Bottle,_Kyoto_Style_Ice_Coffee_(5909775445).jpg',
    author: 'Kenny Louie from Vancouver, Canada',
    license: 'CC BY 2.0',
  },
  icedamericano: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e0/Cup_of_latte_with_straw_%28Unsplash%29.jpg/1280px-Cup_of_latte_with_straw_%28Unsplash%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Cup_of_latte_with_straw_(Unsplash).jpg',
    author: 'Thomas Vimare vimarethomas',
    license: 'CC0',
  },
  frappe: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Ceremonial_Grade_Matcha_Frappe_%28no_coffee%29_and_Pumpkin_Spice_Frappe_%28blended_with_espresso%29_-_Brooklands_Cafe_2026-09-23.jpg/1280px-Ceremonial_Grade_Matcha_Frappe_%28no_coffee%29_and_Pumpkin_Spice_Frappe_%28blended_with_espresso%29_-_Brooklands_Cafe_2026-09-23.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source:
      'https://commons.wikimedia.org/wiki/File:Ceremonial_Grade_Matcha_Frappe_(no_coffee)_and_Pumpkin_Spice_Frappe_(blended_with_espresso)_-_Brooklands_Cafe_2026-09-23.jpg',
    author: 'Andy Li',
    license: 'CC0',
  },
  coldbrew: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f1/Beef_tripe_in_a_satay_sauce_with_rice%2C_and_iced_black_coffee_with_lemon%2C_Hung_Lee_Restaurant%2C_Kowloon%2C_Hong_Kong_-_20130811.jpg/1280px-Beef_tripe_in_a_satay_sauce_with_rice%2C_and_iced_black_coffee_with_lemon%2C_Hung_Lee_Restaurant%2C_Kowloon%2C_Hong_Kong_-_20130811.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source:
      'https://commons.wikimedia.org/wiki/File:Beef_tripe_in_a_satay_sauce_with_rice,_and_iced_black_coffee_with_lemon,_Hung_Lee_Restaurant,_Kowloon,_Hong_Kong_-_20130811.jpg',
    author: 'Smuconlaw.',
    license: 'CC BY-SA 3.0',
  },
  affogato: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/17/Vinoteca%2C_Smithfield%2C_London_%284485849609%29.jpg/1280px-Vinoteca%2C_Smithfield%2C_London_%284485849609%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Vinoteca,_Smithfield,_London_(4485849609).jpg',
    author: 'Ewan Munro from London, UK',
    license: 'CC BY-SA 2.0',
  },
  blacktea: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f0/Turkish_tea.jpg/1280px-Turkish_tea.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Turkish_tea.jpg',
    author: 'No machine-readable author provided. Bertilvidet~commonswiki assumed (based on c',
    license: 'CC BY 2.5',
  },
  greentea: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/45/Sencha_Japanisch_Gr%C3%BCntee_frisch_aufgebr%C3%BCht_in_Wagenfeld_Tasse_und_dazugehoeriger_Kanne_von_Jenaglas.jpg/1280px-Sencha_Japanisch_Gr%C3%BCntee_frisch_aufgebr%C3%BCht_in_Wagenfeld_Tasse_und_dazugehoeriger_Kanne_von_Jenaglas.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source:
      'https://commons.wikimedia.org/wiki/File:Sencha_Japanisch_Gr%C3%BCntee_frisch_aufgebr%C3%BCht_in_Wagenfeld_Tasse_und_dazugehoeriger_Kanne_von_Jenaglas.jpg',
    author: 'soultea.de/André Helbig',
    license: 'CC BY-SA 3.0',
  },
  minttea: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ed/Muntthee_02.JPG/1280px-Muntthee_02.JPG?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Muntthee_02.JPG',
    author: 'Onderwijsgek',
    license: 'CC BY-SA 3.0',
  },
  chai: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/11/Masala_Tea_2.jpg/1280px-Masala_Tea_2.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Masala_Tea_2.jpg',
    author: 'Gaurav Dhwaj Khadka',
    license: 'CC BY-SA 4.0',
  },
  matcha: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/86/Kurayoshi_Utsubuki_park10st3200.jpg/1280px-Kurayoshi_Utsubuki_park10st3200.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Kurayoshi_Utsubuki_park10st3200.jpg',
    author: '663highland',
    license: 'CC BY 2.5',
  },
  hotchoc: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/38/Hot_Chocolate_in_December.jpg/1280px-Hot_Chocolate_in_December.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Hot_Chocolate_in_December.jpg',
    author: 'Emna Mizouni',
    license: 'CC BY-SA 4.0',
  },
  salep: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Sahlab_with_crushed_pistachio_and_cinnamon.jpg/1280px-Sahlab_with_crushed_pistachio_and_cinnamon.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source:
      'https://commons.wikimedia.org/wiki/File:Sahlab_with_crushed_pistachio_and_cinnamon.jpg',
    author: 'Maor X',
    license: 'CC BY-SA 4.0',
  },
  turmeric: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/4/47/Ginger_Tea.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled',
    source: 'https://commons.wikimedia.org/wiki/File:Ginger_Tea.jpg',
    author: 'Neha Sonal',
    license: 'CC BY-SA 4.0',
  },
  gingertea: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dd/Ginger_tea-01.jpg/1280px-Ginger_tea-01.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Ginger_tea-01.jpg',
    author: 'Gleb from St.Petersburg, Russia',
    license: 'CC BY 2.0',
  },
  babyccino: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/da/IMAGES-121.jpg/1280px-IMAGES-121.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:IMAGES-121.jpg',
    author: 'Antony Trivet',
    license: 'CC BY-SA 4.0',
  },
  lemonade: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/30/Chanhmuoiglass.jpg/1280px-Chanhmuoiglass.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Chanhmuoiglass.jpg',
    author: 'Flickr user: Front Studio ( https://www.flickr.com/photos/frontstudio/ )',
    license: 'CC BY 2.0',
  },
  strawlemon: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2e/Bistro_Jeanty_-_April_2025_-_Sarah_Stierch_03.jpg/1280px-Bistro_Jeanty_-_April_2025_-_Sarah_Stierch_03.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source:
      'https://commons.wikimedia.org/wiki/File:Bistro_Jeanty_-_April_2025_-_Sarah_Stierch_03.jpg',
    author: 'Missvain',
    license: 'CC0',
  },
  mojito: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c1/Mojito_%287374051598%29.jpg/1280px-Mojito_%287374051598%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Mojito_(7374051598).jpg',
    author: 'Andrés Nieto Porras from Palma de Mallorca, España',
    license: 'CC BY-SA 2.0',
  },
  passion: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/77/Jugo_de_mango_y_guan%C3%A1bana.jpeg/1280px-Jugo_de_mango_y_guan%C3%A1bana.jpeg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Jugo_de_mango_y_guan%C3%A1bana.jpeg',
    author: 'Xemenendura',
    license: 'CC BY-SA 3.0',
  },
  orange: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3f/Halffullorhalfempty.jpg/1280px-Halffullorhalfempty.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Halffullorhalfempty.jpg',
    author: 'LuciaSofo',
    license: 'Public domain',
  },
  banana: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b4/Bananas_Foster_Shake_-_Good_Stuff_Eatery.jpg/1280px-Bananas_Foster_Shake_-_Good_Stuff_Eatery.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Bananas_Foster_Shake_-_Good_Stuff_Eatery.jpg',
    author: 'Kim',
    license: 'CC BY-SA 2.0',
  },
  berry: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/96/Breakfast_%284386326933%29.jpg/1280px-Breakfast_%284386326933%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Breakfast_(4386326933).jpg',
    author: 'Katrin Gilger',
    license: 'CC BY-SA 2.0',
  },
  mango: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/15/Mangga_gedong_mango_juice.JPG/1280px-Mangga_gedong_mango_juice.JPG?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Mangga_gedong_mango_juice.JPG',
    author: 'Midori',
    license: 'CC BY-SA 3.0',
  },
  chocshake: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ce/Batido_en_cadena_de_restaurantes_Johnny_Rockets_%28Los_Angeles%2C_California%29.jpg/1280px-Batido_en_cadena_de_restaurantes_Johnny_Rockets_%28Los_Angeles%2C_California%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source:
      'https://commons.wikimedia.org/wiki/File:Batido_en_cadena_de_restaurantes_Johnny_Rockets_(Los_Angeles,_California).jpg',
    author: 'Jesusbella',
    license: 'CC BY-SA 4.0',
  },
  vanshake: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/56/Vanilla_milkshake_at_Lunchbox_Laboratories.jpg/1280px-Vanilla_milkshake_at_Lunchbox_Laboratories.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source:
      'https://commons.wikimedia.org/wiki/File:Vanilla_milkshake_at_Lunchbox_Laboratories.jpg',
    author: 'jencu from bay area, usa',
    license: 'CC BY 2.0',
  },
  cheesecake: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/46/Caf%C3%A9sp%C3%A9culoos_cheesecake.jpg/1280px-Caf%C3%A9sp%C3%A9culoos_cheesecake.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Caf%C3%A9sp%C3%A9culoos_cheesecake.jpg',
    author: 'Isabelle Palatin',
    license: 'CC BY-SA 2.0',
  },
  tiramisu: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/72/A_serving_of_tiramisu_dusted_with_cacao.jpg/1280px-A_serving_of_tiramisu_dusted_with_cacao.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:A_serving_of_tiramisu_dusted_with_cacao.jpg',
    author: 'Hungry Dudes',
    license: 'CC BY 2.0',
  },
  choccake: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3f/00_Chocolate_Cake.jpg/1280px-00_Chocolate_Cake.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:00_Chocolate_Cake.jpg',
    author: 'Ralph Daily',
    license: 'CC BY 2.0',
  },
  carrot: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5e/BdayCarrotcake.jpg/1280px-BdayCarrotcake.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:BdayCarrotcake.jpg',
    author: 'TheGreatGlobetrotter',
    license: 'CC BY-SA 3.0',
  },
  redvelvet: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/13/Red_velvet_cake_slice.jpg/1280px-Red_velvet_cake_slice.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Red_velvet_cake_slice.jpg',
    author: 'Flickr user ~Twon~ : https://www.flickr.com/photos/twon/',
    license: 'CC BY 2.0',
  },
  croissant: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/eb/Breakfast2.jpg/1280px-Breakfast2.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Breakfast2.jpg',
    author: 'Kklerks',
    license: 'CC BY-SA 3.0',
  },
  choccroissant: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5f/Pain_au_chocolat_Luc_Viatour.jpg/1280px-Pain_au_chocolat_Luc_Viatour.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Pain_au_chocolat_Luc_Viatour.jpg',
    author: 'Luc Viatour',
    license: 'CC BY-SA 3.0',
  },
  cinnamon: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/96/2009_Cinnabon_clone.jpg/1280px-2009_Cinnabon_clone.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:2009_Cinnabon_clone.jpg',
    author: 'mbaylor',
    license: 'CC BY 2.0',
  },
  muffin: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Bread_basket_%283854269312%29.jpg/1280px-Bread_basket_%283854269312%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Bread_basket_(3854269312).jpg',
    author: 'Jeremy Noble from St. Paul, United States',
    license: 'CC BY 2.0',
  },
  macaron: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a9/Closeup_of_macarons%2C_August_2009.jpg/1280px-Closeup_of_macarons%2C_August_2009.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Closeup_of_macarons,_August_2009.jpg',
    author: 'Jeppestown',
    license: 'CC BY-SA 2.0',
  },
  omelette: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/a/a9/2707796094_1b7a69b430.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled',
    source: 'https://commons.wikimedia.org/wiki/File:2707796094_1b7a69b430.jpg',
    author: 'Javier Lastras from España/Spain',
    license: 'CC BY 2.0',
  },
  avotoast: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6c/Avocado_toast_in_Stockholm%2C_Sweden.jpg/1280px-Avocado_toast_in_Stockholm%2C_Sweden.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Avocado_toast_in_Stockholm,_Sweden.jpg',
    author: 'Jami430',
    license: 'CC BY-SA 4.0',
  },
  pancakes: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/95/Abby%27s_favourite_food_2013-11-09_02-50.jpg/1280px-Abby%27s_favourite_food_2013-11-09_02-50.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Abby%27s_favourite_food_2013-11-09_02-50.jpg',
    author: 'User:Amazballs',
    license: 'CC BY-SA 3.0',
  },
  granola: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7d/Granola03242006.JPG/1280px-Granola03242006.JPG?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Granola03242006.JPG',
    author: 'No machine-readable author provided. Miskatonic assumed (based on copyright clai',
    license: 'CC BY 2.5',
  },
  shakshuka: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ea/Israelsk_shakshuka_%2821._oktober_2018%29.jpg/1280px-Israelsk_shakshuka_%2821._oktober_2018%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Israelsk_shakshuka_(21._oktober_2018).jpg',
    author: 'Kjetil Ree',
    license: 'CC BY-SA 3.0',
  },
  club: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/b/bd/Club-sandwich.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled',
    source: 'https://commons.wikimedia.org/wiki/File:Club-sandwich.jpg',
    author: 'Memm',
    license: 'CC BY 3.0',
  },
  panini: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/ff/Grilled_ham_and_cheese_sandwich.jpg/1280px-Grilled_ham_and_cheese_sandwich.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Grilled_ham_and_cheese_sandwich.jpg',
    author: '24 WA GN 24',
    license: 'CC BY-SA 3.0',
  },
  tuna: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6d/Tuna_olive_and_avocado_sandwich.jpg/1280px-Tuna_olive_and_avocado_sandwich.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Tuna_olive_and_avocado_sandwich.jpg',
    author: 'Richard Masoner',
    license: 'CC BY-SA 2.0',
  },
  caprese: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/31/Tramezzino_%285268587628%29.jpg/1280px-Tramezzino_%285268587628%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:Tramezzino_(5268587628).jpg',
    author: '°linda°!°',
    license: 'CC BY 2.0',
  },
  bagel: {
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c3/20090424_Bagels_002.JPG/1280px-20090424_Bagels_002.JPG?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    source: 'https://commons.wikimedia.org/wiki/File:20090424_Bagels_002.JPG',
    author: 'Politikaner',
    license: 'CC BY-SA 3.0',
  },
};
