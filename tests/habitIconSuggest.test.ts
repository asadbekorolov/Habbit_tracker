// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggestHabitIcon, SUGGESTABLE_ICONS } from '../src/utils/habitIconSuggest.ts';
import { habitActivityOf } from '../src/utils/habitActivity.ts';

const cases: Array<[string, string | null]> = [
  // O'zbek (lotin)
  ["Kitob o'qish", 'BookOpen'], ['Har kuni 20 bet', 'BookOpen'], ['Yugurish 3 km', 'Footprints'],
  ['Ertalab yugurish', 'Footprints'], ['Sport zal', 'Dumbbell'], ['Turnik', 'Dumbbell'],
  ['Suv ichish', 'Droplets'], ['Bomdod namozi', 'MoonStar'], ["Qur'on o'qish", 'MoonStar'],
  ['Erta turish', 'Sunrise'], ["Erta uyg'onish", 'Sunrise'], ['Erta uxlash', 'Bed'], ['Uyqu 8 soat', 'Bed'],
  ['Ingliz tili', 'Languages'], ["So'z yodlash", 'Languages'], ['Dars tayyorlash', 'GraduationCap'],
  ['Dasturlash', 'Laptop'], ['Meditatsiya', 'Leaf'], ['Kundalik yozish', 'PenTool'],
  ['Sigaret chekmaslik', 'Cigarette'], ['Telefonni kamaytirish', 'Smartphone'], ['Instagram 30 daqiqa', 'Smartphone'],
  ["Onamga qo'ng'iroq qilish", 'Phone'], ['Oila bilan vaqt', 'Users'], ['Pul tejash', 'Wallet'],
  ['Meva yeyish', 'Apple'], ['Vitamin ichish', 'Pill'], ['Nonushta', 'Utensils'], ['Choy ichish', 'Coffee'],
  ['Gitara chalish', 'Music'], ['Shaxmat', 'Brain'], ["O'yin o'ynamaslik", 'Gamepad2'],
  // Apostrof turlari
  ['Kitob o‘qish', 'BookOpen'], ['Qurʼon', 'MoonStar'],
  // Kirill (o'zbek va rus)
  ['Китоб ўқиш', 'BookOpen'], ['Намоз', 'MoonStar'], ['Утренняя пробежка', 'Footprints'],
  ['Тренировка', 'Dumbbell'], ['Пить воду', 'Droplets'], ['Чтение книг', 'BookOpen'], ['Английский язык', 'Languages'],
  ['Сув ичиш', 'Droplets'], ['Сон 8 часов', 'Bed'], ['Компьютерные игры', 'Gamepad2'], ['Писать код', 'Laptop'], ['Песок', null],
  // Ingliz
  ['Read 10 pages', 'BookOpen'], ['Morning run', 'Footprints'], ['Drink water', 'Droplets'], ['Go to the gym', 'Dumbbell'],
  ['Sleep early', 'Bed'], ['Wake up at 6', 'Sunrise'], ['Learn coding', 'Laptop'],
  // Topilmaydi
  ['Maqsad', null], ['', null], ['a', null], ['Xonani yig\'ishtirish', null],
];

test("nomdan ikonka: o'zbek, rus, ingliz; aniqroq qoida ustun", () => {
  for (const [name, icon] of cases) assert.equal(suggestHabitIcon(name), icon, name);
});

test("taklif qilingan ikonka personaj harakatiga ham mos", () => {
  const expected: Record<string, string> = {
    "Kitob o'qish": 'read', 'Yugurish': 'run', 'Sport zal': 'workout', 'Suv ichish': 'drink', 'Bomdod namozi': 'pray',
    'Ingliz tili': 'learn', 'Dasturlash': 'code', 'Meditatsiya': 'meditate', 'Kundalik yozish': 'write',
    'Uyqu': 'sleep', 'Erta turish': 'morning', 'Choy': 'tea', 'Nonushta': 'eat', 'Gitara chalish': 'music',
  };
  for (const [name, activity] of Object.entries(expected)) {
    assert.equal(habitActivityOf(suggestHabitIcon(name), name), activity, name);
  }
});

test("ikonkalar ro'yxati takrorlanmaydi", () => {
  assert.equal(new Set(SUGGESTABLE_ICONS).size, SUGGESTABLE_ICONS.length);
});
