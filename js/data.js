// Every number and every word of the story. Nothing here draws or plays.

export const MAX_LEVEL = 5000;

// Where heroes stand on the castle: x from its left edge, y above the ground.
export const SLOTS = [
  { x: 4.45, y: 4 },
  { x: 2.8, y: 4 },
  { x: 1.35, y: 5.8 },
  { x: 0, y: 5.8 },
  { x: 2.1, y: 9 },
];

// Everyone sees the field up to SEEN_X, and nobody is hit beyond it.
export const GATE_X = 6.1;
export const SPAWN_X = 15.4;
export const SEEN_X = 12.9;

// hit: how the blow lands. Magic beats shells; plain blows beat ghosts.
export const HEROES = [
  { id: 'noi', name: 'Hiệp sĩ Nồi', job: 'Giữ cổng', dmg: 7, every: 1.25, range: 8.5, hit: 'one', price: 8, wave: 1, skill: 'Úp nồi', cd: 34, does: 'Cổng không mất máu 6 giây và hồi 25%', say: 'Nồi này nấu canh cũng được, đỡ đá cũng xong.' },
  { id: 'la', name: 'Tí Lá', job: 'Bắn nhanh', dmg: 4, every: 0.5, range: 11.5, hit: 'one', price: 30, wave: 2, skill: 'Mưa tên', cd: 24, does: '24 mũi tên rơi khắp bãi', say: 'Em bắn trúng hết. Trừ lần đó. Với lần kia.' },
  { id: 'bot', name: 'Bác Bột', job: 'Nổ lan', dmg: 14, every: 1.7, range: 9.2, hit: 'splash', price: 160, wave: 5, skill: 'Ổ bánh lăn', cd: 28, does: 'Ổ bánh khổng lồ lăn từ cổng ra, cán hết', say: 'Bánh hôm qua cứng lắm. Đừng ăn, ném đi.' },
  { id: 'coc', name: 'Cậu Cóc', job: 'Gây độc', dmg: 28, every: 1.3, range: 10, hit: 'poison', magic: 1, price: 900, wave: 10, skill: 'Gọi mưa', cd: 32, does: 'Mưa 7 giây: quái đi chậm và mất máu dần', say: 'Tôi nghiến răng là trời phải mưa. Hẹn giờ được.' },
  { id: 'sen', name: 'Nàng Sen', job: 'Vá cổng', dmg: 95, every: 1.2, range: 10.5, hit: 'mend', magic: 1, price: 2500, wave: 14, skill: 'Sen nở', cd: 30, does: 'Cổng hồi ngay 45% máu', say: 'Hoa nở thì cổng lành. Cổng lành thì tôi ngủ.' },
  { id: 'hac', name: 'Cụ Hạc', job: 'Sét lan', dmg: 120, every: 1.5, range: 12.5, hit: 'chain', magic: 1, price: 6500, wave: 18, skill: 'Sấm rền', cd: 30, does: '7 tia sét đánh vào quái khoẻ nhất', say: 'Ta phẩy quạt cho mát. Ai ngờ có sấm.' },
  { id: 'kiem', name: 'Mai Kiếm', job: 'Chí mạng', dmg: 160, every: 0.9, range: 9.5, hit: 'crit', price: 18000, wave: 23, skill: 'Mười nhát', cd: 26, does: '10 nhát kiếm chém vào quái khoẻ nhất', say: 'Tôi chỉ chém mười nhát. Nhát mười một tính tiền.' },
  { id: 'no', name: 'Cô Nỏ', job: 'Trói chân', dmg: 650, every: 1.6, range: 11.5, hit: 'root', price: 52000, wave: 28, skill: 'Hàng chông', cd: 34, does: 'Hàng chông tre chặn quái 6 giây', say: 'Cứ đứng yên đó. Đứng yên thì đỡ đau hơn.' },
  { id: 'thuy', name: 'Ông Thuỷ', job: 'Sóng lan', dmg: 700, every: 1.5, range: 10, hit: 'splash', magic: 1, price: 1.8e5, wave: 34, skill: 'Sóng dâng', cd: 30, does: 'Con sóng lớn cuốn quái lùi ra xa', say: 'Năm nào ta cũng dâng nước. Quen tay rồi.' },
  { id: 'sao', name: 'Chú Sáo', job: 'Làm chậm', dmg: 2000, every: 1.4, range: 10.5, hit: 'slow', magic: 1, price: 6e5, wave: 40, skill: 'Khúc ru', cd: 40, does: 'Mọi quái ngủ gật 5 giây', say: 'Tôi thổi bài này, trâu nhà còn ngủ quên cày.' },
  { id: 'meo', name: 'Sư Mèo', job: 'Chuông lan', dmg: 1900, every: 1.4, range: 11, hit: 'chain', magic: 1, price: 1.8e6, wave: 46, skill: 'Chuông ngân', cd: 28, does: 'Tiếng chuông đánh cả bãi, quái đi chậm 4 giây', say: 'Tâm phải tĩnh. Trừ khi có cá.' },
  { id: 'ren', name: 'Bác Rèn', job: 'Phá giáp', dmg: 4400, every: 1.8, range: 9, hit: 'splash', magic: 1, price: 5e6, wave: 52, skill: 'Búa trời', cd: 30, does: 'Một búa cực mạnh vào quái khoẻ nhất', say: 'Giáp ai móp thì đưa đây. Tôi làm nó móp thêm.' },
  { id: 'thuoc', name: 'Cô Thuốc', job: 'Độc nặng', dmg: 5800, every: 1.2, range: 10.5, hit: 'poison', magic: 1, price: 1.5e7, wave: 58, skill: 'Khói tím', cd: 34, does: '8 giây quái chịu thêm 50% sát thương', say: 'Thuốc này trị ho. Uống vào là hết thở luôn.' },
  { id: 'trong', name: 'Anh Trống', job: 'Thúc quân', dmg: 11000, every: 1.5, range: 9.5, hit: 'splash', price: 4.5e7, wave: 64, skill: 'Trống trận', cd: 36, does: 'Cả đội đánh nhanh gấp đôi 8 giây', say: 'Hàng xóm chê ồn. Quái cũng chê ồn.' },
  { id: 'khi', name: 'Khỉ Vàng', job: 'Gậy quét', dmg: 10000, every: 0.8, range: 10, hit: 'splash', price: 1.4e8, wave: 70, skill: 'Phân thân', cd: 28, does: 'Ba phân thân chạy dọc bãi, đánh hết', say: 'Một mình tôi là ba người. Ăn cũng ba phần.' },
  { id: 'rong', name: 'Tướng Rồng', job: 'Đao lửa', dmg: 12000, every: 0.42, range: 9, hit: 'flame', magic: 1, price: 6e8, wave: 78, skill: 'Đao rồng', cd: 32, does: 'Nhát đao khổng lồ quét sạch cả bãi', say: 'Râu ta dài vậy vì chưa ai cho ta nghỉ phép.' },
];

// Heroes in saves from before version 3, and how hard they hit then: a level is turned into one of the same strength.
export const RENAMED = { may: 'hac', gai: 'no', tic: 'sao' };
export const OLD_DMG = { bot: 11, coc: 9, may: 15, gai: 17, tic: 26, rong: 13 };

// hard: shrugs off plain blows. ghost: shrugs off magic.
export const FOES = {
  nam: { name: 'Lính Nấm', hp: 1, speed: 0.55, gold: 1, size: 1 },
  nhen: { name: 'Nhện Tím', hp: 0.45, speed: 0.99, gold: 0.5, size: 0.72 },
  bi: { name: 'Bí Ngô', hp: 1.3, speed: 0.52, gold: 1.1, size: 1.05, split: 'bicon' },
  bicon: { name: 'Bí Con', hp: 0.35, speed: 0.83, gold: 0.3, size: 0.6 },
  qua: { name: 'Quạ Sấm', hp: 0.7, speed: 0.88, gold: 1, size: 0.95, fly: 5.2 },
  oc: { name: 'Ốc Kiệu Vàng', hp: 1.9, speed: 0.32, gold: 1.6, size: 1.1, hard: 1 },
  cua: { name: 'Cua Cắm Cờ', hp: 2, speed: 0.52, gold: 1.7, size: 1.1, hard: 1 },
  soi: { name: 'Sói Ma', hp: 0.8, speed: 0.72, gold: 1.1, size: 1, ghost: 1 },
  da: { name: 'Người Đá', hp: 2.6, speed: 0.37, gold: 2, size: 1.3, hard: 1 },
  heo: { name: 'Heo Rừng', hp: 1, speed: 1.3, gold: 1.2, size: 1.05 },
  bang: { name: 'Khối Băng', hp: 2.2, speed: 0.42, gold: 1.8, size: 1.2, hard: 1 },
  suong: { name: 'Ma Sương', hp: 0.95, speed: 0.66, gold: 1.3, size: 0.95, fly: 1.6, ghost: 1 },
  keo: { name: 'Kẹo Mút', hp: 1.5, speed: 0.56, gold: 1.4, size: 1.1, split: 'keocon' },
  keocon: { name: 'Kẹo Nhỏ', hp: 0.45, speed: 0.9, gold: 0.4, size: 0.62 },
  banhquy: { name: 'Bánh Quy Giáp', hp: 2.4, speed: 0.4, gold: 1.9, size: 1.15, hard: 1 },
  tinhsao: { name: 'Tinh Linh Sao', hp: 1.1, speed: 0.72, gold: 1.5, size: 0.95, fly: 3.8, ghost: 1 },
  co: { name: 'Cú Đêm', hp: 1.2, speed: 0.92, gold: 1.4, size: 1.0, fly: 5.0 },
};

// Each land has its boss; where there are two, the second waits on the next way round, from wave 81.
export const PLACES = [
  { id: 'rung', name: 'Rừng Thì Thầm', foes: ['nam', 'nam', 'nhen'], bosses: [{ id: 'vuanam', name: 'Vua Nấm', trick: 'call', call: 'nhen', say: 'Ta chỉ xin một chỗ râm. Là toàn bộ lâu đài.' }, { id: 'cayda', name: 'Cụ Đa', trick: 'heal', say: 'Trẻ con trèo ta trăm năm. Nay ta trèo lại.' }] },
  { id: 'dong', name: 'Đồng Lúa Vàng', foes: ['bi', 'qua', 'nam'], bosses: [{ id: 'trau', name: 'Trâu Lửa', trick: 'hurl', say: 'Cày cả đời, giờ ta muốn cày cái cổng.' }] },
  { id: 'dam', name: 'Đầm Trăng', foes: ['oc', 'soi', 'cua'], bosses: [{ id: 'rua', name: 'Rùa Cõng Lầu', trick: 'shell', hard: 1, say: 'Ta đang chạy đấy. Đang rất vội đấy.' }, { id: 'casau', name: 'Cá Sấu Cõng Lầu', trick: 'call', call: 'cua', hard: 1, say: 'Thằng rùa cõng được thì ta cũng cõng được.' }] },
  { id: 'nui', name: 'Núi Mây', foes: ['da', 'heo', 'qua'], bosses: [{ id: 'ho', name: 'Chúa Sơn Lâm', trick: 'hurl', say: 'Các ngươi xây nhà ồn quá, ta mất ngủ.' }] },
  { id: 'gai', name: 'Lâu Đài Gai', foes: ['da', 'soi', 'nhen'], bosses: [{ id: 'cao', name: 'Hồ Ly Chín Đuôi', trick: 'heal', ghost: 1, say: 'Chín cái đuôi, sáng nào cũng chải mất nửa ngày.' }, { id: 'rongxanh', name: 'Rồng Xanh', trick: 'hurl', ghost: 1, say: 'Ngủ một trăm năm, dậy vẫn thấy mệt.' }] },
  {
    id: 'ho',
    name: 'Hồ Sương Bạc',
    foes: ['bang', 'suong', 'qua'],
    bosses: [
      {
        id: 'thuytinh',
        name: 'Bà Thủy Tinh',
        trick: 'frost',
        ghost: 1,
        say: 'Hồ này soi rõ cả tiếng thở dài.',
      },
    ],
  },
  {
    id: 'keo',
    name: 'Chợ Đêm Kẹo Ngọt',
    foes: ['keo', 'banhquy', 'heo'],
    bosses: [
      {
        id: 'keocung',
        name: 'Vua Kẹo Cứng',
        trick: 'sweetSplit',
        call: 'keocon',
        hard: 1,
        say: 'Cắn một miếng coi chừng mẻ răng!',
      },
    ],
  },
  {
    id: 'sao',
    name: 'Đỉnh Sao Rơi',
    foes: ['tinhsao', 'co', 'da'],
    bosses: [
      {
        id: 'dongho',
        name: 'Thần Đồng Hồ',
        trick: 'haste',
        ghost: 1,
        say: 'Tích tắc… hết giờ rồi đấy.',
      },
    ],
  },
];

// Picked after each boss, kept until the tale is told again.
export const BOONS = [
  { id: 'sac', name: 'Đá mài thần', text: '+35% sát thương', max: 9 },
  { id: 'gio', name: 'Gió sau lưng', text: '+18% tốc đánh', max: 5 },
  { id: 'tui', name: 'Túi ba gang', text: '+40% vàng', max: 9 },
  { id: 'gach', name: 'Gạch đỏ', text: '+60% máu cổng', max: 9 },
  { id: 'cu', name: 'Mắt cú', text: '+8% chí mạng (gấp 3)', max: 5 },
  { id: 'phep', name: 'Đũa mượn tạm', text: 'Chiêu hồi nhanh hơn 14%', max: 4 },
  { id: 'doi', name: 'Bóng sinh đôi', text: '+12% ra đòn hai lần', max: 5 },
  { id: 'bun', name: 'Đường lầy', text: 'Quái đi chậm hơn 9%', max: 4 },
  { id: 'trum', name: 'Sách trị trùm', text: '+70% sát thương lên trùm', max: 6 },
  { id: 'set', name: 'Chuông gọi sét', text: 'Mỗi 8 giây sét đánh một quái', max: 5 },
  { id: 'banh', name: 'Bánh dày vá tường', text: 'Cổng hồi 1,5% máu mỗi giây', max: 4 },
];

// Bought with pages, kept forever.
export const TALENTS = [
  { id: 'suc', name: 'Trang sức mạnh', text: 'x1,3 sát thương', cost: 1, max: 99 },
  { id: 'vang', name: 'Trang kho báu', text: 'x1,25 vàng', cost: 1, max: 99 },
  { id: 'tuong', name: 'Trang tường thành', text: '+30% máu cổng', cost: 1, max: 50 },
  { id: 'dau', name: 'Trang mở đầu', text: 'Kể lại từ xa hơn 5 đợt', cost: 3, max: 12 },
  { id: 'chieu', name: 'Trang câu thần chú', text: 'Chiêu hồi nhanh hơn 5%', cost: 2, max: 8 },
  { id: 'ngu', name: 'Trang ngủ ngon', text: 'Vắng mặt: +10% vàng, thêm 1 giờ', cost: 2, max: 8 },
];

export const TASKS = [
  { text: 'Nâng Hiệp sĩ Nồi lên cấp 5', at: (s) => [s.levels.noi || 0, 5] },
  { text: 'Mời Tí Lá về đội', at: (s) => [s.levels.la ? 1 : 0, 1] },
  { text: 'Chạm vào quái 15 lần để ném táo', at: (s) => [s.taps, 15] },
  { text: 'Tới đợt 6', at: (s) => [s.best, 6] },
  { text: 'Mời Bác Bột về đội', at: (s) => [s.levels.bot ? 1 : 0, 1] },
  { text: 'Dùng chiêu 5 lần', at: (s) => [s.casts, 5] },
  { text: 'Hạ Vua Nấm ở đợt 10', at: (s) => [s.best, 11] },
  { text: 'Nâng cổng lên cấp 5', at: (s) => [s.gate, 5] },
  { text: 'Mời Cậu Cóc về đội', at: (s) => [s.levels.coc ? 1 : 0, 1] },
  { text: 'Đưa một anh hùng lên cấp 25', at: (s) => [Math.max(...Object.values(s.levels)), 25] },
  { text: 'Bắt 3 bọ cánh vàng', at: (s) => [s.bugs, 3] },
  { text: 'Hạ Trâu Lửa ở đợt 20', at: (s) => [s.best, 21] },
  { text: 'Mời Cụ Hạc về đội', at: (s) => [s.levels.hac ? 1 : 0, 1] },
  { text: 'Hạ 1000 quái', at: (s) => [s.kills, 1000] },
  { text: 'Hạ Rùa Cõng Lầu ở đợt 30', at: (s) => [s.best, 31] },
  { text: 'Mời Cô Nỏ về đội', at: (s) => [s.levels.no ? 1 : 0, 1] },
  { text: 'Kể lại câu chuyện lần đầu', at: (s) => [s.told, 1] },
  { text: 'Hạ Chúa Sơn Lâm ở đợt 40', at: (s) => [s.best, 41] },
  { text: 'Mời Chú Sáo về đội', at: (s) => [s.levels.sao ? 1 : 0, 1] },
  { text: 'Hạ Hồ Ly Chín Đuôi ở đợt 50', at: (s) => [s.best, 51] },
  { text: 'Mời Bác Rèn về đội', at: (s) => [s.levels.ren ? 1 : 0, 1] },
  { text: 'Kể lại 5 lần', at: (s) => [s.told, 5] },
  { text: 'Tới đợt 100', at: (s) => [s.best, 100] },
  { text: 'Mời đủ 16 anh hùng', at: (s) => [Object.keys(s.levels).length, 16] },
  { text: 'Hạ Rồng Xanh ở đợt 130', at: (s) => [s.best, 131] },
];

export const SYNERGIES = [
  { id: 'thep', name: 'Đội thép', text: '+12% sát thương đòn thường' },
  { id: 'phap', name: 'Hội pháp sư', text: '+12% sát thương phép, hồi chiêu -10%' },
  { id: 'canbang', name: 'Ngũ hành cân bằng', text: '+15% vàng, +10% tốc đánh' },
  { id: 'khongche', name: 'Kiểm soát nhịp', text: 'Chậm/độc/trói lâu hơn +25%' },
];

export const TARGET_MODES = [
  { id: 'front', name: 'Gần cổng' },
  { id: 'strong', name: 'Máu cao' },
  { id: 'boss', name: 'Trùm' },
  { id: 'air', name: 'Bay' },
];

export const RELICS = [
  { id: 'vong50', name: 'Chuông Lâu Đài', need: 'Đạt đợt 50', text: '+15% sát thương toàn đội', at: (s) => s.top >= 51 },
  { id: 'vong80', name: 'Vương Miện Sao', need: 'Đạt đợt 80', text: '+20% trang sách khi kể lại', at: (s) => s.top >= 81 },
  { id: 'sat5k', name: 'Rìu Cổ', need: 'Hạ 5.000 quái', text: 'Chí mạng 3x → 3,3x', at: (s) => s.kills >= 5000 },
  { id: 'ke5', name: 'Dấu Mực Vàng', need: 'Kể lại 5 lần', text: 'Vàng đầu lượt kể lại +5%', at: (s) => s.told >= 5 },
  { id: 'bo20', name: 'Lọ Bọ Sáng', need: 'Bắt 20 bọ vàng', text: 'Bọ cánh vàng xuất hiện nhanh hơn 20%', at: (s) => s.bugs >= 20 },
  { id: 'ruong10', name: 'Chìa Khóa Cổ', need: 'Mở 10 rương', text: '+15% vàng từ rương & offline', at: (s) => (s.chestsOpened || 0) >= 10 },
];

// First wave from which the tale can be told again.
export const TELL_AT = 30;

export const foeHp = (n) => 18 * 1.235 ** (Math.min(n, 40) - 1) * 1.165 ** Math.max(0, n - 40);
export const foeGold = (n) => 3 * 1.142 ** (n - 1);
export const foeHit = (n) => 3 * 1.125 ** (n - 1);

export const place = (n) => PLACES[Math.floor((n - 1) / 10) % PLACES.length];
export const isBoss = (n) => n % 10 === 0;
export const bossOf = (n) => {
  const l = place(n).bosses;
  return l[Math.floor((n - 1) / (10 * PLACES.length)) % l.length];
};

const UNITS = [
  '', 'K', 'M', 'B', 'T',
  'aa', 'ab', 'ac', 'ad', 'ae', 'af', 'ag', 'ah', 'ai', 'aj', 'ak',
];

export function short(v) {
  if (Number.isNaN(v)) return '0';
  if (!Number.isFinite(v)) return '∞';
  if (v < 1000) return String(Math.floor(v));
  const e = Math.min(UNITS.length - 1, Math.floor(Math.log10(v) / 3 + 1e-9));
  const x = v / 1000 ** e;
  const formatted = x < 10
    ? (Math.floor(x * 100) / 100).toFixed(2)
    : x < 100
      ? (Math.floor(x * 10) / 10).toFixed(1)
      : String(Math.floor(x));
  return formatted.replace('.', ',') + UNITS[e];
}
