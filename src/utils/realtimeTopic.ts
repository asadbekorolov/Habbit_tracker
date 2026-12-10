// Realtime kanal nomi har ulanishda yangi bo'lsin: supabase.channel() bir xil
// nomdagi (hali "chiqayotgan") kanalni qaytaradi va unga qayta obuna
// bo'lmaydi — natijada jonli yangilanishlar jimgina to'xtab qolardi
// (guruhni tez qayta ochish, rol o'zgarishi, StrictMode).
let seq = 0;
export function realtimeTopic(base: string): string {
  seq = (seq + 1) % 1e9;
  return `${base}:${Date.now().toString(36)}${seq.toString(36)}`;
}
