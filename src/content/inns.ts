export interface RoomDef { id: string; name: string; tier: 'standard' | 'better'; priceCents: number; /** Local bed position is resolved from the building layout. */ bed: string }
export interface InnDef { id: string; name: string; keeper: string; building: string; rooms: RoomDef[]; meals: string[] }
/** Every room stands for a real bed in a real building (see world/layout). */
export const INNS: Record<string, InnDef> = {
  hotel: {
    id: 'hotel', name: 'Marigold Hotel', keeper: 'harriet', building: 'hotel', meals: ['breakfast', 'stew', 'roast', 'coffee'],
    rooms: [
      { id: 'h1', name: 'Room 1', tier: 'standard', priceCents: 600, bed: 'h1' },
      { id: 'h2', name: 'Room 2', tier: 'standard', priceCents: 600, bed: 'h2' },
      { id: 'h3', name: 'Corner Room', tier: 'better', priceCents: 900, bed: 'h3' },
    ],
  },
  inn: {
    id: 'inn', name: 'Halfway Inn', keeper: 'gideon', building: 'inn', meals: ['bread', 'stew', 'coffee', 'packed'],
    rooms: [
      { id: 'i1', name: 'Room 1', tier: 'standard', priceCents: 400, bed: 'i1' },
      { id: 'i2', name: 'Room 2', tier: 'standard', priceCents: 400, bed: 'i2' },
    ],
  },
  saloon: {
    id: 'saloon', name: 'Hollow Bell Saloon', keeper: 'miriam', building: 'saloon', meals: ['stew', 'bread', 'coffee'],
    rooms: [{ id: 's1', name: 'Saloon Room', tier: 'standard', priceCents: 500, bed: 's1' }],
  },
  ...Object.fromEntries((([
    ['board', 'Shaw Boarding House', 'shaw', 'le_board', 450, ['breakfast', 'stew', 'coffee']],
    ['cbboard', 'Ward Boarding House', 'award', 'cb_board', 400, ['stew', 'bread', 'coffee']],
    ['plough', 'The Plough Inn', 'lunt', 'wc_inn', 400, ['breakfast', 'stew', 'packed']],
    ['rest', "Travelers' Rest", 'ecole', 'ms_inn', 300, ['stew', 'bread', 'coffee']],
    ['pearl', 'Pearl River Hotel', 'crewe', 'rm_hotel', 600, ['breakfast', 'stew', 'roast', 'coffee']],
    ['lantern', 'The High Lantern Inn', 'awren', 'jr_inn', 500, ['breakfast', 'stew', 'roast', 'packed', 'coffee']],
    ['grand', 'Grand Junction Hotel', 'pward', 'sj_hotel', 700, ['breakfast', 'roast', 'packed', 'coffee']],
    ['northgate', 'Northgate Trading Post', 'aasen', 'northgate_inn', 450, ['stew', 'breakfast', 'packed', 'coffee']],
    ['snowline', 'Snowline Lodge', 'kowal', 'snowline_inn', 500, ['stew', 'roast', 'packed', 'coffee']],
    ['halfmoon', 'Halfmoon Stage Inn', 'pratt', 'halfmoon_inn', 400, ['breakfast', 'stew', 'packed', 'coffee']],
    ['reedhaven', 'Reedhaven House', 'osei', 'reedhaven_inn', 350, ['stew', 'bread', 'packed', 'coffee']],
    ['relay9', 'Relay Station Nine', 'quarles', 'relay9_inn', 450, ['breakfast', 'stew', 'packed', 'coffee']],
    ['redgate', 'Red Gate Post', 'cordero', 'redgate_inn', 450, ['stew', 'breakfast', 'packed', 'coffee']],
  ] as [string, string, string, string, number, string[]][]).map(([id, name, keeper, building, cents, meals]): [string, InnDef] => {
    const hotel = id === 'pearl' || id === 'grand', names = hotel ? ['Room 1', 'Room 2', 'Corner Room'] : ['Room 1', 'Room 2'];
    return [id, { id, name, keeper, building, meals, rooms: names.map((n, i): RoomDef => ({ id: `${id}${i + 1}`, name: n, tier: i === 2 ? 'better' : 'standard', priceCents: cents + (i === 2 ? 300 : 0), bed: `${id}${i + 1}` })) }];
  }))),
};
