// Manual fixture for the public event APIs (GET events, events/suggestions, events/{slug}).
// Run against the Catalog database; it is idempotent and only touches the fixed IDs below.
//   mongosh "$CATALOG_MONGO_URI" --file services/catalog/src/main/resources/db/fixtures/public-events.js
//   $env:FIXTURE_CLEANUP="true"   # PowerShell, removes the fixture instead of creating it
// Session dates are relative to the moment the script runs; run it again to refresh them.
// PUBLISHED events appear in Elasticsearch after the next synchronization pass (about 30 seconds).
if (db.getName() !== 'catalog') throw new Error('Select the catalog database');

const ids = {
  categories: ['507f1f77bcf86cd799439201', '507f1f77bcf86cd799439202'],
  events: Array.from({length: 10}, (_, i) => '00000000-0000-4000-8000-0000000001' + String(i + 1).padStart(2, '0')),
  seatMap: '507f1f77bcf86cd799439401'
};

if (process.env.FIXTURE_CLEANUP === 'true') {
  db.events.deleteMany({_id: {$in: ids.events.map(id => UUID(id))}});
  db.featured_events.deleteMany({eventId: {$in: ids.events.map(id => UUID(id))}});
  db.event_sessions.deleteMany({eventId: {$in: ids.events.map(id => UUID(id))}});
  db.seat_maps.deleteOne({_id: ObjectId(ids.seatMap)});
  db.categories.deleteMany({_id: {$in: ids.categories.map(id => ObjectId(id))}});
  print('Public event fixture removed. Elasticsearch drops it at the next synchronization.');
  quit();
}

// Banners are uploaded to the catalog bucket under fixtures/ (public read, see infra/scripts/init-data.sh).
const assetBase = (process.env.CATALOG_ASSET_BASE_URL || 'http://tickeasy-dev:9000/tickeasy-catalog-assets').replace(/\/+$/, '');
const now = new Date();
const at = (days, hour) => {
  const d = new Date(now.getTime() + days * 86400000);
  d.setUTCHours(hour, 0, 0, 0);
  return d;
};
const text = (vi, en) => ({vi, en});
const orgId = UUID('00000000-0000-4000-8000-0000000000f1');
const creatorId = UUID('00000000-0000-4000-8000-0000000000f2');
const music = ObjectId(ids.categories[0]);
const sport = ObjectId(ids.categories[1]);

db.categories.replaceOne({_id: music},
  {_id: music, slug: 'fixture-am-nhac', name: text('Âm nhạc', 'Music'), displayOrder: 201, isActive: true},
  {upsert: true});
db.categories.replaceOne({_id: sport},
  {_id: sport, slug: 'fixture-the-thao', name: text('Thể thao', 'Sports'), displayOrder: 202, isActive: true},
  {upsert: true});

const seatMapId = ObjectId(ids.seatMap);
db.seat_maps.replaceOne({_id: seatMapId}, {
  _id: seatMapId, eventId: UUID(ids.events[0]), name: 'Fixture hall',
  zones: [
    {id: 'ZONE_VIP', name: 'Khu VIP', color: '#7A3FC4', type: 'SEATED'},
    {id: 'ZONE_GA', name: 'Khu đứng', color: '#1F7A8C', type: 'GA', capacity: 500}
  ],
  isLocked: true, createdAt: now
}, {upsert: true});

const city = {
  HCM: {code: 'HCM', name: text('TP. Hồ Chí Minh', 'Ho Chi Minh City')},
  HN: {code: 'HN', name: text('Hà Nội', 'Hanoi')},
  DN: {code: 'DN', name: text('Đà Nẵng', 'Da Nang')},
  DL: {code: 'DL', name: text('Đà Lạt', 'Da Lat')}
};
const venue = (name, cityValue, address) => ({
  name, city: cityValue, address,
  location: {type: 'Point', coordinates: [106.7, 10.78]}, maxCapacity: 2000
});
const ticket = (n, name, price, seatType, zones, extra) => Object.assign({
  id: ObjectId('507f1f77bcf86cd7994395' + String(n).padStart(2, '0')),
  name, price: NumberLong(price), totalQuantity: 500, seatType, zones, maxPerOrder: 4,
  saleStartAt: at(-7, 3), saleEndAt: at(40, 3), priceTiers: [], groupDiscounts: []
}, extra || {});
const refundTiered = {
  type: 'TIERED', version: 'fixture-1', configVersion: 'fixture-1',
  description: text('Hoàn theo mốc thời gian', 'Tiered refund'),
  tiers: [{minHoursBeforeSession: 72, refundRateBp: 8000}, {minHoursBeforeSession: 24, refundRateBp: 5000}]
};
const refundNone = {
  type: 'NON_REFUNDABLE', version: 'fixture-1', configVersion: 'fixture-1',
  description: text('Không hoàn vé', 'Non-refundable'), tiers: []
};

const base = (n, slug, status, extra) => Object.assign({
  _id: UUID(ids.events[n - 1]), orgId, categoryId: music, slug, status,
  name: text('Sự kiện mẫu ' + n, 'Fixture event ' + n),
  venue: venue(text('Nhà hát Thành phố', 'Saigon Opera House'), city.HCM, text('7 Công trường Lam Sơn', '7 Lam Son Square')),
  description: text('<p>Mô tả sự kiện mẫu</p>', '<p>Fixture event description</p>'),
  bannerUrl: assetBase + '/fixtures/banner-' + n + '.jpg',
  saleStartAt: at(-7, 3), saleEndAt: at(40, 3),
  isSalePaused: false, isFeatured: false, minPrice: NumberLong(200000), maxPrice: NumberLong(500000),
  rules: text('Không mang đồ ăn từ ngoài vào', 'No outside food'),
  refundPolicy: refundNone,
  salesPolicy: {maxTicketsPerAccount: null, waitingRoomEnabled: false, recipientIdentityRequired: false},
  faqs: [{question: text('Trẻ em có cần vé?', 'Do children need a ticket?'), answer: text('Có.', 'Yes.')}],
  ticketClasses: [ticket(n, text('Vé thường', 'Standard'), 200000, 'GA', ['ZONE_GA'])],
  cancellation: null, createdBy: creatorId, deletedAt: null, revision: NumberLong(1),
  createdAt: at(-14, 3), updatedAt: at(-1, 3)
}, extra);

const events = [
  base(1, 'public-dem-nhac-trinh-cong-son', 'PUBLISHED', {
    name: text('Đêm nhạc Trịnh Công Sơn', 'Trinh Cong Son night'),
    isFeatured: true, minPrice: NumberLong(350000), maxPrice: NumberLong(1200000),
    seatMapTemplateId: seatMapId, refundPolicy: refundTiered,
    salesPolicy: {maxTicketsPerAccount: 4, waitingRoomEnabled: true, recipientIdentityRequired: false},
    ticketClasses: [
      ticket(1, text('Vé VIP', 'VIP'), 1200000, 'NUMBERED', ['ZONE_VIP'], {
        priceTiers: [{id: ObjectId('507f1f77bcf86cd799439601'), type: 'TIME', price: NumberLong(1000000),
          startsAt: at(-7, 3), endsAt: at(5, 3), quantity: null}]
      }),
      ticket(2, text('Vé đứng', 'Standing'), 350000, 'GA', ['ZONE_GA'], {
        groupDiscounts: [{id: ObjectId('507f1f77bcf86cd799439701'), minQuantity: 4, discountType: 'PERCENTAGE',
          discountRateBp: 1000, discountAmount: null}]
      })
    ]
  }),
  base(2, 'public-giai-chay-dem-ha-noi', 'PUBLISHED', {
    name: text('Giải chạy đêm Hà Nội', 'Hanoi Night Run'), categoryId: sport,
    venue: venue(text('Hồ Hoàn Kiếm', 'Hoan Kiem Lake'), city.HN, text('Phố Đinh Tiên Hoàng', 'Dinh Tien Hoang Street')),
    isSalePaused: true, pausedAt: at(-1, 3), minPrice: NumberLong(50000), maxPrice: NumberLong(50000),
    ticketClasses: [ticket(3, text('Vé chạy', 'Runner'), 50000, 'GA', ['ZONE_GA'])]
  }),
  base(3, 'public-concert-rock-mua-thu', 'PUBLISHED', {
    name: text('Concert rock mùa thu', 'Autumn rock concert'),
    venue: venue(text('Sân vận động Quân khu 7', 'Military Zone 7 Stadium'), city.HCM, text('202 Hoàng Văn Thụ', '202 Hoang Van Thu')),
    minPrice: NumberLong(650000), maxPrice: NumberLong(650000),
    ticketClasses: [ticket(4, text('Vé thường', 'Standard'), 650000, 'GA', ['ZONE_GA'])]
  }),
  base(4, 'public-hoi-thao-da-nang-da-qua', 'PUBLISHED', {
    name: text('Hội thảo chuyển đổi số miền Trung', 'Central Vietnam digital forum'), categoryId: sport,
    venue: venue(text('Cung Hội nghị Ariyana', 'Ariyana Convention Centre'), city.DN, text('Võ Nguyên Giáp', 'Vo Nguyen Giap')),
    minPrice: NumberLong(500000), maxPrice: NumberLong(500000),
    ticketClasses: [ticket(5, text('Vé tham dự', 'Attendee'), 500000, 'GA', ['ZONE_GA'])]
  }),
  base(5, 'public-su-kien-ban-nhap', 'DRAFT', {}),
  base(6, 'public-su-kien-da-duyet-chua-mo-ban', 'APPROVED', {}),
  base(7, 'public-su-kien-da-xoa', 'PUBLISHED', {deletedAt: at(-2, 3)}),
  base(8, 'public-su-kien-da-huy', 'CANCELLED', {
    cancellation: {cancelledBy: ObjectId('507f1f77bcf86cd799439999'), cancelledAt: at(-1, 3),
      reason: 'Internal reason', announcementText: 'Sự kiện đã bị hủy; vé được hoàn 100%.'}
  }),
  base(9, 'public-su-kien-da-ket-thuc', 'COMPLETED', {}),
  base(10, 'public-dem-acoustic-da-lat', 'PUBLISHED', {
    name: text('Đêm acoustic Đà Lạt', 'Da Lat acoustic night'),
    venue: venue(text('Quảng trường Lâm Viên', 'Lam Vien Square'), city.DL, text('Trần Quốc Toản', 'Tran Quoc Toan')),
    minPrice: NumberLong(0), maxPrice: NumberLong(300000),
    ticketClasses: [
      ticket(6, text('Vé miễn phí', 'Free'), 0, 'GA', ['ZONE_GA']),
      ticket(7, text('Vé ưu tiên', 'Priority'), 300000, 'GA', ['ZONE_GA'])
    ]
  })
];
events.forEach(event => db.events.replaceOne({_id: event._id}, event, {upsert: true}));

// [day offset, hour UTC, status] per event number; event 4 only has past sessions on purpose.
const schedule = {
  1: [[20, 12, 'SCHEDULED'], [21, 12, 'SCHEDULED']],
  2: [[10, 13, 'SCHEDULED']],
  3: [[30, 12, 'SCHEDULED'], [31, 12, 'CANCELLED']],
  4: [[-30, 2, 'COMPLETED']],
  5: [[50, 12, 'SCHEDULED']],
  6: [[50, 12, 'SCHEDULED']],
  7: [[15, 12, 'SCHEDULED']],
  8: [[8, 12, 'CANCELLED']],
  9: [[-5, 12, 'COMPLETED']],
  10: [[12, 11, 'SCHEDULED'], [12, 15, 'SCHEDULED'], [13, 11, 'SCHEDULED']]
};
db.event_sessions.deleteMany({eventId: {$in: ids.events.map(id => UUID(id))}});
const sessions = [];
let sessionSeq = 0;
Object.keys(schedule).forEach(n => schedule[n].forEach(([days, hour, status], i) => {
  const startsAt = at(days, hour);
  sessions.push({
    _id: ObjectId('507f1f77bcf86cd7994393' + String(++sessionSeq).padStart(2, '0')),
    eventId: UUID(ids.events[n - 1]), sessionNo: i + 1,
    startsAt, endsAt: new Date(startsAt.getTime() + 3 * 3600000),
    checkinOpensAt: new Date(startsAt.getTime() - 3600000), checkinClosesAt: new Date(startsAt.getTime() + 3600000),
    seatMapId: null, status, cancellation: null, deletedAt: null, createdAt: now, updatedAt: now
  });
}));
db.event_sessions.insertMany(sessions);
print('Public event fixture ready: ' + events.length + ' events, ' + sessions.length + ' sessions.');
