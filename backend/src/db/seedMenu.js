// Daftar menu resmi Soto MasBay (primer UMKM, disepakati bersama Data Science: data-science/data/menu.csv)
export const DEFAULT_MENU = [
  { id: 1, code: 'M01', category: 'Makanan', variant: 'Nasi', name: 'Soto Ayam Nasi', description: 'Soto Lamongan ayam suwir, nasi', price: 10000, is_available: true, temperature_options: '[]' },
  { id: 2, code: 'M02', category: 'Makanan', variant: 'Nasi', name: 'Soto Sapi Nasi', description: 'Daging sapi empuk, nasi', price: 11000, is_available: true, temperature_options: '[]' },
  { id: 3, code: 'M03', category: 'Makanan', variant: 'Nasi', name: 'Soto Ceker Nasi', description: 'Kuah gurih, ceker ayam, nasi', price: 10000, is_available: true, temperature_options: '[]' },
  { id: 4, code: 'M04', category: 'Makanan', variant: 'Pisah', name: 'Soto Ayam Pisah', description: 'Nasi dan soto dipisah', price: 12000, is_available: true, temperature_options: '[]' },
  { id: 5, code: 'M05', category: 'Makanan', variant: 'Pisah', name: 'Soto Sapi Pisah', description: 'Nasi dan soto dipisah', price: 13000, is_available: true, temperature_options: '[]' },
  { id: 6, code: 'M06', category: 'Makanan', variant: 'Pisah', name: 'Soto Ceker Pisah', description: 'Nasi dan soto dipisah', price: 12000, is_available: true, temperature_options: '[]' },
  { id: 7, code: 'M07', category: 'Tambahan', variant: '-', name: '+ Ceker', description: 'Ceker ayam empuk', price: 1000, is_available: true, temperature_options: '[]' },
  { id: 8, code: 'M08', category: 'Tambahan', variant: '-', name: '+ Sayap', description: 'Sayap ayam, gurih', price: 4000, is_available: true, temperature_options: '[]' },
  { id: 9, code: 'M09', category: 'Tambahan', variant: '-', name: '+ Kepala', description: 'Kepala ayam, khas Lamongan', price: 5000, is_available: true, temperature_options: '[]' },
  { id: 10, code: 'M10', category: 'Minuman', variant: '-', name: 'Teh Manis', description: 'Hangat atau dingin', price: 3000, is_available: true, temperature_options: '["panas","dingin"]' },
  { id: 11, code: 'M11', category: 'Minuman', variant: '-', name: 'Jeruk Manis', description: 'Jeruk peras segar', price: 4000, is_available: true, temperature_options: '["panas","dingin"]' },
  { id: 12, code: 'M12', category: 'Minuman', variant: '-', name: 'Nutrisari', description: 'Rasa jeruk, segar', price: 3000, is_available: true, temperature_options: '["panas","dingin"]' },
  { id: 13, code: 'M13', category: 'Minuman', variant: '-', name: 'Kopi', description: 'Kopi hitam manis', price: 4000, is_available: true, temperature_options: '["panas","dingin"]' },
  { id: 14, code: 'M14', category: 'Minuman', variant: '-', name: 'Air Es', description: 'Segelas es batu', price: 1000, is_available: true, temperature_options: '[]' },
]

export async function seedMenu(db) {
  const existing = await db('menu_items').select('id')
  const existingIds = new Set(existing.map((r) => Number(r.id)))
  const toInsert = DEFAULT_MENU.filter((m) => !existingIds.has(m.id))
  if (toInsert.length > 0) {
    await db('menu_items').insert(toInsert)
  }
}
