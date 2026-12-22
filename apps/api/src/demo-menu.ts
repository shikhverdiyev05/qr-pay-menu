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
              'Təzə üyüdülmüş dənələrdən qatı, ətirli espresso.',
              'A strong, aromatic shot from freshly ground beans.',
              'Крепкий ароматный эспрессо из свежемолотых зёрен.',
            ],
            price: 350,
          },
          {
            key: 'americano',
            name: ['Amerikano', 'Americano', 'Американо'],
            description: [
              'İsti su ilə yumşaldılmış ikiqat espresso.',
              'A double espresso lengthened with hot water.',
              'Двойной эспрессо с горячей водой.',
            ],
            price: 400,
            options: ['sizes'],
          },
          {
            key: 'cappuccino',
            name: ['Kapuçino', 'Cappuccino', 'Капучино'],
            description: [
              'Espresso, isti süd və qalın süd köpüyü.',
              'Espresso with steamed milk and a thick layer of foam.',
              'Эспрессо, горячее молоко и густая молочная пена.',
            ],
            price: 550,
            allergens: ['milk'],
            options: ['sizes', 'milk'],
          },
          {
            key: 'latte',
            name: ['Latte', 'Latte', 'Латте'],
            description: [
              'Çox süd və nazik köpüklə yumşaq qəhvə.',
              'A smooth coffee with plenty of milk and light foam.',
              'Мягкий кофе с большим количеством молока.',
            ],
            price: 600,
            allergens: ['milk'],
            options: ['sizes', 'milk'],
          },
          {
            key: 'flatwhite',
            name: ['Flat White', 'Flat White', 'Флэт уайт'],
            description: [
              'İkiqat ristretto və məxməri süd.',
              'A double ristretto with velvety microfoam.',
              'Двойной ристретто с бархатным молоком.',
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
              'Buz üzərində espresso və soyuq süd.',
              'Espresso and cold milk poured over ice.',
              'Эспрессо и холодное молоко со льдом.',
            ],
            price: 650,
            allergens: ['milk'],
            options: ['sizes', 'milk'],
          },
          {
            key: 'icedamericano',
            name: ['Buzlu amerikano', 'Iced americano', 'Айс американо'],
            description: [
              'Buz və soyuq su ilə təravətli espresso.',
              'A refreshing espresso with ice and cold water.',
              'Освежающий эспрессо со льдом и холодной водой.',
            ],
            price: 450,
            options: ['sizes'],
          },
          {
            key: 'frappe',
            name: ['Frappe', 'Frappé', 'Фраппе'],
            description: [
              'Buzla çalınmış qəhvə, üstündə qaymaq.',
              'Coffee blended with ice and topped with whipped cream.',
              'Кофе, взбитый со льдом, со сливками сверху.',
            ],
            price: 700,
            allergens: ['milk'],
            options: ['sizes', 'milk'],
          },
          {
            key: 'coldbrew',
            name: ['Cold Brew', 'Cold Brew', 'Колд брю'],
            description: [
              '18 saat soyuq suda dəmlənmiş yumşaq qəhvə.',
              'Steeped in cold water for 18 hours, smooth and low in acidity.',
              'Кофе, настоянный 18 часов в холодной воде.',
            ],
            price: 600,
            options: ['sizes'],
          },
          {
            key: 'affogato',
            name: ['Affoqato', 'Affogato', 'Аффогато'],
            description: [
              'Vanilli dondurmanın üzərinə isti espresso.',
              'Hot espresso poured over vanilla ice cream.',
              'Горячий эспрессо на шарике ванильного мороженого.',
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
              'Limon və mürəbbə ilə klassik Azərbaycan çayı.',
              'Classic Azerbaijani tea served with lemon and jam.',
              'Классический азербайджанский чай с лимоном и вареньем.',
            ],
            price: 300,
          },
          {
            key: 'greentea',
            name: ['Yaşıl çay', 'Green tea', 'Зелёный чай'],
            description: [
              'Yüngül və təravətli yarpaq çayı.',
              'A light, fresh loose-leaf tea.',
              'Лёгкий освежающий листовой чай.',
            ],
            price: 350,
          },
          {
            key: 'minttea',
            name: ['Nanəli çay', 'Mint tea', 'Мятный чай'],
            description: [
              'Təzə nanə yarpaqları ilə dəmlənmiş çay.',
              'Brewed with fresh mint leaves.',
              'Чай со свежими листьями мяты.',
            ],
            price: 400,
          },
          {
            key: 'chai',
            name: ['Masala çay latte', 'Masala chai latte', 'Масала чай латте'],
            description: [
              'Darçın, hil və zəncəfil ilə ədviyyatlı südlü çay.',
              'Spiced milk tea with cinnamon, cardamom and ginger.',
              'Пряный чай с молоком, корицей, кардамоном и имбирём.',
            ],
            price: 550,
            allergens: ['milk'],
            options: ['milk'],
          },
          {
            key: 'matcha',
            name: ['Matça latte', 'Matcha latte', 'Матча латте'],
            description: [
              'Yapon matça tozu və köpüklü süd.',
              'Japanese matcha whisked with steamed milk.',
              'Японская матча со вспененным молоком.',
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
              'Belçika şokoladı və isti süd.',
              'Belgian chocolate melted into hot milk.',
              'Бельгийский шоколад и горячее молоко.',
            ],
            price: 550,
            allergens: ['milk', 'soy'],
            options: ['sizes', 'milk'],
          },
          {
            key: 'salep',
            name: ['Səhləb', 'Salep', 'Салеп'],
            description: [
              'Darçınla isti, qatı südlü içki.',
              'A thick, warm milk drink dusted with cinnamon.',
              'Густой тёплый молочный напиток с корицей.',
            ],
            price: 500,
            allergens: ['milk'],
          },
          {
            key: 'turmeric',
            name: ['Zerdeçallı latte', 'Turmeric latte', 'Куркума латте'],
            description: [
              'Zerdeçal, zəncəfil və bal ilə "qızıl süd".',
              'Golden milk with turmeric, ginger and honey.',
              '«Золотое молоко» с куркумой, имбирём и мёдом.',
            ],
            price: 550,
            allergens: ['milk'],
            options: ['milk'],
          },
          {
            key: 'gingertea',
            name: ['Zəncəfil, limon və bal', 'Ginger, lemon & honey', 'Имбирь, лимон и мёд'],
            description: [
              'Təzə zəncəfil, limon və bal ilə isidən içki.',
              'A warming brew of fresh ginger, lemon and honey.',
              'Согревающий напиток из имбиря, лимона и мёда.',
            ],
            price: 450,
          },
          {
            key: 'babyccino',
            name: ['Bebiçino', 'Babyccino', 'Бебичино'],
            description: [
              'Uşaqlar üçün kakao səpilmiş süd köpüyü.',
              'Frothy milk with a dusting of cocoa, for children.',
              'Молочная пена с какао для детей.',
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
              'Təzə sıxılmış limon, nanə və buz.',
              'Freshly squeezed lemons, mint and ice.',
              'Свежевыжатый лимон, мята и лёд.',
            ],
            price: 500,
            options: ['sizes'],
          },
          {
            key: 'strawlemon',
            name: ['Çiyələkli limonad', 'Strawberry lemonade', 'Клубничный лимонад'],
            description: [
              'Çiyələk püresi ilə ev limonadı.',
              'Homemade lemonade with strawberry purée.',
              'Домашний лимонад с клубничным пюре.',
            ],
            price: 550,
            options: ['sizes'],
          },
          {
            key: 'mojito',
            name: ['Alkoqolsuz mojito', 'Virgin mojito', 'Безалкогольный мохито'],
            description: [
              'Laym, nanə, qamış şəkəri və qazlı su.',
              'Lime, mint, cane sugar and soda.',
              'Лайм, мята, тростниковый сахар и содовая.',
            ],
            price: 600,
          },
          {
            key: 'passion',
            name: ['Marakuyalı limonad', 'Passion fruit lemonade', 'Лимонад с маракуйей'],
            description: [
              'Marakuya, laym və qazlı su.',
              'Passion fruit, lime and sparkling water.',
              'Маракуйя, лайм и газированная вода.',
            ],
            price: 600,
          },
          {
            key: 'orange',
            name: ['Təzə portağal şirəsi', 'Fresh orange juice', 'Свежий апельсиновый сок'],
            description: [
              'Sifarişlə sıxılan portağal şirəsi.',
              'Squeezed to order from fresh oranges.',
              'Выжимаем из свежих апельсинов при заказе.',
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
              'Banan, qatıq və bal.',
              'Banana, yoghurt and honey.',
              'Банан, йогурт и мёд.',
            ],
            price: 650,
            allergens: ['milk'],
          },
          {
            key: 'berry',
            name: ['Giləmeyvə smuzisi', 'Berry smoothie', 'Ягодный смузи'],
            description: [
              'Moruq, qaragilə və çiyələk.',
              'Raspberry, blueberry and strawberry.',
              'Малина, черника и клубника.',
            ],
            price: 700,
            allergens: ['milk'],
          },
          {
            key: 'mango',
            name: ['Mango smuzi', 'Mango smoothie', 'Смузи манго'],
            description: [
              'Yetişmiş mango və portağal şirəsi.',
              'Ripe mango blended with orange juice.',
              'Спелое манго с апельсиновым соком.',
            ],
            price: 750,
          },
          {
            key: 'chocshake',
            name: ['Şokoladlı milkşeyk', 'Chocolate milkshake', 'Шоколадный милкшейк'],
            description: [
              'Şokoladlı dondurma, süd və qaymaq.',
              'Chocolate ice cream, milk and whipped cream.',
              'Шоколадное мороженое, молоко и сливки.',
            ],
            price: 700,
            allergens: ['milk', 'eggs', 'soy'],
          },
          {
            key: 'vanshake',
            name: ['Vanilli milkşeyk', 'Vanilla milkshake', 'Ванильный милкшейк'],
            description: [
              'Vanilli dondurma və süd.',
              'Vanilla ice cream blended with milk.',
              'Ванильное мороженое с молоком.',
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
              'Kremli pendir və xırtıldayan peçenye altlığı.',
              'Creamy cheese filling on a crunchy biscuit base.',
              'Нежный сырный крем на хрустящей основе.',
            ],
            price: 800,
            allergens: ['milk', 'eggs', 'gluten'],
          },
          {
            key: 'tiramisu',
            name: ['Tiramisu', 'Tiramisu', 'Тирамису'],
            description: [
              'Qəhvəyə batırılmış savoyardi və maskarpone.',
              'Coffee-soaked savoiardi with mascarpone cream.',
              'Савоярди в кофе и крем маскарпоне.',
            ],
            price: 800,
            allergens: ['milk', 'eggs', 'gluten'],
          },
          {
            key: 'choccake',
            name: ['Şokoladlı tort', 'Chocolate cake', 'Шоколадный торт'],
            description: [
              'Qara şokolad kremli nəmli biskvit.',
              'Moist sponge layered with dark chocolate cream.',
              'Влажный бисквит с кремом из тёмного шоколада.',
            ],
            price: 750,
            allergens: ['milk', 'eggs', 'gluten', 'soy'],
          },
          {
            key: 'carrot',
            name: ['Yerkökü tortu', 'Carrot cake', 'Морковный торт'],
            description: [
              'Qoz və darçınlı, krem-pendirli tort.',
              'Spiced with cinnamon and walnuts, with cream cheese frosting.',
              'С корицей, грецкими орехами и сливочным кремом.',
            ],
            price: 700,
            allergens: ['milk', 'eggs', 'gluten', 'nuts'],
          },
          {
            key: 'redvelvet',
            name: ['Red Velvet', 'Red velvet cake', 'Красный бархат'],
            description: [
              'Kakaolu qırmızı biskvit və krem-pendir.',
              'Red cocoa sponge with cream cheese frosting.',
              'Красный какао-бисквит со сливочным кремом.',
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
              'Kərə yağı ilə qat-qat, xırtıldayan kruassan.',
              'Flaky, all-butter French croissant.',
              'Слоёный круассан на сливочном масле.',
            ],
            price: 400,
            allergens: ['gluten', 'milk', 'eggs'],
          },
          {
            key: 'choccroissant',
            name: ['Şokoladlı kruassan', 'Pain au chocolat', 'Круассан с шоколадом'],
            description: [
              'İçində iki tikə qara şokolad.',
              'With two bars of dark chocolate inside.',
              'С двумя палочками тёмного шоколада.',
            ],
            price: 450,
            allergens: ['gluten', 'milk', 'eggs', 'soy'],
          },
          {
            key: 'cinnamon',
            name: ['Darçınlı bulka', 'Cinnamon roll', 'Булочка с корицей'],
            description: [
              'Darçın və qəhvəyi şəkərlə, üstü kremli.',
              'Swirled with cinnamon sugar and topped with icing.',
              'С корицей и коричневым сахаром, с глазурью.',
            ],
            price: 450,
            allergens: ['gluten', 'milk', 'eggs'],
          },
          {
            key: 'muffin',
            name: ['Qaragiləli maffin', 'Blueberry muffin', 'Маффин с черникой'],
            description: [
              'Təzə qaragilə ilə yumşaq maffin.',
              'A soft muffin packed with blueberries.',
              'Мягкий маффин со свежей черникой.',
            ],
            price: 400,
            allergens: ['gluten', 'milk', 'eggs'],
          },
          {
            key: 'macaron',
            name: ['Makaron (6 ədəd)', 'Macarons (6 pcs)', 'Макарон (6 шт.)'],
            description: [
              'Müxtəlif dadlarda badam peçenyesi.',
              'Almond meringue cookies in assorted flavours.',
              'Миндальное печенье разных вкусов.',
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
              'Üç yumurta, pendir və tost çörəyi.',
              'Three eggs with cheese, served with toast.',
              'Три яйца с сыром и тостом.',
            ],
            price: 750,
            allergens: ['eggs', 'milk', 'gluten'],
          },
          {
            key: 'avotoast',
            name: ['Avokadolu tost', 'Avocado toast', 'Тост с авокадо'],
            description: [
              'Xəmirmayalı çörək, avokado və poşe yumurta.',
              'Sourdough with smashed avocado and a poached egg.',
              'Хлеб на закваске, авокадо и яйцо пашот.',
            ],
            price: 950,
            allergens: ['gluten', 'eggs'],
          },
          {
            key: 'pancakes',
            name: ['Pankeyklər', 'Pancakes', 'Панкейки'],
            description: [
              'Ağcaqayın şərbəti və təzə giləmeyvə ilə.',
              'With maple syrup and fresh berries.',
              'С кленовым сиропом и свежими ягодами.',
            ],
            price: 850,
            allergens: ['gluten', 'milk', 'eggs'],
          },
          {
            key: 'granola',
            name: ['Qranola və qatıq', 'Granola bowl', 'Гранола с йогуртом'],
            description: [
              'Yunan qatığı, ev qranolası və meyvə.',
              'Greek yoghurt, homemade granola and fruit.',
              'Греческий йогурт, домашняя гранола и фрукты.',
            ],
            price: 750,
            allergens: ['milk', 'nuts', 'gluten'],
          },
          {
            key: 'shakshuka',
            name: ['Şakşuka', 'Shakshuka', 'Шакшука'],
            description: [
              'Ədviyyatlı pomidor sousunda bişmiş yumurta.',
              'Eggs baked in a spiced tomato and pepper sauce.',
              'Яйца, запечённые в пряном томатном соусе.',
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
              'Toyuq, hinduşka beykonu, yumurta və tərəvəz.',
              'Chicken, turkey bacon, egg and fresh vegetables.',
              'Курица, бекон из индейки, яйцо и овощи.',
            ],
            price: 950,
            allergens: ['gluten', 'eggs', 'mustard'],
          },
          {
            key: 'panini',
            name: ['Toyuqlu panini', 'Chicken panini', 'Панини с курицей'],
            description: [
              'Qızardılmış toyuq, motsarella və pesto.',
              'Grilled chicken, mozzarella and pesto.',
              'Курица гриль, моцарелла и песто.',
            ],
            price: 900,
            allergens: ['gluten', 'milk', 'nuts'],
          },
          {
            key: 'tuna',
            name: ['Tunlu sendviç', 'Tuna sandwich', 'Сэндвич с тунцом'],
            description: [
              'Tun balığı, qarğıdalı və yüngül sous.',
              'Tuna, sweetcorn and a light dressing.',
              'Тунец, кукуруза и лёгкий соус.',
            ],
            price: 850,
            allergens: ['gluten', 'fish', 'eggs'],
          },
          {
            key: 'caprese',
            name: ['Kaprese sendviç', 'Caprese sandwich', 'Сэндвич капрезе'],
            description: [
              'Motsarella, pomidor, reyhan və zeytun yağı.',
              'Mozzarella, tomato, basil and olive oil.',
              'Моцарелла, томаты, базилик и оливковое масло.',
            ],
            price: 800,
            allergens: ['gluten', 'milk'],
          },
          {
            key: 'bagel',
            name: ['Qızılbalıqlı beygl', 'Salmon bagel', 'Бейгл с лососем'],
            description: [
              'Füme qızılbalıq, krem-pendir və kapers.',
              'Smoked salmon, cream cheese and capers.',
              'Копчёный лосось, сливочный сыр и каперсы.',
            ],
            price: 1100,
            allergens: ['gluten', 'fish', 'milk', 'sesame'],
          },
        ],
      },
    ],
  },
];
