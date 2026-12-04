import { create } from 'zustand'

/** Which document's Edit Location dialog is open (the Document Browser
 *  shows it): opened from its context menu or its location pin. */
export const useEditLocationStore = create<{ guid: string | null; open: (guid: string) => void; close: () => void }>((set) => ({
  guid: null,
  open: (guid) => set({ guid }),
  close: () => set({ guid: null })
}))
