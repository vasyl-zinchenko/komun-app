import { openDB, type DBSchema } from 'idb'
import type { AppData } from '../types'

interface HousingDB extends DBSchema {
  app: {
    key: 'data'
    value: AppData
  }
}

const dbPromise = openDB<HousingDB>('housing-expenses-db', 1, {
  upgrade(db) {
    db.createObjectStore('app')
  },
})

export const loadAppData = async (): Promise<AppData | undefined> =>
  (await dbPromise).get('app', 'data')

export const saveAppData = async (data: AppData): Promise<void> => {
  await (await dbPromise).put('app', data, 'data')
}
