// The sky over the building: painted for four times of the day, picked by the clock.
export type Sky = 'dawn' | 'day' | 'dusk' | 'night'
export const skyAt = (hour: number): Sky => (hour >= 5 && hour < 8 ? 'dawn' : hour >= 8 && hour < 17 ? 'day' : hour >= 17 && hour < 20 ? 'dusk' : 'night')
/** Words and signs right on the sky are light on these. */
export const isDark = (sky: Sky): boolean => sky === 'dusk' || sky === 'night'
