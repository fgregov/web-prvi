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
};
