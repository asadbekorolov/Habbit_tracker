import { useEffect, useState } from "react";
import { getTashkentIsoWeekday, getTashkentTimeHM, getTashkentToday } from "../utils/date";

/** Toshkent vaqti, hafta kuni va sana; har 30 soniyada yangilanadi. */
export function useTashkentClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return { hm: getTashkentTimeHM(now), weekday: getTashkentIsoWeekday(now), today: getTashkentToday(now) };
}
