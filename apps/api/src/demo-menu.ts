import type { Allergen } from '@qrpay/shared';

/** Azerbaijani, English and Russian. */
export type Name = [az: string, en: string, ru: string];

export interface DemoItem {
  /** The key of its picture in DEMO_IMAGES. */
  key: string;
  name: Name;
  description: Name;
  /** In qəpik. */
  price: number;
  allergens?: Allergen[];
  /** Adds the size group, and for milk drinks the milk group. */
  options?: ('sizes' | 'milk')[];
}

export interface DemoCategory {
  name: Name;
  subcategories: { name: Name; items: DemoItem[] }[];
}

export const text = ([az, en, ru]: Name) => ({ az, en, ru });

export const SIZES = {
  name: text(['Ölçü', 'Size', 'Размер']),
  minSelect: 1,
  maxSelect: 1,
  options: [
    { name: text(['Kiçik', 'Small', 'Маленький']), price: 0 },
    { name: text(['Orta', 'Medium', 'Средний']), price: 100 },
    { name: text(['Böyük', 'Large', 'Большой']), price: 200 },
  ],
};

export const MILK = {
  name: text(['Süd', 'Milk', 'Молоко']),
  minSelect: 0,
  maxSelect: 1,
  options: [
    { name: text(['Laktozasız süd', 'Lactose-free milk', 'Безлактозное молоко']), price: 80 },
    { name: text(['Yulaf südü', 'Oat milk', 'Овсяное молоко']), price: 120 },
    { name: text(['Badam südü', 'Almond milk', 'Миндальное молоко']), price: 120 },
  ],
};

/** 5 categories, 10 subcategories, 50 items. */
export const DEMO_MENU: DemoCategory[] = [
  {
    name: ['Qəhvə', 'Coffee', 'Кофе'],
    subcategories: [
      {
        name: ['İsti qəhvə', 'Hot coffee', 'Горячий кофе'],
        items: [
          {
            key: 'espresso',
            name: ['Espresso', 'Espresso', 'Эспрессо'],
            description: [
              'Təzə üyüdülmüş Arabica dənələrindən hazırlanan qatı və ətirli espresso. Üzərində qızılı krema, sonunda yüngül şokolad və qoz dadı qalır.',
              'A rich, aromatic shot pulled from freshly ground Arabica beans. A golden crema on top and a gentle finish of chocolate and nuts.',
              'Насыщенный ароматный эспрессо из свежемолотой арабики. Золотистая крема сверху и мягкое послевкусие шоколада и ореха.',
            ],
            price: 350,
          },
          {
            key: 'americano',
            name: ['Amerikano', 'Americano', 'Американо'],
            description: [
              'İsti su ilə uzadılmış ikiqat espresso — yumşaq, amma dolğun dadlı. Gün boyu yavaş-yavaş içmək üçün ideal seçimdir.',
              'A double espresso lengthened with hot water: mellow yet full-bodied. Made for slow sipping through the day.',
              'Двойной эспрессо, разбавленный горячей водой: мягкий, но насыщенный. Идеален, чтобы неспешно пить в течение дня.',
            ],
            price: 400,
            options: ['sizes'],
          },
          {
            key: 'cappuccino',
            name: ['Kapuçino', 'Cappuccino', 'Капучино'],
            description: [
              'Espresso, isti süd və qalın, məxməri süd köpüyünün klassik balansı. İstəsəniz üzərinə darçın və ya kakao səpirik.',
              'The classic balance of espresso, steamed milk and a thick, velvety foam. Ask for a dusting of cinnamon or cocoa on top.',
              'Классический баланс эспрессо, горячего молока и густой бархатной пены. По желанию посыплем корицей или какао.',
            ],
            price: 550,
            allergens: ['milk'],
            options: ['sizes', 'milk'],
          },
          {
            key: 'latte',
            name: ['Latte', 'Latte', 'Латте'],
            description: [
              'Bol süd və nazik köpüklə hazırlanan yumşaq, kremli qəhvə. Barista hər fincanın üzərinə latte-art çəkir.',
              'A smooth, creamy coffee with plenty of milk and a fine layer of foam. Our baristas finish every cup with latte art.',
              'Мягкий сливочный кофе с большим количеством молока и тонкой пеной. Бариста украшает каждую чашку латте-артом.',
            ],
            price: 600,
            allergens: ['milk'],
            options: ['sizes', 'milk'],
          },
          {
            key: 'flatwhite',
            name: ['Flat White', 'Flat White', 'Флэт уайт'],
            description: [
              'İkiqat ristretto və nazik, məxməri süd köpüyü — lattedən güclü, kapuçinodan yumşaq. Qəhvənin dadını hiss etmək istəyənlər üçün.',
              'A double ristretto with thin, velvety microfoam: stronger than a latte, softer than a cappuccino. For those who want to taste the coffee.',
              'Двойной ристретто с тонкой бархатной молочной пеной: крепче латте, мягче капучино. Для тех, кто хочет чувствовать вкус кофе.',
            ],
            price: 600,
            allergens: ['milk'],
            options: ['milk'],
          },
        ],
      },
      {
        name: ['Soyuq qəhvə', 'Iced coffee', 'Холодный кофе'],
        items: [
          {
            key: 'icedlatte',
            name: ['Buzlu latte', 'Iced latte', 'Айс латте'],
            description: [
              'Buz üzərinə tökülmüş espresso və soyuq süd. İsti günlərdə sərinləşdirən, yüngül və kremli içki.',
              'Espresso and cold milk poured over ice. Light, creamy and refreshing on a warm day.',
              'Эспрессо и холодное молоко со льдом. Лёгкий, сливочный и освежающий напиток для жаркого дня.',
            ],
            price: 650,
            allergens: ['milk'],
            options: ['sizes', 'milk'],
          },
          {
            key: 'icedamericano',
            name: ['Buzlu amerikano', 'Iced americano', 'Айс американо'],
            description: [
              'Buz və soyuq su ilə təravətli ikiqat espresso. Şəkərsiz və südsüz — qəhvənin təmiz dadı.',
              'A double espresso over ice and cold water. No sugar, no milk: just the clean taste of coffee.',
              'Двойной эспрессо со льдом и холодной водой. Без сахара и молока — чистый вкус кофе.',
            ],
            price: 450,
            options: ['sizes'],
          },
          {
            key: 'frappe',
            name: ['Frappe', 'Frappé', 'Фраппе'],
            description: [
              'Buzla birlikdə çalınmış qəhvə, üzərində çırpılmış qaymaq. Yayın ən sevilən soyuq qəhvə kokteyli.',
              'Coffee blended with ice and crowned with whipped cream. A summer favourite among iced coffees.',
              'Кофе, взбитый со льдом, со взбитыми сливками сверху. Любимый летний холодный кофе.',
            ],
            price: 700,
            allergens: ['milk'],
            options: ['sizes', 'milk'],
          },
          {
            key: 'coldbrew',
            name: ['Cold Brew', 'Cold Brew', 'Колд брю'],
            description: [
              'Soyuq suda 18 saat dəmlənən qəhvə — yumşaq, şirinə çalan və az turşulu. Buzla verilir, istəsəniz bir az süd əlavə edirik.',
              'Steeped in cold water for 18 hours: smooth, naturally sweet and low in acidity. Served over ice, with a splash of milk if you like.',
              'Кофе, настоянный в холодной воде 18 часов: мягкий, сладковатый и с низкой кислотностью. Подаём со льдом, по желанию — с молоком.',
            ],
            price: 600,
            options: ['sizes'],
          },
          {
            key: 'affogato',
            name: ['Affoqato', 'Affogato', 'Аффогато'],
            description: [
              'Bir top vanilli dondurmanın üzərinə tökülən isti espresso. Desertlə qəhvənin ən sadə və ən dadlı görüşü.',
              'Hot espresso poured over a scoop of vanilla ice cream. The simplest, tastiest meeting of coffee and dessert.',
              'Горячий эспрессо, вылитый на шарик ванильного мороженого. Самая простая и вкусная встреча кофе и десерта.',
            ],
            price: 700,
            allergens: ['milk', 'eggs'],
          },
        ],
      },
    ],
  },
  {
    name: ['Çay və isti içkilər', 'Tea & hot drinks', 'Чай и горячие напитки'],
    subcategories: [
      {
        name: ['Çaylar', 'Teas', 'Чаи'],
        items: [
          {
            key: 'blacktea',
            name: ['Armudu stəkanda qara çay', 'Black tea', 'Чёрный чай'],
            description: [
              'Armudu stəkanda verilən klassik Azərbaycan çayı. Yanında limon, qənd və ev mürəbbəsi gəlir.',
              'Classic Azerbaijani tea served in a pear-shaped armudu glass. Comes with lemon, sugar cubes and homemade jam.',
              'Классический азербайджанский чай в стакане-армуду. Подаётся с лимоном, кусковым сахаром и домашним вареньем.',
            ],
            price: 300,
          },
          {
            key: 'greentea',
            name: ['Yaşıl çay', 'Green tea', 'Зелёный чай'],
            description: [
              'Yarpaq yaşıl çay — yüngül, təravətli və ot ətirli. Ağır yeməkdən sonra və ya günün ortasında yaxşı gedir.',
              'Loose-leaf green tea: light, fresh and grassy. Lovely after a meal or in the middle of the day.',
              'Листовой зелёный чай: лёгкий, свежий, с травянистым ароматом. Хорош после еды или в середине дня.',
            ],
            price: 350,
          },
          {
            key: 'minttea',
            name: ['Nanəli çay', 'Mint tea', 'Мятный чай'],
            description: [
              'Təzə nanə yarpaqları ilə dəmlənən ətirli çay. Sakitləşdirir və həzmə kömək edir.',
              'Brewed with a handful of fresh mint leaves. Soothing, fragrant and kind to digestion.',
              'Заваривается с горстью свежих листьев мяты. Успокаивает, ароматен и помогает пищеварению.',
            ],
            price: 400,
          },
          {
            key: 'chai',
            name: ['Masala çay latte', 'Masala chai latte', 'Масала чай латте'],
            description: [
              'Darçın, hil, zəncəfil və mixəklə dəmlənən ədviyyatlı südlü çay. Soyuq günlərdə içinizi isidir.',
              'Black tea simmered with cinnamon, cardamom, ginger and cloves, then topped with steamed milk. Warms you up on cold days.',
              'Чёрный чай с корицей, кардамоном, имбирём и гвоздикой, с горячим молоком. Согревает в холодные дни.',
            ],
            price: 550,
            allergens: ['milk'],
            options: ['milk'],
          },
          {
            key: 'matcha',
            name: ['Matça latte', 'Matcha latte', 'Матча латте'],
            description: [
              'Yapon matça tozu isti süd ilə çalınır — kremli, yüngül acımtıl və parlaq yaşıl. Qəhvəsiz, amma enerji verən seçim.',
              'Japanese matcha whisked with steamed milk: creamy, gently bitter and bright green. Energy without the coffee.',
              'Японский матча, взбитый с горячим молоком: сливочный, с лёгкой горчинкой и ярко-зелёный. Бодрит без кофе.',
            ],
            price: 700,
            allergens: ['milk'],
            options: ['milk'],
          },
        ],
      },
      {
        name: ['Digər isti içkilər', 'Other hot drinks', 'Другие горячие напитки'],
        items: [
          {
            key: 'hotchoc',
            name: ['İsti şokolad', 'Hot chocolate', 'Горячий шоколад'],
            description: [
              'İsti südə əridilmiş Belçika şokoladı — qatı, məxməri və çox şokoladlı. Üzərinə marşmallou və ya qaymaq əlavə edə bilərik.',
              'Belgian chocolate melted into hot milk: thick, velvety and deeply chocolatey. Add marshmallows or whipped cream if you like.',
              'Бельгийский шоколад, растопленный в горячем молоке: густой, бархатный и очень шоколадный. Можно добавить маршмеллоу или сливки.',
            ],
            price: 550,
            allergens: ['milk', 'soy'],
            options: ['sizes', 'milk'],
          },
          {
            key: 'salep',
            name: ['Səhləb', 'Salep', 'Салеп'],
            description: [
              'Səhləb kökü ilə hazırlanan qatı, isti süd içkisi, üzərinə darçın səpilir. Qış axşamlarının ənənəvi ləzzəti.',
              'A thick, warm milk drink made with orchid-root salep and dusted with cinnamon. A traditional winter evening treat.',
              'Густой тёплый молочный напиток из салепа, посыпанный корицей. Традиционное лакомство зимних вечеров.',
            ],
            price: 500,
            allergens: ['milk'],
          },
          {
            key: 'turmeric',
            name: ['Zerdeçallı latte', 'Turmeric latte', 'Куркума латте'],
            description: [
              'Zerdeçal, zəncəfil, darçın və bal ilə "qızıl süd". Yumşaq, ədviyyatlı və kofeinsiz.',
              'Golden milk with turmeric, ginger, cinnamon and honey. Gentle, spiced and caffeine-free.',
              '«Золотое молоко» с куркумой, имбирём, корицей и мёдом. Мягкое, пряное и без кофеина.',
            ],
            price: 550,
            allergens: ['milk'],
            options: ['milk'],
          },
          {
            key: 'gingertea',
            name: ['Zəncəfil, limon və bal', 'Ginger, lemon & honey', 'Имбирь, лимон и мёд'],
            description: [
              'Təzə zəncəfil, limon və bal ilə isti dəmləmə. Soyuqdəymədə və yorğun günlərdə əvəzolunmazdır.',
              'A warming brew of fresh ginger, lemon and honey. Just right when you have a cold or a long day behind you.',
              'Согревающий напиток из свежего имбиря, лимона и мёда. То, что нужно при простуде или после долгого дня.',
            ],
            price: 450,
          },
          {
            key: 'babyccino',
            name: ['Bebiçino', 'Babyccino', 'Бебичино'],
            description: [
              'Uşaqlar üçün kakao səpilmiş isti süd köpüyü, yanında marşmallou. Qəhvəsiz, böyüklərin fincanına bənzəyən balaca içki.',
              'Warm frothy milk dusted with cocoa, with a marshmallow on the side. A coffee-free little cup just like the grown-ups have.',
              'Тёплая молочная пена с какао и маршмеллоу для детей. Без кофе, но совсем как у взрослых.',
            ],
            price: 250,
            allergens: ['milk'],
          },
        ],
      },
    ],
  },
  {
    name: ['Soyuq içkilər', 'Cold drinks', 'Холодные напитки'],
    subcategories: [
      {
        name: ['Limonadlar və şirələr', 'Lemonades & juices', 'Лимонады и соки'],
        items: [
          {
            key: 'lemonade',
            name: ['Ev limonadı', 'Homemade lemonade', 'Домашний лимонад'],
            description: [
              'Təzə sıxılmış limon, nanə və buzla hazırlanan ev limonadı. Turş-şirin, sərin və təbii.',
              'Freshly squeezed lemons, mint and ice. Sweet, tart, cold and all natural.',
              'Свежевыжатый лимон, мята и лёд. Кисло-сладкий, холодный и натуральный.',
            ],
            price: 500,
            options: ['sizes'],
          },
          {
            key: 'strawlemon',
            name: ['Çiyələkli limonad', 'Strawberry lemonade', 'Клубничный лимонад'],
            description: [
              'Ev limonadına təzə çiyələk püresi əlavə edirik. Meyvəli, parlaq və yayın dadında.',
              'Our homemade lemonade with fresh strawberry purée. Fruity, bright and tasting of summer.',
              'Наш домашний лимонад со свежим клубничным пюре. Фруктовый, яркий, со вкусом лета.',
            ],
            price: 550,
            options: ['sizes'],
          },
          {
            key: 'mojito',
            name: ['Alkoqolsuz mojito', 'Virgin mojito', 'Безалкогольный мохито'],
            description: [
              'Laym, təzə nanə, qamış şəkəri və qazlı su — spirtsiz klassik mohito. Hər dəfə yerində əzilərək hazırlanır.',
              'Lime, fresh mint, cane sugar and soda: the alcohol-free classic. Muddled to order every time.',
              'Лайм, свежая мята, тростниковый сахар и содовая — безалкогольная классика. Готовим при вас.',
            ],
            price: 600,
          },
          {
            key: 'passion',
            name: ['Marakuyalı limonad', 'Passion fruit lemonade', 'Лимонад с маракуйей'],
            description: [
              'Marakuya, laym və qazlı su ilə tropik limonad. Ekzotik ətirli və yüngül turş.',
              'A tropical lemonade with passion fruit, lime and sparkling water. Exotic, fragrant and pleasantly tart.',
              'Тропический лимонад с маракуйей, лаймом и газированной водой. Экзотичный, ароматный, с приятной кислинкой.',
            ],
            price: 600,
          },
          {
            key: 'orange',
            name: ['Təzə portağal şirəsi', 'Fresh orange juice', 'Свежий апельсиновый сок'],
            description: [
              'Sifarişlə təzə portağallardan sıxılır, şəkər əlavə edilmir. Səhərə vitaminlə başlamaq üçün.',
              'Squeezed to order from fresh oranges, with no added sugar. A vitamin-rich start to the morning.',
              'Выжимаем из свежих апельсинов при заказе, без сахара. Витаминное начало утра.',
            ],
            price: 650,
          },
        ],
      },
      {
        name: ['Smuzi və şeyklər', 'Smoothies & shakes', 'Смузи и шейки'],
        items: [
          {
            key: 'banana',
            name: ['Bananlı smuzi', 'Banana smoothie', 'Банановый смузи'],
            description: [
              'Banan, yoqurt və bal ilə qatı, kremli smuzi. Toxluq verir, səhər yeməyini əvəz edə bilər.',
              'Banana, yoghurt and honey blended thick and creamy. Filling enough to stand in for breakfast.',
              'Банан, йогурт и мёд — густой сливочный смузи. Сытный, может заменить завтрак.',
            ],
            price: 650,
            allergens: ['milk'],
          },
          {
            key: 'berry',
            name: ['Giləmeyvə smuzisi', 'Berry smoothie', 'Ягодный смузи'],
            description: [
              'Moruq, qaragilə və çiyələkdən hazırlanan təravətli smuzi. Antioksidantla zəngin, təbii şirin.',
              'Raspberries, blueberries and strawberries blended into a fresh smoothie. Rich in antioxidants and naturally sweet.',
              'Малина, черника и клубника в свежем смузи. Богат антиоксидантами и естественно сладкий.',
            ],
            price: 700,
            allergens: ['milk'],
          },
          {
            key: 'mango',
            name: ['Mango smuzi', 'Mango smoothie', 'Смузи манго'],
            description: [
              'Yetişmiş manqo portağal şirəsi ilə çalınır. Parlaq, tropik və günəşli dad.',
              'Ripe mango blended with orange juice. Bright, tropical and sunny.',
              'Спелое манго, взбитое с апельсиновым соком. Яркий, тропический, солнечный вкус.',
            ],
            price: 750,
          },
          {
            key: 'chocshake',
            name: ['Şokoladlı milkşeyk', 'Chocolate milkshake', 'Шоколадный милкшейк'],
            description: [
              'Şokoladlı dondurma və süd ilə çalınan qatı milkşeyk, üzərində çırpılmış qaymaq. Şokolad sevənlər üçün.',
              'Chocolate ice cream and milk blended thick, with whipped cream on top. One for chocolate lovers.',
              'Густой милкшейк из шоколадного мороженого и молока со взбитыми сливками. Для любителей шоколада.',
            ],
            price: 700,
            allergens: ['milk', 'eggs', 'soy'],
          },
          {
            key: 'vanshake',
            name: ['Vanilli milkşeyk', 'Vanilla milkshake', 'Ванильный милкшейк'],
            description: [
              'Vanilli dondurma və süddən klassik milkşeyk. Sadə, kremli və uşaqların da sevimlisi.',
              'Vanilla ice cream blended with milk: the classic shake. Simple, creamy and a children’s favourite too.',
              'Классический милкшейк из ванильного мороженого и молока. Простой, сливочный и любимый детьми.',
            ],
            price: 650,
            allergens: ['milk', 'eggs'],
          },
        ],
      },
    ],
  },
  {
    name: ['Desertlər', 'Desserts', 'Десерты'],
    subcategories: [
      {
        name: ['Tortlar', 'Cakes', 'Торты'],
        items: [
          {
            key: 'cheesecake',
            name: ['Çizkeyk', 'Cheesecake', 'Чизкейк'],
            description: [
              'Xırtıldayan peçenye əsası üzərində kremli pendir doldurması. Giləmeyvə sousu ilə verilir.',
              'A creamy cheese filling on a crunchy biscuit base. Served with a berry sauce.',
              'Нежная сырная начинка на хрустящей песочной основе. Подаётся с ягодным соусом.',
            ],
            price: 800,
            allergens: ['milk', 'eggs', 'gluten'],
          },
          {
            key: 'tiramisu',
            name: ['Tiramisu', 'Tiramisu', 'Тирамису'],
            description: [
              'Espressoya isladılmış savoyardi peçenyesi və maskarpone kremi, üzərində kakao. Hər səhər təzə hazırlanır.',
              'Coffee-soaked savoiardi layered with mascarpone cream and finished with cocoa. Made fresh every morning.',
              'Савоярди, пропитанные эспрессо, с кремом маскарпоне и какао. Готовим свежим каждое утро.',
            ],
            price: 800,
            allergens: ['milk', 'eggs', 'gluten'],
          },
          {
            key: 'choccake',
            name: ['Şokoladlı tort', 'Chocolate cake', 'Шоколадный торт'],
            description: [
              'Nəm şokoladlı biskvit və tünd şokolad kremi qatları. Bir fincan espresso ilə mükəmməl gedir.',
              'Moist chocolate sponge layered with dark chocolate cream. Perfect with a cup of espresso.',
              'Влажный шоколадный бисквит со слоями крема из тёмного шоколада. Идеален с чашкой эспрессо.',
            ],
            price: 750,
            allergens: ['milk', 'eggs', 'gluten', 'soy'],
          },
          {
            key: 'carrot',
            name: ['Yerkökü tortu', 'Carrot cake', 'Морковный торт'],
            description: [
              'Darçın və qozla ədviyyatlanmış yerkökü tortu, üzərində kremli pendir. Nəm, ətirli və çox da şirin deyil.',
              'Carrot cake spiced with cinnamon and walnuts under a cream cheese frosting. Moist, fragrant and not too sweet.',
              'Морковный торт с корицей и грецкими орехами под кремом из сливочного сыра. Влажный, ароматный и не приторный.',
            ],
            price: 700,
            allergens: ['milk', 'eggs', 'gluten', 'nuts'],
          },
          {
            key: 'redvelvet',
            name: ['Red Velvet', 'Red velvet cake', 'Красный бархат'],
            description: [
              'Qırmızı kakaolu biskvit və kremli pendir kremi. Yumşaq, məxməri və gözəl görünüşlü.',
              'Red cocoa sponge with cream cheese frosting. Soft, velvety and as pretty as it is tasty.',
              'Красный какао-бисквит с кремом из сливочного сыра. Мягкий, бархатный и очень красивый.',
            ],
            price: 750,
            allergens: ['milk', 'eggs', 'gluten'],
          },
        ],
      },
      {
        name: ['Şirniyyat və bulkalar', 'Pastries', 'Выпечка'],
        items: [
          {
            key: 'croissant',
            name: ['Yağlı kruassan', 'Butter croissant', 'Круассан'],
            description: [
              'Təmiz kərə yağı ilə hazırlanan xırtıldayan, qatlı fransız kruassanı. Hər səhər sobadan isti çıxır.',
              'A flaky, layered French croissant made with pure butter. Out of the oven warm every morning.',
              'Хрустящий слоёный французский круассан на сливочном масле. Каждое утро прямо из печи.',
            ],
            price: 400,
            allergens: ['gluten', 'milk', 'eggs'],
          },
          {
            key: 'choccroissant',
            name: ['Şokoladlı kruassan', 'Pain au chocolat', 'Круассан с шоколадом'],
            description: [
              'İçində iki çubuq tünd şokolad olan qatlı xəmir. İsti verilir, şokolad yumşaq əriyir.',
              'Flaky pastry wrapped around two bars of dark chocolate. Served warm, so the chocolate melts.',
              'Слоёное тесто с двумя палочками тёмного шоколада внутри. Подаём тёплым, шоколад тает.',
            ],
            price: 450,
            allergens: ['gluten', 'milk', 'eggs', 'soy'],
          },
          {
            key: 'cinnamon',
            name: ['Darçınlı bulka', 'Cinnamon roll', 'Булочка с корицей'],
            description: [
              'Darçınlı şəkərlə burulan yumşaq bulka, üzərində şirin qlazur. Qəhvə ilə ən yaxşı cütlük.',
              'A soft roll swirled with cinnamon sugar and topped with icing. The perfect partner for coffee.',
              'Мягкая булочка с коричным сахаром и сладкой глазурью. Лучшая пара для кофе.',
            ],
            price: 450,
            allergens: ['gluten', 'milk', 'eggs'],
          },
          {
            key: 'muffin',
            name: ['Qaragiləli maffin', 'Blueberry muffin', 'Маффин с черникой'],
            description: [
              'İçi qaragilə ilə dolu yumşaq maffin, üzərində xırtıldayan qabıq. Səhər qəhvəsinin yanına.',
              'A soft muffin packed with blueberries under a crunchy crumb top. Made for your morning coffee.',
              'Мягкий маффин с черникой и хрустящей корочкой. Для утреннего кофе.',
            ],
            price: 400,
            allergens: ['gluten', 'milk', 'eggs'],
          },
          {
            key: 'macaron',
            name: ['Makaron (6 ədəd)', 'Macarons (6 pcs)', 'Макарон (6 шт.)'],
            description: [
              'Badam unundan hazırlanan altı rəngarəng makaron: vanil, şokolad, fıstıq, moruq və başqaları. Hədiyyə üçün də qablaşdırırıq.',
              'Six almond meringue cookies in assorted flavours such as vanilla, chocolate, pistachio and raspberry. We can box them as a gift.',
              'Шесть миндальных макарон разных вкусов: ваниль, шоколад, фисташка, малина и другие. Упакуем в подарок.',
            ],
            price: 700,
            allergens: ['nuts', 'eggs', 'milk'],
          },
        ],
      },
    ],
  },
  {
    name: ['Səhər yeməyi və qəlyanaltılar', 'Breakfast & snacks', 'Завтраки и закуски'],
    subcategories: [
      {
        name: ['Səhər yeməyi', 'Breakfast', 'Завтраки'],
        items: [
          {
            key: 'omelette',
            name: ['Pendirli omlet', 'Cheese omelette', 'Омлет с сыром'],
            description: [
              'Üç yumurta və əridilmiş pendirlə yumşaq omlet. Yanında tost və təzə göyərti verilir.',
              'A fluffy three-egg omelette with melted cheese. Served with toast and fresh greens.',
              'Пышный омлет из трёх яиц с расплавленным сыром. Подаётся с тостом и свежей зеленью.',
            ],
            price: 750,
            allergens: ['eggs', 'milk', 'gluten'],
          },
          {
            key: 'avotoast',
            name: ['Avokadolu tost', 'Avocado toast', 'Тост с авокадо'],
            description: [
              'Turş xəmirli çörək üzərində əzilmiş avokado və poşe yumurta. Üstünə çili, limon və toxumlar səpilir.',
              'Sourdough topped with smashed avocado and a poached egg. Finished with chilli, lemon and seeds.',
              'Хлеб на закваске с толчёным авокадо и яйцом пашот. С чили, лимоном и семенами.',
            ],
            price: 950,
            allergens: ['gluten', 'eggs'],
          },
          {
            key: 'pancakes',
            name: ['Pankeyklər', 'Pancakes', 'Панкейки'],
            description: [
              'Üç ədəd yumşaq pankek, ağcaqayın şərbəti və təzə giləmeyvə ilə. Həftəsonu səhərinin dadı.',
              'A stack of three fluffy pancakes with maple syrup and fresh berries. The taste of a weekend morning.',
              'Три пышных панкейка с кленовым сиропом и свежими ягодами. Вкус утра выходного дня.',
            ],
            price: 850,
            allergens: ['gluten', 'milk', 'eggs'],
          },
          {
            key: 'granola',
            name: ['Qranola və qatıq', 'Granola bowl', 'Гранола с йогуртом'],
            description: [
              'Yunan yoqurtu, ev qranolası, mövsümi meyvə və bal. Yüngül, amma toxluq verən səhər yeməyi.',
              'Greek yoghurt with homemade granola, seasonal fruit and honey. A light breakfast that still keeps you going.',
              'Греческий йогурт с домашней гранолой, сезонными фруктами и мёдом. Лёгкий, но сытный завтрак.',
            ],
            price: 750,
            allergens: ['milk', 'nuts', 'gluten'],
          },
          {
            key: 'shakshuka',
            name: ['Şakşuka', 'Shakshuka', 'Шакшука'],
            description: [
              'Ədviyyatlı pomidor və bibər sousunda bişirilən yumurtalar. Tavada isti verilir, yanında çörək.',
              'Eggs baked in a spiced tomato and pepper sauce. Served sizzling in the pan with bread for dipping.',
              'Яйца, запечённые в пряном соусе из томатов и перца. Подаём горячими в сковороде с хлебом.',
            ],
            price: 900,
            allergens: ['eggs', 'gluten'],
          },
        ],
      },
      {
        name: ['Sendviçlər', 'Sandwiches', 'Сэндвичи'],
        items: [
          {
            key: 'club',
            name: ['Klab sendviç', 'Club sandwich', 'Клаб-сэндвич'],
            description: [
              'Toyuq, hinduşka beykonu, yumurta və təzə tərəvəzlə üç qatlı sendviç. Yanında kartof çipsi verilir.',
              'A triple-decker with chicken, turkey bacon, egg and fresh vegetables. Served with crisps.',
              'Трёхслойный сэндвич с курицей, беконом из индейки, яйцом и свежими овощами. С чипсами.',
            ],
            price: 950,
            allergens: ['gluten', 'eggs', 'mustard'],
          },
          {
            key: 'panini',
            name: ['Toyuqlu panini', 'Chicken panini', 'Панини с курицей'],
            description: [
              'Qızardılmış toyuq, motsarella və reyhan pestosu ilə isti panini. Xırtıldayan qabıq, əriyən pendir.',
              'A hot panini with grilled chicken, mozzarella and basil pesto. Crisp outside, melting inside.',
              'Горячая панини с курицей гриль, моцареллой и песто из базилика. Хрустящая снаружи, с тянущимся сыром.',
            ],
            price: 900,
            allergens: ['gluten', 'milk', 'nuts'],
          },
          {
            key: 'tuna',
            name: ['Tunlu sendviç', 'Tuna sandwich', 'Сэндвич с тунцом'],
            description: [
              'Tuna, şirin qarğıdalı və yüngül sous ilə təzə çörəkdə sendviç. Sürətli və toxluq verən nahar.',
              'Tuna, sweetcorn and a light dressing in fresh bread. A quick, filling lunch.',
              'Тунец, сладкая кукуруза и лёгкий соус в свежем хлебе. Быстрый и сытный обед.',
            ],
            price: 850,
            allergens: ['gluten', 'fish', 'eggs'],
          },
          {
            key: 'caprese',
            name: ['Kaprese sendviç', 'Caprese sandwich', 'Сэндвич капрезе'],
            description: [
              'Motsarella, pomidor, təzə reyhan və zeytun yağı ilə italyan sendviçi. Sadə, təzə və vegetarian.',
              'An Italian sandwich of mozzarella, tomato, fresh basil and olive oil. Simple, fresh and vegetarian.',
              'Итальянский сэндвич с моцареллой, томатами, свежим базиликом и оливковым маслом. Простой, свежий, вегетарианский.',
            ],
            price: 800,
            allergens: ['gluten', 'milk'],
          },
          {
            key: 'bagel',
            name: ['Qızılbalıqlı beygl', 'Salmon bagel', 'Бейгл с лососем'],
            description: [
              'Hisə verilmiş qızılbalıq, kremli pendir, kapers və qırmızı soğanla beygl. Səhər yeməyi və ya yüngül nahar üçün.',
              'A bagel with smoked salmon, cream cheese, capers and red onion. For breakfast or a light lunch.',
              'Бейгл с копчёным лососем, сливочным сыром, каперсами и красным луком. На завтрак или лёгкий обед.',
            ],
            price: 1100,
            allergens: ['gluten', 'fish', 'milk', 'sesame'],
          },
        ],
      },
    ],
  },
];
