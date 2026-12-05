// Odat nomidan mos ikonkani topish (odat qo'shish oynasida — yozayotganda).
// Sof modul, testlanadi. AI'siz: tez, internetsiz, har doim bir xil natija.
// Tartib muhim: aniqroq qoidalar oldin ("ertalab yugurish" — yugurish, tong emas).
// Lotin va kirill o'zbek, rus va ingliz so'zlari.

export type SuggestedIcon =
  | "MoonStar" | "Cigarette" | "BookOpen" | "Languages" | "GraduationCap" | "Laptop"
  | "Footprints" | "Dumbbell" | "Droplets" | "Coffee" | "Pill" | "Apple" | "Utensils"
  | "Bed" | "Sunrise" | "Leaf" | "PenTool" | "Phone" | "Users" | "Smartphone"
  | "Gamepad2" | "Wallet" | "Music" | "Brain";

const RULES: ReadonlyArray<readonly [SuggestedIcon, RegExp]> = [
  ["MoonStar", /namoz|ibodat|bomdod|peshin|xufton|tahajjud|qur'on|quron|zikr|\bduo\b|ro'za|\broza\b|pray|quran|намоз|қуръон|рўза|молитв|коран|намаз/],
  ["Cigarette", /sigaret|chekish|chekma|tamaki|kalyan|vape|smok|сигарет|курен|курить|кальян|чекиш/],
  ["BookOpen", /kitob|mutolaa|\d+\s*bet\b|sahifa|\bbook|\bread|китоб|книг|чтени|читат|страниц/],
  ["Languages", /ingliz|arab tili|rus tili|nemis|koreys|turk tili|xitoy|fransuz|\btili\b|til o'rgan|lug'at|so'z yodla|english|language|vocab|ielts|toefl|duolingo|инглиз|англ|язык|слов/],
  ["GraduationCap", /\bdars|universitet|imtihon|\bkurs|ta'lim|o'rgan|o'qish|\bstudy|exam|homework|course|lesson|\bschool|дарс|ўқиш|учеб|урок|экзам|курс/],
  ["Laptop", /dastur|\bkod\b|\bcode|coding|programm|frontend|backend|react|python|javascript|leetcode|программ|(?<![а-яёўқғҳ])код/],
  ["Footprints", /yugur|\bjog|\brun\b|running|qadam|piyoda|\byurish|\bwalk|\bsteps?\b|югур|қадам|бег|пробеж|ходьб|шаг/],
  ["Dumbbell", /sport|mashq|\bgym|\bzal\b|zalga|trenirovka|turnik|otjim|adjimaniya|\bpress|workout|fitness|exercise|plank|squat|push.?up|машқ|тренир|спорт|зарядк|отжим|присед/],
  ["Droplets", /\bsuv\b|suv ich|water|hydrat|(?<![а-яёўқғҳ])сув|вод[аыу]/],
  ["Coffee", /\bchoy|qahva|kofe|coffee|\btea\b|чой|қаҳва|чай|кофе/],
  ["Pill", /vitamin|\bdori|\bpills?\b|medicine|витамин|таблет|лекарств|дори/],
  ["Apple", /meva|sabzavot|salat|\bolma|fruit|veget|salad|мева|фрукт|овощ|салат/],
  ["Utensils", /ovqat|nonushta|tushlik|kechki taom|\btaom|fastfood|\bfood|breakfast|lunch|dinner|\bmeal|\bdiet|овқат|нонушта|еда|завтрак|обед|ужин|питан|диет/],
  ["Bed", /uyqu|uxla|\byotish|sleep|\bbed\b|\bnap\b|уйқу|ухла|(?<![а-яёўқғҳ])сон(?![а-яёўқғҳ])|спать|сна(?![а-яёўқғҳ])|ложит/],
  ["Sunrise", /erta tur|erta uyg'on|uyg'on|\btong|ertalab|wake|early|morning|эрта|подъ[её]м|утр|просып|ранн/],
  ["Leaf", /meditatsiya|nafas|yoga|mindful|meditat|breath|huzur|tinchlan|медитац|дыхан|йог|нафас/],
  ["PenTool", /kundalik|jurnal|yozish|maqola|journal|diary|\bwrit|\bblog|кундалик|ёзиш|дневник|писат|блог/],
  ["Phone", /qo'ng'iroq|\bcall\b|позвон|звонок|звонить|қўнғироқ/],
  ["Users", /\boila|ota-ona|\bonam|\botam|farzand|do'st|family|friend|parents|kids|оила|дўст|семь|друз|родител|дет[иея]/],
  ["Smartphone", /telefon|ijtimoiy tarmoq|instagram|tiktok|youtube|telegram|\bekran|screen|social media|reels|телефон|соцсет|экран/],
  ["Gamepad2", /o'yin|\bgames?\b|gaming|ўйин|(?<![а-яёўқғҳ])игр/],
  ["Wallet", /\bpul\b|pul yig|tejash|xarajat|bud[jz]et|byudjet|money|saving|budget|spend|(?<![а-яёўқғҳ])пул(?![а-яёўқғҳ])|деньг|бюджет|трат|эконом|копи/],
  ["Music", /musiqa|gitara|qo'shiq|pianino|\bmusic|guitar|piano|\bsing|мусиқа|музык|гитар|пиан|петь/],
  ["Brain", /shaxmat|chess|mantiq|boshqotirma|puzzle|logic|шахмат|логик|головолом/],
];

/** Taklif qilinishi mumkin bo'lgan barcha ikonkalar (odat oynasida bo'lishi shart) */
export const SUGGESTABLE_ICONS: readonly SuggestedIcon[] = RULES.map(([icon]) => icon);

export function normalizeHabitName(name: string): string {
  return (name || "")
    .toLowerCase()
    .replace(/[‘’ʻʼ`´]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Nomga mos ikonka; hech narsa topilmasa — null (ikonka o'zgarmaydi) */
export function suggestHabitIcon(name: string | null | undefined): SuggestedIcon | null {
  const n = normalizeHabitName(name ?? "");
  if (n.length < 2) return null;
  for (const [icon, re] of RULES) if (re.test(n)) return icon;
  return null;
}
