import mongoose from 'mongoose';
import { connectDb } from './config/db';
import { DEMO_MENU, text } from './demo-menu';
import { MenuItem, Venue } from './models';

/**
 * Usage: pnpm menu:descriptions [--venue=demo-coffee] [--apply]
 *
 * Gives a seeded demo menu the longer descriptions of demo-menu.ts, without a new seed (which
 * would change the QR codes and delete the orders). An item changes only while its Azerbaijani
 * description is still the first, short demo text, so the venue's own edits stay. Without --apply
 * it only lists what would change.
 */
const arg = (name: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const slug = arg('venue') ?? 'demo-coffee';
const apply = process.argv.includes('--apply');

/** The Azerbaijani descriptions the demo menu was first seeded with. */
const FIRST_DESCRIPTIONS: Record<string, string> = {
  espresso: 'Təzə üyüdülmüş dənələrdən qatı, ətirli espresso.',
  americano: 'İsti su ilə yumşaldılmış ikiqat espresso.',
  cappuccino: 'Espresso, isti süd və qalın süd köpüyü.',
  latte: 'Çox süd və nazik köpüklə yumşaq qəhvə.',
  flatwhite: 'İkiqat ristretto və məxməri süd.',
  icedlatte: 'Buz üzərində espresso və soyuq süd.',
  icedamericano: 'Buz və soyuq su ilə təravətli espresso.',
  frappe: 'Buzla çalınmış qəhvə, üstündə qaymaq.',
  coldbrew: '18 saat soyuq suda dəmlənmiş yumşaq qəhvə.',
  affogato: 'Vanilli dondurmanın üzərinə isti espresso.',
  blacktea: 'Limon və mürəbbə ilə klassik Azərbaycan çayı.',
  greentea: 'Yüngül və təravətli yarpaq çayı.',
  minttea: 'Təzə nanə yarpaqları ilə dəmlənmiş çay.',
  chai: 'Darçın, hil və zəncəfil ilə ədviyyatlı südlü çay.',
  matcha: 'Yapon matça tozu və köpüklü süd.',
  hotchoc: 'Belçika şokoladı və isti süd.',
  salep: 'Darçınla isti, qatı südlü içki.',
  turmeric: 'Zerdeçal, zəncəfil və bal ilə "qızıl süd".',
  gingertea: 'Təzə zəncəfil, limon və bal ilə isidən içki.',
  babyccino: 'Uşaqlar üçün kakao səpilmiş süd köpüyü.',
  lemonade: 'Təzə sıxılmış limon, nanə və buz.',
  strawlemon: 'Çiyələk püresi ilə ev limonadı.',
  mojito: 'Laym, nanə, qamış şəkəri və qazlı su.',
  passion: 'Marakuya, laym və qazlı su.',
  orange: 'Sifarişlə sıxılan portağal şirəsi.',
  banana: 'Banan, qatıq və bal.',
  berry: 'Moruq, qaragilə və çiyələk.',
  mango: 'Yetişmiş mango və portağal şirəsi.',
  chocshake: 'Şokoladlı dondurma, süd və qaymaq.',
  vanshake: 'Vanilli dondurma və süd.',
  cheesecake: 'Kremli pendir və xırtıldayan peçenye altlığı.',
  tiramisu: 'Qəhvəyə batırılmış savoyardi və maskarpone.',
  choccake: 'Qara şokolad kremli nəmli biskvit.',
  carrot: 'Qoz və darçınlı, krem-pendirli tort.',
  redvelvet: 'Kakaolu qırmızı biskvit və krem-pendir.',
  croissant: 'Kərə yağı ilə qat-qat, xırtıldayan kruassan.',
  choccroissant: 'İçində iki tikə qara şokolad.',
  cinnamon: 'Darçın və qəhvəyi şəkərlə, üstü kremli.',
  muffin: 'Təzə qaragilə ilə yumşaq maffin.',
  macaron: 'Müxtəlif dadlarda badam peçenyesi.',
  omelette: 'Üç yumurta, pendir və tost çörəyi.',
  avotoast: 'Xəmirmayalı çörək, avokado və poşe yumurta.',
  pancakes: 'Ağcaqayın şərbəti və təzə giləmeyvə ilə.',
  granola: 'Yunan qatığı, ev qranolası və meyvə.',
  shakshuka: 'Ədviyyatlı pomidor sousunda bişmiş yumurta.',
  club: 'Toyuq, hinduşka beykonu, yumurta və tərəvəz.',
  panini: 'Qızardılmış toyuq, motsarella və pesto.',
  tuna: 'Tun balığı, qarğıdalı və yüngül sous.',
  caprese: 'Motsarella, pomidor, reyhan və zeytun yağı.',
  bagel: 'Füme qızılbalıq, krem-pendir və kapers.',
};

await connectDb();
try {
  const venue = await Venue.findOne({ slug });
  if (!venue) throw new Error(`Venue "${slug}" not found`);
  const counts = { changed: 0, edited: 0, missing: 0, current: 0 };
  for (const item of DEMO_MENU.flatMap((c) => c.subcategories.flatMap((s) => s.items))) {
    const saved = await MenuItem.findOne({ venueId: venue._id, 'name.az': item.name[0] });
    const next = text(item.description);
    if (!saved) {
      counts.missing++;
      continue;
    }
    const now = saved.description?.az ?? '';
    if (now === next.az) {
      counts.current++;
    } else if (now !== '' && now !== FIRST_DESCRIPTIONS[item.key]) {
      counts.edited++;
      console.log(`  kept (edited by the venue): ${item.name[0]}`);
    } else {
      counts.changed++;
      console.log(`  ${apply ? 'updated' : 'would update'}: ${item.name[0]}`);
      if (apply) {
        await MenuItem.updateOne(
          { _id: saved._id, venueId: venue._id },
          { $set: { description: next } },
        );
      }
    }
  }
  console.log(
    `${venue.name}: ${counts.changed} ${apply ? 'updated' : 'to update'}, ${counts.current} already current, ` +
      `${counts.edited} kept as edited, ${counts.missing} not on the menu.` +
      (apply ? '' : ' Run with --apply to write.'),
  );
} finally {
  await mongoose.disconnect();
}
