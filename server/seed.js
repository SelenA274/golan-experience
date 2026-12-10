// Synthetic demo data. All farms, people and phone numbers are FICTIONAL.
// Dates are generated around "today" so the demo always looks like it is in cherry season.
// Demo logins (test values only):  admin@golan.test / admin1234   ·   farmer1@golan.test … farmer9@golan.test / demo1234
import { fileURLToPath } from 'node:url';
import { openDb, resetDb, tx } from './db.js';
import { hashPassword } from './auth.js';
import { ymd, addDays, generateSlots, slotDate } from './rules.js';

const HOUR = 3600 * 1000;

const FARMS = [
  { name_ar: 'بستان الوادي', name_he: 'בוסתן הוואדי', village: 'majdal_shams', lat: 33.2702, lng: 35.7681, price: 30, fee: 15, cherry: 'available', color: '#9b1b30',
    d_ar: 'بستان عائلي على سفح جبل الشيخ. أشجار كرز قديمة، ظل وطاولات للعائلات.', d_he: 'בוסתן משפחתי במורדות החרמון. עצי דובדבן ותיקים, צל ושולחנות למשפחות.',
    sched: { days: [0, 1, 2, 3, 4, 5, 6], open: '08:00', close: '16:00', slot: 120, cap: 30, auto: 15, autoOn: 1 }, staleHours: 3 },
  { name_ar: 'كروم جبل الشيخ', name_he: 'כרמי החרמון', village: 'majdal_shams', lat: 33.2651, lng: 35.7745, price: 35, fee: 20, cherry: 'available', color: '#7a1426',
    d_ar: 'كرز من الأصناف المتأخرة على ارتفاع 1200 متر. مناسب للمجموعات الكبيرة.', d_he: 'זני דובדבן מאוחרים בגובה 1,200 מטר. מתאים לקבוצות גדולות.',
    sched: { days: [0, 1, 2, 3, 4, 6], open: '07:30', close: '15:30', slot: 120, cap: 40, auto: 20, autoOn: 1 }, staleHours: 90 },
  { name_ar: 'مزرعة البركة', name_he: 'חוות הבריכה', village: 'masade', lat: 33.2338, lng: 35.7561, price: 28, fee: 10, cherry: 'limited', color: '#b5344a',
    d_ar: 'قريبة من بركة رام. الكمية محدودة هذا الأسبوع، يفضّل الحجز المبكر.', d_he: 'ליד ברכת רם. הכמות מוגבלת השבוע, מומלץ להזמין מוקדם.',
    sched: { days: [0, 1, 2, 3, 4, 5], open: '08:00', close: '14:00', slot: 90, cap: 20, auto: 8, autoOn: 1 }, staleHours: 20 },
  { name_ar: 'بستان التلة', name_he: 'בוסתן הגבעה', village: 'buqata', lat: 33.2031, lng: 35.7802, price: 25, fee: 0, cherry: 'available', color: '#9b1b30',
    d_ar: 'دخول مجاني، تدفع فقط ثمن الكرز الذي تقطفه. إطلالة على هضبة الجولان.', d_he: 'כניסה חופשית, משלמים רק על הדובדבנים שקוטפים. נוף לרמת הגולן.',
    sched: { days: [0, 1, 2, 3, 4, 5, 6], open: '09:00', close: '17:00', slot: 120, cap: 25, auto: 25, autoOn: 1 }, staleHours: 6 },
  { name_ar: 'حاكورة ستّي', name_he: 'החאכורה של סבתא', village: 'ein_qiniyye', lat: 33.2489, lng: 35.7236, price: 32, fee: 15, cherry: 'available', color: '#8c2236',
    d_ar: 'بستان صغير وهادئ. كل حجز يحتاج موافقة صاحبة البستان.', d_he: 'בוסתן קטן ושקט. כל הזמנה דורשת אישור של בעלת הבוסתן.',
    sched: { days: [0, 2, 4, 6], open: '08:00', close: '13:00', slot: 60, cap: 12, auto: 0, autoOn: 0 }, staleHours: 30 },
  { name_ar: 'كرز نافيه', name_he: 'דובדבני נווה', village: 'neve_ativ', lat: 33.2606, lng: 35.7418, price: 38, fee: 25, cherry: 'available', color: '#a3203a',
    d_ar: 'قطف كرز مع جولة قصيرة في البستان ومنطقة ألعاب للأطفال.', d_he: 'קטיף דובדבנים עם סיור קצר בבוסתן ופינת משחקים לילדים.',
    sched: { days: [0, 1, 2, 3, 4, 5, 6], open: '08:00', close: '18:00', slot: 120, cap: 35, auto: 20, autoOn: 1 }, staleHours: 10 },
  { name_ar: 'بستان أودم', name_he: 'בוסתן אודם', village: 'odem', lat: 33.1987, lng: 35.7553, price: 30, fee: 20, cherry: 'limited', color: '#962035',
    d_ar: 'آخر أسابيع الموسم. اتصلوا قبل الوصول إذا كانت آخر تحديث قديم.', d_he: 'השבועות האחרונים של העונה. התקשרו לפני ההגעה אם העדכון ישן.',
    sched: { days: [0, 1, 2, 3, 4], open: '09:00', close: '15:00', slot: 120, cap: 20, auto: 10, autoOn: 1 }, staleHours: 80 },
  { name_ar: 'قطاف الجولان', name_he: 'קטיף בגולן', village: 'merom_golan', lat: 33.1321, lng: 35.7762, price: 33, fee: 15, cherry: 'finished', color: '#6d1a2a',
    d_ar: 'انتهى موسم الكرز عندنا هذه السنة. نراكم في الموسم القادم!', d_he: 'עונת הדובדבנים אצלנו הסתיימה השנה. נתראה בעונה הבאה!',
    sched: { days: [0, 1, 2, 3, 4, 5, 6], open: '08:00', close: '16:00', slot: 120, cap: 30, auto: 15, autoOn: 1 }, staleHours: 12 },
  { name_ar: 'بستان الروم الجديد', name_he: 'בוסתן אל-רום', village: 'el_rom', lat: 33.1783, lng: 35.7701, price: 27, fee: 10, cherry: 'available', color: '#9b1b30', pending: true,
    d_ar: 'مزرعة جديدة بانتظار موافقة الإدارة.', d_he: 'חווה חדשה הממתינה לאישור.',
    sched: { days: [0, 1, 2, 3, 4, 5, 6], open: '08:00', close: '16:00', slot: 120, cap: 30, auto: 15, autoOn: 1 }, staleHours: 1 },
];

const NAMES = ['أحمد خ.', 'ريم ع.', 'سامر ح.', 'لينا م.', 'יוסי ל.', 'מיכל ש.', 'نور ب.', 'דנה כ.', 'كريم س.', 'عائلة أبو صالح', 'נועה ר.', 'هبة ش.', 'אבי מ.', 'مدرسة الجولان الثانوية', 'רוני ג.', 'سلمى د.'];
const GROUP_TYPES = ['family', 'family', 'family', 'friends', 'couple', 'school', 'organized', 'other'];

// Small deterministic random generator so every reseed gives the same demo.
function rng(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

export function seed(db, now = new Date()) {
  const rand = rng(42);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const iso = (d) => d.toISOString();

  resetDb(db);
  return tx(db, () => {
    const created = iso(addDays(now, -60));
    db.prepare(`INSERT INTO users (email, password_hash, role, name, created_at) VALUES (?, ?, 'admin', ?, ?)`)
      .run('admin@golan.test', hashPassword('admin1234'), 'Golan Experience Team', created);

    const insBooking = db.prepare(`INSERT INTO bookings (code, farm_id, date, start_time, end_time, people, name, phone, group_type, notes, status, auto, farmer_message, created_at, decided_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    let codeSeq = 1000;
    let phoneSeq = 100;
    const farms = [];

    FARMS.forEach((f, i) => {
      const u = db.prepare(`INSERT INTO users (email, password_hash, role, name, created_at) VALUES (?, ?, 'farmer', ?, ?)`)
        .run(`farmer${i + 1}@golan.test`, hashPassword('demo1234'), f.name_ar, created);
      const r = db.prepare(`INSERT INTO farms (owner_id, name_ar, name_he, village, lat, lng, description_ar, description_he, phone, price_per_kg, entry_fee, cherry_status, is_open, status, color, updated_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`)
        .run(Number(u.lastInsertRowid), f.name_ar, f.name_he, f.village, f.lat, f.lng, f.d_ar, f.d_he, `05000000${String(i + 1).padStart(2, '0')}`,
          f.price, f.fee, f.cherry, f.pending ? 'pending' : 'approved', f.color, iso(new Date(now - f.staleHours * HOUR)), created);
      const farmId = Number(r.lastInsertRowid);
      const s = f.sched;
      db.prepare(`INSERT INTO schedules (farm_id, open_days, open_time, close_time, slot_minutes, capacity, auto_accept, auto_enabled) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(farmId, JSON.stringify(s.days), s.open, s.close, s.slot, s.cap, s.auto, s.autoOn);
      farms.push({ id: farmId, ...f, slots: generateSlots({ open_time: s.open, close_time: s.close, slot_minutes: s.slot }) });
    });

    const add = (farm, date, slot, people, status, opts = {}) => {
      const start = slotDate(date, slot.start);
      const createdAt = opts.createdAt ?? new Date(Math.min(start - int(20, 120) * HOUR, now - HOUR));
      const auto = opts.auto ?? 0;
      let decided = null;
      if (auto) decided = createdAt;
      else if (['confirmed', 'rejected', 'attended', 'no_show', 'cancelled_farmer'].includes(status)) {
        decided = new Date(Math.min(+createdAt + int(1, 30) * HOUR, now - 60000)); // some answers take > 24 h
      }
      const msg = status === 'cancelled_farmer' ? 'נגמרו הדובדבנים באזור הזה, סליחה / خلص الكرز بهالمنطقة، منعتذر'
        : status === 'rejected' ? 'المجموعة كبيرة على هذا الوقت، جرّبوا الصبح / הקבוצה גדולה מדי לשעה הזו' : '';
      insBooking.run(`GE-${++codeSeq}`, farm.id, date, slot.start, slot.end, people, opts.name ?? pick(NAMES), `0500000${String(++phoneSeq).padStart(3, '0')}`,
        pick(GROUP_TYPES), opts.notes ?? '', status, auto, msg, iso(createdAt), decided && iso(decided), iso(decided ?? createdAt));
    };

    const bookable = farms.filter((f) => !f.pending);
    // ---- past 10 days: finished bookings with realistic outcomes ----
    for (let d = -10; d <= -1; d++) {
      const date = ymd(addDays(now, d));
      for (const f of bookable) {
        if (!f.sched.days.includes(addDays(now, d).getDay())) continue;
        for (const slot of f.slots) {
          let used = 0;
          const n = int(0, 2);
          for (let k = 0; k < n; k++) {
            const people = int(2, Math.max(2, Math.floor(f.sched.cap / 2)));
            if (used + people > f.sched.cap) break;
            used += people;
            const r = rand();
            // Yesterday's confirmed bookings are left unmarked so the farmer can demo Attended / No-show.
            const status = d === -1 && r < 0.5 ? 'confirmed'
              : r < 0.6 ? 'attended' : r < 0.72 ? 'no_show' : r < 0.8 ? 'cancelled_visitor' : r < 0.85 ? 'cancelled_farmer' : r < 0.9 ? 'rejected' : 'expired';
            const auto = ['attended', 'no_show', 'confirmed'].includes(status) && f.sched.autoOn && rand() < 0.5 ? 1 : 0;
            add(f, date, slot, people, status, { auto });
          }
        }
      }
    }

    // ---- today and the next 7 days: confirmed + pending ----
    for (let d = 0; d <= 7; d++) {
      const day = addDays(now, d);
      const date = ymd(day);
      for (const f of bookable) {
        if (f.cherry === 'finished' || !f.sched.days.includes(day.getDay())) continue;
        for (const slot of f.slots) {
          if (slotDate(date, slot.start) <= now) continue;
          let used = 0;
          let autoUsed = 0;
          const n = int(0, d <= 2 ? 3 : 1);
          for (let k = 0; k < n; k++) {
            const people = int(2, 8);
            if (used + people > f.sched.cap) break;
            used += people;
            if (f.sched.autoOn && autoUsed + people <= f.sched.auto) {
              autoUsed += people;
              add(f, date, slot, people, 'confirmed', { auto: 1, createdAt: new Date(now - int(1, 72) * HOUR) });
            } else if (rand() < 0.6) {
              add(f, date, slot, people, 'pending', { createdAt: new Date(now - int(1, 20) * HOUR) });
            } else {
              add(f, date, slot, people, 'confirmed', { createdAt: new Date(now - int(25, 72) * HOUR) });
            }
          }
        }
      }
    }

    // ---- a full slot tomorrow at the first farm, to demo "Full" ----
    const f1 = bookable[0];
    const tomorrow = ymd(addDays(now, 1));
    const firstSlot = f1.slots[0];
    const taken = db.prepare(`SELECT COALESCE(SUM(people),0) AS t FROM bookings WHERE farm_id=? AND date=? AND start_time=? AND status IN ('pending','confirmed')`)
      .get(f1.id, tomorrow, firstSlot.start).t;
    if (f1.sched.cap - taken > 0) {
      add(f1, tomorrow, firstSlot, f1.sched.cap - taken, 'confirmed',
        { name: 'مدرسة مجدل شمس الابتدائية', notes: 'رحلة الصف الخامس', createdAt: new Date(now - 30 * HOUR) });
    }

    return {
      farms: farms.length,
      bookings: db.prepare('SELECT COUNT(*) AS n FROM bookings').get().n,
    };
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const db = openDb();
  const res = seed(db);
  console.log(`Seeded ${res.farms} farms and ${res.bookings} bookings (synthetic data).`);
}
